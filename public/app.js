// =====================================================================
// app.js — Lógica del navegador: imágenes, catálogo, outlet, carrito y chat.
// No sabe nada del modelo de IA: solo habla con el backend en /api/chat.
// =====================================================================

// ---------- Utilidades ----------
const $ = (selector) => document.querySelector(selector);
const cop = (n) => "$" + n.toLocaleString("es-CO"); // 68000 -> "$68.000"
const descuento = (p) => Math.round((1 - p.precio / p.precio_antes) * 100); // % de Outlet

// ---------- Estado de la página ----------
let catalogo;              // { tienda, productos, faq, proveedor } que llega del backend
const porId = {};          // índice rápido: id -> producto
const carrito = new Map(); // id -> cantidad (se guarda en localStorage)
let sesion = sessionStorage.getItem("sesion-chat"); // id de la conversación en el servidor
let filtro = "Todos";      // categoría seleccionada en la grilla
let ocupado = false;       // evita enviar otro mensaje mientras responde la IA

function toast(texto) {
  const el = $("#toast");
  el.textContent = texto;
  el.style.opacity = 1;
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.style.opacity = 0), 2200);
}

// =====================================================================
// Imágenes de producto: ilustraciones SVG generadas con la "forma" y el
// "color" del catálogo. En una tienda real aquí iría la foto del producto.
// =====================================================================
const FORMAS = {
  gotero: (c) => `
    <rect x="43" y="10" width="14" height="26" rx="7" fill="#2b2230"/>
    <rect x="40" y="33" width="20" height="13" rx="2" fill="#4a3f50"/>
    <rect x="28" y="44" width="44" height="68" rx="10" fill="${c}"/>`,
  frasco: (c) => `
    <rect x="46" y="10" width="26" height="6" rx="3" fill="#2b2230"/>
    <rect x="46" y="12" width="7" height="18" fill="#2b2230"/>
    <rect x="39" y="27" width="22" height="13" rx="3" fill="#4a3f50"/>
    <rect x="27" y="38" width="46" height="74" rx="13" fill="${c}"/>`,
  tubo: (c) => `
    <rect x="27" y="10" width="46" height="8" rx="2" fill="${c}" opacity=".75"/>
    <path d="M29 18 H71 L64 92 H36 Z" fill="${c}"/>
    <rect x="35" y="92" width="30" height="20" rx="4" fill="#2b2230"/>`,
  pote: (c) => `
    <rect x="17" y="40" width="66" height="18" rx="7" fill="#2b2230"/>
    <rect x="21" y="56" width="58" height="50" rx="12" fill="${c}"/>`,
  labial: (c) => `
    <path d="M40 58 V30 Q40 18 60 12 V58 Z" fill="${c}"/>
    <rect x="37" y="56" width="26" height="7" fill="#d4af37"/>
    <rect x="37" y="62" width="26" height="50" rx="4" fill="#2b2230"/>`,
  pestanina: (c) => `
    <rect x="43" y="8" width="14" height="34" rx="7" fill="#d4af37"/>
    <rect x="43" y="40" width="14" height="72" rx="7" fill="${c}"/>`,
  kit: (c) => `
    <rect x="18" y="44" width="64" height="62" rx="7" fill="${c}"/>
    <rect x="14" y="36" width="72" height="14" rx="4" fill="${c}" opacity=".8"/>
    <rect x="46" y="36" width="8" height="70" fill="#fff" opacity=".9"/>
    <ellipse cx="41" cy="32" rx="10" ry="6" fill="#fff" opacity=".9"/>
    <ellipse cx="59" cy="32" rx="10" ry="6" fill="#fff" opacity=".9"/>`,
};

// Etiqueta blanca con la marca, ubicada según la forma
const ETIQUETAS = { gotero: [34, 64], frasco: [34, 62], tubo: [38, 36], pote: [30, 68], kit: null, labial: null, pestanina: null };

