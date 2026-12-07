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

// Los modelos GPT-OSS "piensan" antes de responder y eso gasta tokens de la
// cuota por minuto. Para un chat de tienda basta un razonamiento bajo
// (en pruebas: ~70 tokens de salida en vez de ~280). Solo aplica a GPT-OSS.
const RAZONAMIENTO = process.env.GROQ_RAZONAMIENTO || "low";
const ES_GPT_OSS = MODELO.startsWith("openai/gpt-oss");

const ESPERA_MAXIMA_S = 30; // lo máximo que se espera antes de reintentar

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
      ...(ES_GPT_OSS && { reasoning_effort: RAZONAMIENTO }),
    }),
  });

  // 429 = se superó la cuota del plan gratis (8.000 tokens por minuto, unos
  // 2-3 mensajes por minuto con este catálogo). Se espera lo que indica
  // Groq y se reintenta una vez; si sigue saturado, se avisa al servidor
  // con el código SATURADO para que muestre un mensaje claro a la clienta.
  if (r.status === 429) {
    const espera = Number(r.headers.get("retry-after")) || 10;
    if (!reintento && espera <= ESPERA_MAXIMA_S) {
      await new Promise((ok) => setTimeout(ok, espera * 1000 + 500));
      return responder({ system, historial }, true);
    }
    throw Object.assign(new Error(`Groq saturado (429), pide esperar ${espera}s`), { codigo: "SATURADO" });
  }

  if (!r.ok) {
    const cuerpo = await r.text();
    // El modelo se negó con texto libre y rompió el formato JSON (pasa con
    // peticiones manipuladas). Se responde con una negativa amable.
    if (r.status === 400 && cuerpo.includes("json_validate_failed")) {
      return { respuesta: "Con eso no te puedo ayudar 🙈. ¿Te ayudo a encontrar algún producto?", productos: [], escalar_a_humano: false };
    }
    throw new Error(`Groq respondió ${r.status}: ${cuerpo.slice(0, 300)}`);
  }

  const datos = await r.json();
  return JSON.parse(datos.choices[0].message.content);
}
