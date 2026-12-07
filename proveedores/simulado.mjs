// =====================================================================
// proveedores/simulado.mjs — Sin IA: respuestas por palabras clave.
// Sirve para mostrar la interfaz sin costo ni conexión. Cumple el mismo
// contrato que los demás proveedores.
// =====================================================================
export async function responder({ historial, catalogo }) {
  const ultimo = String(historial.at(-1)?.content ?? "").toLowerCase();
  const t = catalogo.tienda;
  const busca = (...palabras) => palabras.some((p) => ultimo.includes(p));
  const r = (respuesta, productos = [], escalar_a_humano = false) => ({ respuesta, productos, escalar_a_humano });

  if (busca("asesor", "persona", "humano", "reclamo")) return r("¡Claro! Te paso con una asesora por WhatsApp 💬", [], true);
  if (busca("envío", "envio", "llega", "domicilio")) return r(t.envios);
  if (busca("pago", "pagar", "nequi", "pse", "tarjeta")) return r(t.pagos);
  if (busca("devol", "cambio")) return r(t.devoluciones);
  if (busca("grasa", "brillo", "poros", "acné", "acne", "granos")) return r("Para piel grasa te recomiendo controlar el brillo sin resecar. Este kit trae la rutina completa con 15% de descuento ✨", ["KIT-01", "SER-02", "SOL-01"]);
  if (busca("seca", "tirante", "descama", "sensible")) return r("Para piel seca o sensible lo clave es hidratar y reparar la barrera 💧", ["KIT-02", "SER-03", "HID-02"]);
  if (busca("mancha", "opaca", "luminos")) return r("La Vitamina C ilumina y unifica el tono. Úsala de día siempre con protector solar ☀️", ["SER-01", "SOL-02"]);
  if (busca("pelo", "cabello", "caída", "caida")) return r("Para el cabello tengo estas dos opciones según lo que necesites:", ["CAB-01", "CAB-02"]);
  if (busca("maquillaje", "base", "labial", "pestañ")) return r("¡Mira nuestros favoritos de maquillaje! 💄", ["MAQ-01", "MAQ-03", "MAQ-02"]);
  return r("¡Hola! Soy Luz 🌸 (modo demo sin IA). Cuéntame: ¿tu piel es grasa, seca, mixta o sensible? También te ayudo con envíos y pagos.");
}
