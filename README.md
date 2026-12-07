# Demo: tienda de belleza con asesora virtual (Luz)

Tienda online ficticia ("Lumière Beauty"):
- Banner, sección Outlet con descuentos, catálogo con filtros y botón de inicio de sesión (inactivo).
- Carrito con imágenes, cantidades, barra de progreso hacia el envío gratis y guardado en el navegador.
- Chat con IA que recomienda productos. Se agregan al carrito desde el chat, uno por uno o todos juntos.
- Preguntas frecuentes respondidas **sin IA**, desde los mismos datos de la tienda.
- Escala a una asesora humana por WhatsApp.

El modelo de IA es **intercambiable**.

## Estructura
```
server.mjs            Backend HTTP: rutas, FAQ, validación de entrada y salida
sesiones.mjs          Historial de cada conversación guardado en el servidor
limites.mjs           Límite de mensajes a la IA por visitante (IP) y por día
prompt.mjs            Instrucciones, reglas de seguridad y formato de respuesta
catalogo.json         Datos del negocio: para otro cliente solo se cambia esto
proveedores/
  index.mjs           Selector: IA=claude | groq | ollama | simulado
  claude.mjs          Claude (Anthropic): de pago por uso
  groq.mjs            Groq: plan gratis (~3 mensajes por minuto)
  ollama.mjs          Modelo local en tu PC
  simulado.mjs        Sin IA
public/
  index.html          Estructura
  styles.css          Estilos
  app.js              Lógica del navegador (imágenes SVG, carrito, chat)
pruebas/
  ataques.mjs         Batería de ataques contra la IA (red teaming)
  INFORME-SEGURIDAD.md
```

## API
- `GET /api/catalogo`: tienda, productos y preguntas frecuentes.
- `POST /api/chat` con `{ sesion?, mensaje }` responde con IA. Con `{ sesion?, faq: n }` responde la pregunta frecuente n sin IA.
- Ambas devuelven `{ sesion, respuesta, productos, escalar_a_humano, origen }`.

## Límites (protegen la cuota del plan gratis)
Cada visitante puede enviar `LIMITE_IA_HORA` mensajes por hora a la IA (por defecto 10), y la demo completa `LIMITE_IA_DIA` por día (por defecto 300). Las preguntas frecuentes no cuentan. Al publicar detrás de un proxy (Render, Railway) define `TRUST_PROXY=1` para que se use la IP real del visitante.

## Correr
```bash
npm install
cp .env.example .env    # IA=groq + GROQ_API_KEY, por ejemplo
npm start               # http://localhost:3000
# Batería de ataques: pon LIMITE_IA_HORA=100 en .env, reinicia el servidor y en otra terminal:
node pruebas/ataques.mjs
```