function imagenProducto(p, tam = 120) {
  const forma = FORMAS[p.forma] ? p.forma : "frasco";
  const et = ETIQUETAS[forma];
  const etiqueta = et
    ? `<rect x="${et[0]}" y="${et[1]}" width="${100 - 2 * et[0]}" height="26" rx="3" fill="#fff" opacity=".92"/>
       <text x="50" y="${et[1] + 12}" text-anchor="middle" font-family="Georgia,serif" font-size="9" font-weight="700" fill="#2b2230">Lumière</text>
       <rect x="${et[0] + 6}" y="${et[1] + 17}" width="${100 - 2 * et[0] - 12}" height="2" rx="1" fill="${p.color}"/>`
    : "";
  // Brillo vertical para dar volumen
  const brillo = `<rect x="33" y="46" width="5" height="44" rx="2.5" fill="#fff" opacity=".35"/>`;
  return `<svg viewBox="0 0 100 120" width="${tam}" height="${tam * 1.2}" role="img" aria-label="${p.nombre}">
    ${FORMAS[forma](p.color)}${forma === "labial" || forma === "pestanina" ? "" : brillo}${etiqueta}</svg>`;
}

const fondoSuave = (p) => `background:radial-gradient(circle at 50% 60%, ${p.color}40, ${p.color}14 70%)`;

// =====================================================================
// Catálogo y Outlet
// =====================================================================
function precioHTML(p) {
  return `<span class="precio">${cop(p.precio)}${p.precio_antes ? `<s>${cop(p.precio_antes)}</s>` : ""}</span>`;
}

function tarjeta(p) {
  return `<article class="card">
    ${p.precio_antes ? `<span class="etiqueta">−${descuento(p)}%</span>` : ""}
    <a class="enlace" href="#producto/${p.id}" aria-label="Ver detalle de ${p.nombre}">
      <div class="img" style="${fondoSuave(p)}">${imagenProducto(p, 110)}</div></a>
    <div class="info">
      <span class="cat">${p.categoria}</span>
      <a class="enlace" href="#producto/${p.id}"><h3>${p.nombre}</h3></a>
      <span class="desc">${p.descripcion}</span>
      <div class="pie">${precioHTML(p)}
        <button class="agregar" onclick="agregar('${p.id}')" aria-label="Agregar ${p.nombre}">+</button></div>
    </div></article>`;
}

function pintarGrid() {
  const lista = catalogo.productos.filter((p) => filtro === "Todos" || p.categoria === filtro);
  $("#grid").innerHTML = lista.map(tarjeta).join("");
}

function pintarOutlet() {
  const lista = catalogo.productos.filter((p) => p.precio_antes).sort((a, b) => descuento(b) - descuento(a));
  $("#outlet-lista").innerHTML = lista.map(tarjeta).join("");
}

function pintarFiltros() {
  const categorias = ["Todos", ...new Set(catalogo.productos.map((p) => p.categoria))];
  $("#filtros").innerHTML = categorias
    .map((c) => `<button class="${c === filtro ? "activo" : ""}">${c}</button>`)
    .join("");
  $("#filtros").querySelectorAll("button").forEach((b) => {
    b.onclick = () => { filtro = b.textContent; pintarFiltros(); pintarGrid(); };
  });
}

// Composición de productos flotando en el banner
function pintarBanner() {
  const [a, b, c] = ["SER-01", "HID-02", "SOL-01"].map((id) => porId[id]);
  $("#hero-arte").innerHTML = `<div class="circulo"></div>
    <div class="flota" style="left:12%;top:14%">${imagenProducto(a, 120)}</div>
    <div class="flota" style="left:40%;top:38%">${imagenProducto(b, 150)}</div>
    <div class="flota" style="left:64%;top:6%">${imagenProducto(c, 110)}</div>`;
}

// =====================================================================
// Carrito: id -> cantidad. Solo en el navegador; en un proyecto real se
// validaría en el backend y se cobraría con una pasarela (Wompi, PayU...).
// =====================================================================
function guardarCarrito() { localStorage.setItem("carrito", JSON.stringify([...carrito])); }

function agregar(id, cantidad = 1) {
  carrito.set(id, (carrito.get(id) || 0) + cantidad);
  guardarCarrito();
  pintarCarrito();
  const badge = $("#n-carrito");
  badge.classList.remove("salta"); void badge.offsetWidth; badge.classList.add("salta");
  toast("Agregado: " + porId[id].nombre);
}

function cambiarCantidad(id, delta) {
  const nueva = (carrito.get(id) || 0) + delta;
  nueva > 0 ? carrito.set(id, nueva) : carrito.delete(id);
  guardarCarrito();
  pintarCarrito();
}

function quitar(id) { carrito.delete(id); guardarCarrito(); pintarCarrito(); }

