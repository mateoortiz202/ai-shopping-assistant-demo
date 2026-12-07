// =====================================================================
// proveedores/index.mjs — Selector de proveedor de IA.
//
// Todo proveedor exporta la misma función:
//   responder({ system, historial, schema, catalogo })
//     -> Promise<{ respuesta: string, productos: string[], escalar_a_humano: boolean }>
//
// Para agregar otro modelo (OpenAI, Gemini, uno propio...):
//   1. Crear proveedores/<nombre>.mjs con esa función.
//   2. Registrarlo en PROVEEDORES.
//   3. Arrancar con IA=<nombre>.
// El resto del sistema (servidor, prompt, frontend) no cambia.
// =====================================================================
const PROVEEDORES = {
  claude: () => import("./claude.mjs"),
  groq: () => import("./groq.mjs"),
  ollama: () => import("./ollama.mjs"),
  simulado: () => import("./simulado.mjs"),
};

export async function cargarProveedor(nombre) {
  const cargar = PROVEEDORES[nombre];
  if (!cargar) throw new Error(`Proveedor "${nombre}" no existe. Opciones: ${Object.keys(PROVEEDORES).join(", ")}`);
  return cargar(); // import dinámico: solo se carga el SDK del proveedor usado
}
