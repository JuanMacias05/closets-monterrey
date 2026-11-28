# Panel de calidad del smoke Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar en GitHub Pages un panel con estilo BZRS (resumen, pruebas, historial de 30 corridas) y mover el reporte de Playwright a `/reporte/`.

**Architecture:** El smoke escribe un JSON de Playwright. Un generador en Node (`scripts/smoke-panel/`) lo combina con el `calidad.json` publicado antes y escribe `calidad.json` + un `index.html` estático con los datos incrustados. El workflow publica la carpeta `smoke-site/`.

**Tech Stack:** Node 22 (ESM, sin dependencias nuevas), Vitest, Playwright JSON/HTML reporters, GitHub Actions + Pages.

**Spec:** `docs/superpowers/specs/2026-11-28-panel-calidad-smoke-design.md`

## Global Constraints

- Paleta: fondo `#faf9f6`, piedra (stone de Tailwind), pino `#1f3a2e`; títulos serif; etiquetas Archivo Narrow en mayúsculas.
- Historial: últimas 30 corridas, deduplicado por número de corrida.
- Estado `sin-datos` si no hay reporte o no se ejecutó ninguna prueba; nunca `ok`.
- Todo texto que venga de las pruebas pasa por `escapeHtml`.
- Descargar el `calidad.json` anterior: 200 = usarlo, 404 = primera corrida, otro código = fallar sin publicar.

## Review Focus

1. Reporte ausente o vacío (corrida interrumpida) → `sin-datos`, el historial se conserva.
2. Mensajes de error con códigos ANSI y `<script>` → texto limpio y escapado.
3. Re-ejecución de la misma corrida (mismo `run.number`) → no duplica el historial.
4. `calidad.json` anterior con otro formato (sin `history`) → se ignora sin romper.
5. Prueba que pasó al reintentar → cuenta como flaky, no como pasada ni fallida.

---

### Task 1: `buildSummary` (datos)

**Files:** Create `scripts/smoke-panel/resumen.mjs`, `scripts/smoke-panel/resumen.test.mjs`, fixture `scripts/smoke-panel/fixtures/playwright.json` (salida real del smoke). Modify `vitest.config.ts` (include `scripts/**/*.test.mjs`).

**Interfaces — Produces:** `buildSummary({ report, run, previous }) -> Summary` donde
`run = { number, url, commit, branch, date }` y
`Summary = { version: 1, status: "ok"|"fallo"|"sin-datos", run, counts: { passed, failed, flaky, skipped, total }, durationMs, tests: [{ id, title, file, status: "passed"|"failed"|"flaky"|"skipped", durationMs, error }], history: [{ number, date, status, passed, total, flaky, durationMs, url }] }`.
Mapeo Playwright: `expected`→passed, `unexpected`→failed, `flaky`→flaky, `skipped`→skipped. `error` = primer error del último intento, sin ANSI, máximo 400 caracteres.

- [ ] Pruebas: resumen de la fixture real (9 pasaron, estado `ok`); un fallo → `fallo`; flaky; sin reporte → `sin-datos` conservando historial; ANSI eliminado y error recortado; historial con tope 30 y sin duplicar `run.number`; `previous` sin `history` se ignora.
- [ ] Correr, ver fallar, implementar, ver pasar.

### Task 2: `renderPage` (HTML con estilo BZRS)

**Files:** Create `scripts/smoke-panel/pagina.mjs`, `scripts/smoke-panel/pagina.test.mjs`.

**Interfaces — Consumes:** `Summary`. **Produces:** `renderPage(summary) -> string`, `escapeHtml(text) -> string`.

- [ ] Pruebas: incluye "BZRS" y "Smoke de producción"; franja según estado (`Todo en verde` / `Hay pruebas fallando` / `Sin datos`); cada prueba con enlace `reporte/#?testId=<id>`; un error con `<script>` sale escapado; filas de historial; `lang="es-MX"` y viewport.
- [ ] Filtros (Todas / Fallidas / Flaky) y búsqueda con un `<script>` inline chico; la página se lee sin JS.

### Task 3: CLI, config y workflow

**Files:** Create `scripts/smoke-panel/generar.mjs`. Modify `playwright.smoke.config.ts` (reporters `json` → `results-smoke/playwright.json`, `html` → `smoke-site/reporte`), `.gitignore` (`/smoke-site/`, `/results-smoke/`), `package.json` (`smoke:panel`), `.github/workflows/smoke.yml`.

- [ ] `node scripts/smoke-panel/generar.mjs --playwright <ruta> --anterior <ruta> --salida smoke-site --run-number N --run-url URL --commit SHA --branch main` escribe `smoke-site/calidad.json` e `index.html`.
- [ ] Workflow: descargar `calidad.json` publicado (200/404/otro), generar, subir `smoke-site`.
- [ ] Verificación: smoke real contra producción → abrir `smoke-site/index.html` en Playwright y tomar captura en escritorio y móvil; `npm test`, `typecheck`, `lint` y YAML válidos.
