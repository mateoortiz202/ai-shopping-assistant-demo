// =====================================================================
// server.mjs — Backend de la demo (Node puro, sin frameworks).
//
//   GET  /               -> public/index.html (y demás archivos de public/)
//   GET  /api/catalogo   -> datos de la tienda para pintar la página
//   POST /api/chat       -> { sesion?, mensaje } -> respuesta de la IA
//                           { sesion?, faq: n }  -> respuesta fija, SIN IA
//   Los mensajes a la IA tienen límite por visitante y por día (limites.mjs).
//
// El servidor NO depende de ningún modelo concreto: usa el proveedor
// indicado en la variable IA (claude | groq | ollama | simulado).
// =====================================================================
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { construirSystem, SCHEMA } from "./prompt.mjs";
import { cargarProveedor } from "./proveedores/index.mjs";
import { obtenerSesion, sesionLlena } from "./sesiones.mjs";
import { ipDe, consumirMensajeIA } from "./limites.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, "public");
const PORT = Number(process.env.PORT) || 3000;
const NOMBRE_IA = process.env.IA || "simulado";

const MAX_MENSAJES_MODELO = 20; // historial máximo que se envía al modelo (controla costo)
const MAX_PRODUCTOS = 6;          // productos recomendados por respuesta (el prompt usa 3 por defecto)
const MAX_LARGO = 1000;         // caracteres máximos por mensaje de la clienta

// ---------- Carga inicial ----------
const catalogo = JSON.parse(fs.readFileSync(path.join(here, "catalogo.json"), "utf8"));
const idsValidos = new Set(catalogo.productos.map((p) => p.id));
// Kit -> productos que incluye (para no recomendar lo mismo dos veces)
const contenidoKits = new Map(catalogo.productos.filter((p) => p.incluye).map((p) => [p.id, p.incluye]));
const SYSTEM = construirSystem(catalogo);          // instrucciones + catálogo
const proveedor = await cargarProveedor(NOMBRE_IA); // módulo con responder()

// Respuestas frecuentes: se leen de los MISMOS campos de la tienda que usa
// la IA (catalogo.tienda). Así nunca quedan desactualizadas: si cambia la
// política de envíos, cambia para la FAQ y para Luz a la vez.
const FAQ = catalogo.faq.map((f) => ({ pregunta: f.pregunta, respuesta: catalogo.tienda[f.campo] }));

// ---------- Validación de salida ----------
// Nunca se confía ciegamente en el modelo: se fuerzan los tipos y se
// descartan ids de productos que no existan en el catálogo.
function normalizar(datos) {
  let productos = [...new Set(Array.isArray(datos?.productos) ? datos.productos : [])].filter((id) => idsValidos.has(id));
  // Si recomendó un kit, se quitan los productos que ese kit ya trae
  const enKits = new Set(productos.flatMap((id) => contenidoKits.get(id) || []));
  productos = productos.filter((id) => !enKits.has(id));
  return {
    // Por si el modelo escribe códigos internos ("Sérum (SER-01)"), se borran del texto
    respuesta: String(datos?.respuesta ?? "").replace(/ ?\(?\b[A-Z]{3}-\d{2}\b\)?/g, "").slice(0, 2000),
    productos: productos.slice(0, MAX_PRODUCTOS),
    escalar_a_humano: Boolean(datos?.escalar_a_humano),
  };
}