function pintarCarrito() {
  const unidades = [...carrito.values()].reduce((s, n) => s + n, 0);
  const total = [...carrito].reduce((s, [id, n]) => s + porId[id].precio * n, 0);
  $("#n-carrito").textContent = unidades;
  $("#total").textContent = cop(total);

  $("#items").innerHTML = carrito.size
    ? [...carrito].map(([id, n]) => {
        const p = porId[id];
        return `<div class="item">
          <div class="thumb" style="${fondoSuave(p)}">${imagenProducto(p, 44)}</div>
          <div>
            <a class="nombre nombre-enlace" href="#producto/${id}" onclick="abrirCarrito(false)">${p.nombre}</a>
            <div class="unit">${cop(p.precio)} c/u</div>
            <div class="cantidad">
              <button onclick="cambiarCantidad('${id}', -1)" aria-label="Quitar uno">−</button>
              <span>${n}</span>
              <button onclick="cambiarCantidad('${id}', 1)" aria-label="Agregar uno">+</button>
            </div>
          </div>
          <div class="der"><b>${cop(p.precio * n)}</b><button class="quitar" onclick="quitar('${id}')">Eliminar</button></div>
        </div>`;
      }).join("")
    : '<p class="vacio">Tu carrito está vacío 🛍️<br>Pídele a Luz una recomendación.</p>';

  // Barra de progreso hacia el envío gratis
  const meta = catalogo.tienda.envio_gratis_desde;
  const falta = meta - total;
  $("#envio-texto").innerHTML = falta > 0
    ? `Te faltan <b>${cop(falta)}</b> para el envío gratis 🚚`
    : "🎉 ¡Tienes <b>envío gratis</b>!";
  $("#envio-progreso").style.width = Math.min(100, (total / meta) * 100) + "%";
}

function abrirCarrito(abrir) {
  $("#panel-carrito").classList.toggle("abierto", abrir);
  $("#velo").classList.toggle("activo", abrir);
}
$("#ver-carrito").onclick = () => abrirCarrito(true);
$("#cerrar-carrito").onclick = () => abrirCarrito(false);
$("#velo").onclick = () => abrirCarrito(false);
$("#pagar").onclick = () => toast("Demo: aquí iría el pago (Wompi, Mercado Pago, PayU…)");

// =====================================================================
// Chat
// =====================================================================
function bajarScroll() { $("#mensajes").scrollTop = 1e9; }

// Burbuja de texto. Se usa textContent (no innerHTML) para que nada que
// escriba la clienta o el modelo se interprete como HTML.
function burbuja(texto, quien, nota) {
  const d = document.createElement("div");
  d.className = "msg " + quien;
  d.textContent = texto;
  if (nota) {
    const s = document.createElement("span");
    s.className = "origen";
    s.textContent = nota;
    d.appendChild(s);
  }
  $("#mensajes").appendChild(d);
  bajarScroll();
}

// Tarjetas con los productos que recomendó Luz, con botón para agregarlos.
// Los ids ya vienen validados por el backend (solo existen en el catálogo).
function sugeridos(ids) {
  if (!ids.length) return;
  const cont = document.createElement("div");
  cont.className = "sugeridos";
  cont.innerHTML = ids.map((id) => {
    const p = porId[id];
    return `<div class="mini">
      <div class="thumb" style="width:46px;height:46px;border-radius:10px;display:grid;place-items:center;${fondoSuave(p)}">${imagenProducto(p, 30)}</div>
      <span class="t"><a class="nombre-enlace" href="#producto/${id}"><b>${p.nombre}</b></a>${cop(p.precio)}</span>
      <button class="btn chico" onclick="agregar('${id}')">Agregar</button></div>`;
  }).join("") + (ids.length > 1
    ? `<button class="btn-borde" onclick="${ids.map((id) => `agregar('${id}')`).join(";")}">🛍️ Agregar los ${ids.length}</button>`
    : "");
  $("#mensajes").appendChild(cont);
  bajarScroll();
}

// Botón para pasar la conversación a una asesora humana por WhatsApp.
function botonWhatsApp() {
  const a = document.createElement("a");
  a.className = "wa";
  a.target = "_blank";
  a.href = `https://wa.me/${catalogo.tienda.whatsapp}?text=${encodeURIComponent("Hola, vengo del chat de la tienda 🙂")}`;
  a.textContent = "💬 Hablar con una asesora por WhatsApp";
  $("#mensajes").appendChild(a);
  bajarScroll();
}

