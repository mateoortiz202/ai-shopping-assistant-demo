// =====================================================================
// proveedores/ollama.mjs — Modelo abierto corriendo EN TU PROPIO PC con
// Ollama. Gratis, sin cuenta y sin que los datos salgan del equipo.
// Sin tarjeta gráfica responde lento (varios segundos por mensaje) y un
// modelo pequeño se equivoca más que uno grande en la nube.
//
// Instalar: https://ollama.com  ->  `ollama pull qwen2.5:3b`
// =====================================================================
const URL_OLLAMA = process.env.OLLAMA_URL || "http://localhost:11434";
const MODELO = process.env.OLLAMA_MODELO || "qwen2.5:3b";

export async function responder({ system, historial, schema }) {
  const r = await fetch(`${URL_OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELO,
      messages: [{ role: "system", content: system }, ...historial],
      format: schema, // Ollama acepta un JSON Schema para forzar el formato
      stream: false,
      options: { temperature: 0.4 },
    }),
  });
  if (!r.ok) throw new Error(`Ollama respondió ${r.status}: ${await r.text()}`);

  const datos = await r.json();
  return JSON.parse(datos.message.content);
}