// ---------- Chat ----------
async function atenderChat(body, ip) {
  const sesion = obtenerSesion(body?.sesion);
  const base = { sesion: sesion.id };

  if (sesionLlena(sesion)) {
    return { ...base, respuesta: "Hemos conversado bastante 😊. Para seguir, escríbenos por WhatsApp.", productos: [], escalar_a_humano: true };
  }

  // 1) Pregunta frecuente: respuesta fija, sin gastar llamadas a la IA.
  //    Se guarda en el historial para que Luz tenga el contexto después.
  if (Number.isInteger(body?.faq) && FAQ[body.faq]) {
    const { pregunta, respuesta } = FAQ[body.faq];
    sesion.historial.push({ role: "user", content: pregunta }, { role: "assistant", content: respuesta });
    return { ...base, respuesta, productos: [], escalar_a_humano: false, origen: "faq" };
  }

  // 2) Mensaje libre: va a la IA.
  const mensaje = typeof body?.mensaje === "string" ? body.mensaje.trim().slice(0, MAX_LARGO) : "";
  if (!mensaje) throw Object.assign(new Error("Mensaje vacío"), { status: 400 });
  if (sesion.ocupada) throw Object.assign(new Error("Espera la respuesta anterior"), { status: 429 });

  // Límite de mensajes a la IA por visitante y global (ver limites.mjs)
  const bloqueo = consumirMensajeIA(ip);
  if (bloqueo) return { ...base, respuesta: bloqueo, productos: [], escalar_a_humano: true, origen: "limite" };

  sesion.ocupada = true;
  sesion.historial.push({ role: "user", content: mensaje });
  try {
    // Ventana de contexto: últimos N mensajes, empezando por uno de la clienta.
    let historial = sesion.historial.slice(-MAX_MENSAJES_MODELO);
    while (historial[0]?.role !== "user") historial = historial.slice(1);

    // Único punto de contacto con la IA: el proveedor elegido.
    const datos = normalizar(await proveedor.responder({ system: SYSTEM, historial, schema: SCHEMA, catalogo }));
    sesion.historial.push({ role: "assistant", content: datos.respuesta });
    return { ...base, ...datos, origen: "ia" };
  } catch (err) {
    sesion.historial.pop(); // el mensaje sin respuesta no queda en el historial
    // El proveedor está saturado (cuota por minuto agotada): no es un fallo,
    // así que se responde con un aviso claro en vez del error genérico.
    if (err.codigo === "SATURADO") {
      console.log(`[ia] ${new Date().toISOString()} proveedor saturado: ${err.message}`);
      return { ...base, respuesta: "Estoy atendiendo muchas consultas en este momento 🙏. Intenta de nuevo en un minuto o escríbenos por WhatsApp.", productos: [], escalar_a_humano: true, origen: "saturado" };
    }
    throw err;
  } finally {
    sesion.ocupada = false;
  }
}

// ---------- Utilidades HTTP ----------
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

function enviarJSON(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

// Sirve archivos de public/ impidiendo salir de esa carpeta (../)
function servirEstatico(req, res) {
  const ruta = req.url === "/" ? "/index.html" : decodeURIComponent(req.url.split("?")[0]);
  const archivo = path.join(PUBLIC, ruta);
  if (!archivo.startsWith(PUBLIC + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) {
    return enviarJSON(res, 404, { error: "No encontrado" });
  }
  res.writeHead(200, { "Content-Type": `${TIPOS[path.extname(archivo)] || "application/octet-stream"}; charset=utf-8` });
  fs.createReadStream(archivo).pipe(res);
}

async function leerJSON(req, limite = 20_000) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limite) throw Object.assign(new Error("Cuerpo muy grande"), { status: 413 });
  }
  try { return JSON.parse(raw || "{}"); }
  catch { throw Object.assign(new Error("JSON inválido"), { status: 400 }); }
}

// ---------- Rutas ----------
const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/api/catalogo") {
      return enviarJSON(res, 200, {
        tienda: catalogo.tienda,
        productos: catalogo.productos,
        faq: FAQ.map((f) => f.pregunta), // el front solo necesita las preguntas
        proveedor: NOMBRE_IA,
      });
    }
    if (req.method === "POST" && req.url === "/api/chat") {
      return enviarJSON(res, 200, await atenderChat(await leerJSON(req), ipDe(req)));
    }
    if (req.method === "GET") return servirEstatico(req, res);
    enviarJSON(res, 404, { error: "No encontrado" });
  } catch (err) {
    if (err.status) return enviarJSON(res, err.status, { error: err.message });
    // Una línea legible en los registros (en Render: pestaña Logs).
    console.error(`[error] ${new Date().toISOString()} ${req.method} ${req.url}: ${err.message}`);
    // Mensaje amable para la clienta; el detalle queda en los registros.
    enviarJSON(res, 500, { respuesta: "Tuve un problema técnico 😥. Intenta de nuevo o escríbenos por WhatsApp.", productos: [], escalar_a_humano: true });
  }
});

server.listen(PORT, () => {
  console.log(`Tienda demo en http://localhost:${PORT}  (IA: ${NOMBRE_IA})`);
});