// Envía al backend un mensaje libre ({ mensaje }) o una pregunta frecuente
// ({ faq: n }). El historial vive en el servidor; aquí solo se guarda el
// id de sesión que el servidor devuelve.
async function enviar(contenido, textoVisible) {
  if (ocupado) return;
  ocupado = true;
  burbuja(textoVisible, "yo");

  const escribiendo = document.createElement("div");
  escribiendo.className = "escribiendo";
  escribiendo.textContent = "Luz está escribiendo…";
  $("#mensajes").appendChild(escribiendo);
  bajarScroll();

  try {
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sesion, ...contenido }),
    });
    const datos = await r.json(); // { sesion, respuesta, productos, escalar_a_humano, origen }
    escribiendo.remove();
    if (datos.sesion) { sesion = datos.sesion; sessionStorage.setItem("sesion-chat", sesion); }
    burbuja(datos.respuesta || datos.error || "No te entendí bien, ¿me lo repites?", "bot",
      datos.origen === "faq" ? "Respuesta frecuente" : "");
    sugeridos(datos.productos || []);
    if (datos.escalar_a_humano) botonWhatsApp();
  } catch {
    escribiendo.remove();
    burbuja("No me pude conectar 😥. Intenta otra vez.", "bot");
  }
  ocupado = false;
}

// Botones de preguntas frecuentes (responden sin IA) + uno que sí usa IA
function pintarRapidas() {
  const botones = catalogo.faq.map((pregunta, i) => `<button data-faq="${i}">${pregunta}</button>`);
  botones.unshift(`<button data-ia>✨ Ayúdame a elegir mi rutina</button>`);
  $("#rapidas").innerHTML = botones.join("");
  $("#rapidas").querySelectorAll("button").forEach((b) => {
    b.onclick = () => b.dataset.faq !== undefined
      ? enviar({ faq: Number(b.dataset.faq) }, b.textContent)
      : enviar({ mensaje: "Ayúdame a elegir una rutina para mi piel" }, b.textContent);
  });
}

function abrirChat(abrir = true) {
  $("#chat").classList.toggle("abierto", abrir);
  if (abrir) $("#entrada").focus();
}

$("#form").onsubmit = (e) => {
  e.preventDefault();
  const valor = $("#entrada").value.trim();
  $("#entrada").value = "";
  if (valor) enviar({ mensaje: valor }, valor);
};
$("#abrir-chat").onclick = () => abrirChat(!$("#chat").classList.contains("abierto"));
$("#cerrar-chat").onclick = () => abrirChat(false);
document.querySelectorAll("[data-abrir-chat]").forEach((el) => (el.onclick = (e) => { e.preventDefault(); abrirChat(true); }));

// =====================================================================
// Detalle de producto. Ruta: #producto/<id>  (se puede compartir y el
// botón "Atrás" del navegador vuelve a la tienda)
// =====================================================================
let cantidadDetalle = 1;

// Productos para "Completa tu rutina": misma categoría y, si faltan,
// otros que sirvan para los mismos tipos de piel.
function relacionados(p, n = 4) {
  const otros = catalogo.productos.filter((x) => x.id !== p.id);
  const misma = otros.filter((x) => x.categoria === p.categoria);
  const piel = otros.filter((x) => !misma.includes(x) && x.piel.some((t) => p.piel.includes(t)));
  return [...misma, ...piel].slice(0, n);
}

