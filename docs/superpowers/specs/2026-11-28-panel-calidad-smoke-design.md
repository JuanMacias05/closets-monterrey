# Panel de calidad del smoke, con historial y estilo BZRS

Fecha: 2026-11-28 · Sigue a `2026-11-28-smoke-produccion-design.md`

## Por qué

El reporte del smoke en GitHub Pages es el HTML de Playwright: muestra solo la última corrida
y no se parece a la tienda. Juan quiere un panel como el `/calidad` de su portafolio
(resumen, resultados por prueba, historial) y que se vea como BZRS. Es evidencia pública que
enlazan su CV y su portafolio.

## Metas

- `juanmacias05.github.io/closets-monterrey/` es el panel; el reporte de Playwright pasa a
  `/reporte/`.
- Resumen de la última corrida, resultados por prueba con filtros y búsqueda, e historial de
  las últimas 30 corridas.
- Look de la tienda: fondo `#faf9f6`, tonos piedra, verde pino `#1f3a2e`, títulos con serif,
  etiquetas en Archivo Narrow en mayúsculas, la marca "BZRS Monterrey" como en el header.

## No metas

- Cambiar el diseño del reporte de Playwright (es una app cerrada; se enlaza para capturas y
  trazas).
- Tocar la tienda: el panel no vive en `closets-monterrey-nl.vercel.app` (opción B descartada).
- Modo oscuro (la tienda no lo tiene).

## Anti-metas

- Que el panel diga "en verde" cuando no corrió ninguna prueba: sin resultados = "Sin datos".
- Perder el historial porque falló la descarga del `calidad.json` anterior: si responde algo
  que no sea 200 o 404, el paso de publicar falla y Pages conserva la versión anterior.
- Inyectar HTML desde un mensaje de error: todo texto que venga de las pruebas se escapa.

## Enfoques considerados

- **A. Panel estático en GitHub Pages (elegido por Juan).** La tienda no se toca y su deploy no
  depende del smoke.
- B. Ruta `/calidad` dentro de la tienda, como el portafolio. Descartado: es un sitio para
  compradoras y un panel en rojo ahí se vería raro.

## Diseño

- `playwright.smoke.config.ts`: agrega el reporter `json` en `results-smoke/playwright.json` y
  mueve el HTML a `smoke-site/reporte/`.
- Generador `scripts/smoke-panel/` (Node, sin dependencias nuevas, con pruebas en Vitest):
  - `resumen.mjs`: funciones puras que convierten el JSON de Playwright + datos de la corrida
    (número, commit, fecha, URL de Actions) + el `calidad.json` anterior en el nuevo
    `calidad.json`: estado (`ok` / `fallo` / `sin-datos`), conteos (pasaron, fallaron, flaky,
    omitidas), duración, lista de pruebas (título, archivo, estado, duración, primer error
    recortado, enlace a la prueba en `/reporte/`) e historial deduplicado por número de
    corrida, con tope de 30.
  - `pagina.mjs`: arma `index.html` con los datos ya incrustados (la página se lee sin
    JavaScript; un script chico solo agrega filtros y búsqueda) y estilos en línea.
  - `generar.mjs`: CLI que lee archivos, llama a los dos y escribe `calidad.json` +
    `index.html` en la carpeta del sitio.
- Panel, de arriba abajo: marca + "Calidad · Smoke de producción"; franja de estado con
  corrida, commit, fecha y enlaces (GitHub Actions, reporte de Playwright); tarjetas de
  pasaron / fallaron / flaky / duración; lista de pruebas con filtros Todas / Fallidas / Flaky,
  búsqueda y "ver traza"; tabla de historial (fecha, estado, pasaron/total, flaky, duración).
  Se lee en celular sin scroll horizontal.
- Workflow `smoke.yml`: tras el smoke, descarga el `calidad.json` publicado (404 = primera
  corrida), corre el generador con los datos de la corrida y publica la carpeta completa.

## Lo que queda a quien lo construya

- Detalle visual dentro de la paleta y las fuentes de arriba.
- Cómo se forma el enlace a cada prueba dentro del reporte de Playwright.
