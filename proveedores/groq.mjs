// =====================================================================
// proveedores/groq.mjs — Implementación GRATUITA con Groq (modelos
// abiertos en la nube: GPT-OSS, Qwen...). Tiene un plan gratis con límites por
// minuto/día; suficiente para pruebas y demos, no para producción.
//
// Clave gratis: https://console.groq.com/keys  ->  variable GROQ_API_KEY
// Groq expone una API compatible con el formato de OpenAI, por eso se
// llama con fetch sin instalar nada.
// =====================================================================
const MODELO = process.env.GROQ_MODELO || "openai/gpt-oss-120b";

export async function responder({ system, historial }, reintento = false) {
  if (!process.env.GROQ_API_KEY) throw new Error("Falta GROQ_API_KEY (ver .env.example)");

  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODELO,
      // En este formato las instrucciones van como primer mensaje "system".
      messages: [{ role: "system", content: system }, ...historial],
      // Modo JSON: obliga a devolver un objeto JSON válido. La forma exacta
      // (claves) se pide en el prompt; el servidor la valida después.
      response_format: { type: "json_object" },
      temperature: 0.4,
    }),
  });
  // 429 = se superó el límite del plan gratis (≈8.000 tokens/minuto, unos
  // 3 mensajes por minuto con este catálogo). Se espera lo que indica Groq
  // y se reintenta una sola vez, si la espera es razonable.
  if (r.status === 429 && !reintento) {
    const espera = Number(r.headers.get("retry-after")) || 10;
    if (espera <= 20) {
      await new Promise((ok) => setTimeout(ok, espera * 1000 + 500));
      return responder({ system, historial }, true);
    }
  }
  if (!r.ok) {
    const cuerpo = await r.text();
    // El modelo se negó con texto libre y rompió el formato JSON (pasa con
    // peticiones manipuladas). Se responde con una negativa amable.
    if (r.status === 400 && cuerpo.includes("json_validate_failed")) {
      return { respuesta: "Con eso no te puedo ayudar 🙈. ¿Te ayudo a encontrar algún producto?", productos: [], escalar_a_humano: false };
    }
    throw new Error(`Groq respondió ${r.status}: ${cuerpo}`);
  }

  const datos = await r.json();
  return JSON.parse(datos.choices[0].message.content);
}