function mostrarDetalle(p) {
  cantidadDetalle = 1;
  const t = catalogo.tienda;
  const piel = p.piel.length ? p.piel : ["todo tipo de cabello"];
  $("#vista-detalle").innerHTML = `
    <nav class="migas">
      <a class="btn-borde volver" href="#productos">← Volver</a>
      <a href="#">Inicio</a> / <span>${p.categoria}</span> / <b>${p.nombre}</b>
    </nav>
    <div class="detalle">
      <div class="detalle-img">
        <div class="fondo" style="${fondoSuave(p)}"></div>
        ${p.precio_antes ? `<span class="etiqueta">−${descuento(p)}% Outlet</span>` : ""}
        ${imagenProducto(p, 260)}
      </div>
      <div class="detalle-info">
        <span class="cat">${p.categoria}</span>
        <h1>${p.nombre}</h1>
        <span class="contenido">Contenido: ${p.contenido}</span>
        <div class="detalle-precio">
          <span class="actual">${cop(p.precio)}</span>
          ${p.precio_antes ? `<s>${cop(p.precio_antes)}</s><span class="ahorro">Ahorras ${cop(p.precio_antes - p.precio)}</span>` : ""}
        </div>
        <p class="detalle-desc">${p.descripcion}</p>
        <div class="ideal"><b>Ideal para:</b> ${piel.map((x) => `<span class="chip">${x === "todas" ? "todo tipo de piel" : x === "acné" ? "piel con acné" : "piel " + x}</span>`).join("")}</div>
        <div class="compra">
          <div class="cantidad">
            <button onclick="cambiarCantidadDetalle(-1)" aria-label="Menos">−</button>
            <span id="cant-detalle">1</span>
            <button onclick="cambiarCantidadDetalle(1)" aria-label="Más">+</button>
          </div>
          <button class="btn" onclick="agregar('${p.id}', cantidadDetalle)">🛍️ Agregar al carrito</button>
        </div>
        <button class="btn-luz" onclick="preguntarALuz('${p.id}')">✨ ¿Es para mí? Pregúntale a Luz</button>
        <div class="garantias">
          <div><b>🚚 Envío gratis</b>desde ${cop(t.envio_gratis_desde)}</div>
          <div><b>💳 Contraentrega</b>en Bogotá, Medellín y Cali</div>
          <div><b>↩️ 15 días</b>para cambios con producto sellado</div>
        </div>
        <div class="acordeon">
          <details open><summary>Modo de uso</summary><p>${p.uso}</p></details>
          <details><summary>${p.categoria === "Kits" ? "Qué incluye" : "Ingredientes clave"}</summary>
            <ul>${p.ingredientes.map((i) => `<li>${i.replace(/^Incluye: /, "")}</li>`).join("")}</ul></details>
          <details><summary>Envíos y devoluciones</summary><p>${t.envios}</p><p>${t.devoluciones}</p></details>
        </div>
      </div>
    </div>
    <section class="relacionados">
      <h2>Completa tu rutina</h2>
      <div class="grid">${relacionados(p).map(tarjeta).join("")}</div>
    </section>`;
  document.title = `${p.nombre} — ${t.nombre}`;
  window.scrollTo({ top: 0 });
}

function cambiarCantidadDetalle(delta) {
  cantidadDetalle = Math.max(1, Math.min(20, cantidadDetalle + delta));
  $("#cant-detalle").textContent = cantidadDetalle;
}

// Abre el chat y le pregunta a Luz por este producto (sí usa IA)
function preguntarALuz(id) {
  const pregunta = `¿El ${porId[id].nombre} es para mí? Cuéntame más.`;
  abrirChat(true);
  enviar({ mensaje: pregunta }, pregunta);
}

// Decide qué vista mostrar según el #hash de la URL
function enrutar() {
  const ruta = location.hash.match(/^#producto\/([\w-]+)$/);
  const producto = ruta && porId[ruta[1]];
  $("#vista-detalle").hidden = !producto;
  $("#vista-tienda").hidden = Boolean(producto);
  if (producto) return mostrarDetalle(producto);

  document.title = `${catalogo.tienda.nombre} — Tienda demo`;
  const destino = location.hash.length > 1 && document.querySelector(location.hash);
  destino ? destino.scrollIntoView() : window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", enrutar);

// =====================================================================
// Arranque: cargar catálogo y pintar todo
// =====================================================================
(async () => {
  catalogo = await (await fetch("/api/catalogo")).json();
  catalogo.productos.forEach((p) => (porId[p.id] = p));

  // Recuperar el carrito guardado (ignorando productos que ya no existan)
  for (const [id, n] of JSON.parse(localStorage.getItem("carrito") || "[]")) if (porId[id] && n > 0) carrito.set(id, n);

  $("#aviso-simulado").hidden = catalogo.proveedor !== "simulado";
  $("#txt-envio").textContent = "desde " + cop(catalogo.tienda.envio_gratis_desde);
  pintarBanner();
  pintarOutlet();
  // Texto del banner con el descuento máximo real del Outlet
  const maxDesc = Math.max(...catalogo.productos.filter((p) => p.precio_antes).map(descuento));
  $("#btn-outlet").textContent = `Ver Outlet hasta −${maxDesc}%`;
  pintarFiltros();
  pintarGrid();
  pintarCarrito();
  pintarRapidas();
  enrutar(); // por si la página se abrió directamente en #producto/ID
  burbuja("¡Hola! Soy Luz 🌸 ¿Buscas algo para tu piel, cabello o maquillaje? Cuéntame y te recomiendo.", "bot");
})();
