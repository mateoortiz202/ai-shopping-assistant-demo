// =====================================================================
// proveedores/claude.mjs — Implementación con Claude (Anthropic).
//
// CONTRATO que cumple TODO proveedor (ver proveedores/index.mjs):
//   responder({ system, historial, schema, catalogo })
//     -> Promise<{ respuesta, productos, escalar_a_humano }>
//
// Para usar otro modelo NO se toca este archivo: se crea otro proveedor
// con la misma función `responder` y se elige con la variable IA.
// Credenciales: `ant auth login` o la variable ANTHROPIC_API_KEY.
// =====================================================================
import Anthropic from "@anthropic-ai/sdk";

const MODELO = process.env.CLAUDE_MODELO || "claude-opus-5-5";
let client = null; // se crea en la primera petición

export async function responder({ system, historial, schema }) {
  client ??= new Anthropic(); // toma la credencial del entorno

  const response = await client.beta.messages.create({
    model: MODELO,
    max_tokens: 16000,
    // Si el modelo rechaza una petición, la API reintenta con otro modelo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // effort bajo: chat de tienda = respuestas rápidas y baratas.
    // format: obliga a responder con el JSON definido en prompt.mjs.
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: historial, // [{ role: "user"|"assistant", content: "..." }]
  });

  if (response.stop_reason === "refusal") {
    return { respuesta: "Uy, con eso no te puedo ayudar. ¿Te cuento sobre nuestros productos?", productos: [], escalar_a_humano: false };
  }
  const texto = response.content.find((b) => b.type === "text")?.text ?? "{}";
  return JSON.parse(texto);
}
