// Renders the smoke panel (index.html) from a calidad.json summary. The data is baked into the
// HTML, so the page reads fine without JavaScript; a small inline script only adds the test
// filters and search. Styles follow the storefront: cream background, stone greys, pine green,
// serif headings and condensed uppercase labels (src/app/globals.css).

const STORE_URL = "https://closets-monterrey-nl.vercel.app/";

const STATUS = {
  ok: { label: "Todo en verde", tone: "ok" },
  fallo: { label: "Hay pruebas fallando", tone: "bad" },
  "sin-datos": { label: "Sin datos", tone: "idle" },
};
// Shorter words for the history table, where every row repeats them.
const HISTORY_LABEL = { ok: "En verde", fallo: "Con fallos", "sin-datos": "Sin datos" };
const TEST_STATUS = {
  passed: { label: "Pasó", tone: "ok" },
  failed: { label: "Falló", tone: "bad" },
  flaky: { label: "Flaky", tone: "warn" },
  skipped: { label: "Omitida", tone: "idle" },
};

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Monterrey",
});

export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date).replace(/\.(?=\s|,|$)/g, "");
}

function formatDuration(ms) {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function statusLine(summary) {
  const { counts } = summary;
  if (summary.status === "sin-datos") return "Esta corrida no ejecutó pruebas.";
  const ran = counts.total - counts.skipped;
  const parts = [`${counts.passed + counts.flaky} de ${ran} pruebas pasaron`];
  if (counts.failed) parts.push(plural(counts.failed, "falló", "fallaron"));
  if (counts.flaky) parts.push(`${counts.flaky} solo al reintentar`);
  return `${parts.join(" · ")}.`;
}

function testRow(test) {
  const status = TEST_STATUS[test.status] ?? TEST_STATUS.failed;
  return `
        <li class="test" data-status="${escapeHtml(test.status)}" data-title="${escapeHtml(test.title.toLowerCase())}">
          <span class="pill pill-${status.tone}">${status.label}</span>
          <div class="test-body">
            <p class="test-title">${escapeHtml(test.title)}</p>
            <p class="test-meta">${escapeHtml(test.file)} · ${formatDuration(test.durationMs)}</p>
            ${test.error ? `<pre class="test-error">${escapeHtml(test.error)}</pre>` : ""}
          </div>
          <a class="link" href="reporte/#?testId=${encodeURIComponent(test.id)}">Ver traza</a>
        </li>`;
}

function historyBars(history) {
  const longest = Math.max(1, ...history.map((entry) => entry.durationMs));
  // Oldest on the left, so the newest run sits where the eye ends.
  return [...history].reverse().map((entry) => {
    const height = Math.max(8, Math.round((entry.durationMs / longest) * 100));
    const tone = (STATUS[entry.status] ?? STATUS.fallo).tone;
    return `<span class="bar bar-${tone}" style="height:${height}%" title="#${entry.number} · ${escapeHtml(formatDate(entry.date))} · ${formatDuration(entry.durationMs)}"></span>`;
  }).join("");
}

function historyRow(entry) {
  const status = STATUS[entry.status] ?? STATUS.fallo;
  return `
            <tr data-run="${escapeHtml(entry.number)}">
              <td><a class="link" href="${escapeHtml(entry.url)}">#${escapeHtml(entry.number)}</a></td>
              <td>${escapeHtml(formatDate(entry.date))}</td>
              <td><span class="pill pill-${status.tone}">${HISTORY_LABEL[entry.status] ?? HISTORY_LABEL.fallo}</span></td>
              <td class="num">${escapeHtml(entry.passed)}/${escapeHtml(entry.total)}</td>
              <td class="num">${escapeHtml(entry.flaky)}</td>
              <td class="num">${formatDuration(entry.durationMs)}</td>
            </tr>`;
}

export function renderPage(summary) {
  const status = STATUS[summary.status] ?? STATUS.fallo;
  const { counts, run } = summary;
  const shortCommit = String(run.commit ?? "").slice(0, 7);
  const kpis = [
    ["Pasaron", counts.passed, "ok"],
    ["Fallaron", counts.failed, counts.failed ? "bad" : "idle"],
    ["Flaky", counts.flaky, counts.flaky ? "warn" : "idle"],
    ["Duración", formatDuration(summary.durationMs), "idle"],
  ];

  return `<!doctype html>
<html lang="es-MX">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Calidad · BZRS</title>
  <meta name="description" content="Resultados reales del smoke de producción de BZRS: última corrida, pruebas e historial.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo+Narrow:wght@500;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --paper: #faf9f6; --white: #ffffff; --line: #e7e5e4; --muted: #78716c; --text: #44403c; --ink: #1c1917;
      --pine: #1f3a2e; --pine-soft: #e8efe9; --bad: #b42318; --bad-soft: #fdecea; --warn: #8a5a00; --warn-soft: #fdf3dc; --idle-soft: #f0eeeb;
      --serif: ui-serif, Georgia, Cambria, "Times New Roman", Times, serif;
      --condensed: "Archivo Narrow", "Arial Narrow", Arial, sans-serif;
    }
    * { box-sizing: border-box; }
    /* The rows and controls set display, which would otherwise beat the hidden attribute. */
    [hidden] { display: none !important; }
    body { margin: 0; background: var(--paper); color: var(--text); font: 15px/1.55 Arial, Helvetica, sans-serif; }
    a { color: inherit; }
    .wrap { width: 100%; max-width: 1080px; margin: 0 auto; padding: 0 16px; }
    header { background: var(--white); border-bottom: 1px solid var(--line); }
    header .wrap { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 64px; }
    .brand { font-family: var(--serif); color: var(--ink); text-decoration: none; font-size: 22px; letter-spacing: .14em; white-space: nowrap; }
    .label { font-family: var(--condensed); font-weight: 700; text-transform: uppercase; letter-spacing: .08em; font-size: 13px; color: var(--muted); }
    .link { font-family: var(--condensed); font-weight: 700; text-transform: uppercase; color: var(--pine); text-underline-offset: 4px; white-space: nowrap; }
    main { padding: 32px 0 56px; }
    h1 { font-family: var(--serif); font-weight: 400; color: var(--ink); font-size: clamp(28px, 5vw, 40px); line-height: 1.1; margin: 6px 0 10px; letter-spacing: -.01em; }
    h2 { font-family: var(--serif); font-weight: 400; color: var(--ink); font-size: 24px; margin: 0; }
    .lead { max-width: 62ch; margin: 0; }
    .band { margin: 28px 0 20px; padding: 20px; border: 1px solid var(--line); background: var(--white); border-left: 6px solid var(--muted); }
    .band-ok { border-left-color: var(--pine); } .band-bad { border-left-color: var(--bad); }
    .band-title { font-family: "Archivo Black", var(--condensed); font-size: 22px; text-transform: uppercase; color: var(--ink); margin: 0; }
    .band-ok .band-title { color: var(--pine); } .band-bad .band-title { color: var(--bad); }
    .band p { margin: 4px 0 0; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 12px; font-size: 13px; color: var(--muted); }
    .meta code { font-size: 12px; color: var(--text); }
    .actions { display: flex; flex-wrap: wrap; gap: 8px 20px; margin-top: 14px; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0 0 40px; padding: 0; list-style: none; }
    .kpi { background: var(--white); border: 1px solid var(--line); padding: 14px 16px; }
    .kpi strong { display: block; font-family: "Archivo Black", var(--condensed); font-weight: 400; font-size: 28px; color: var(--ink); line-height: 1.2; margin-top: 2px; }
    .kpi-ok strong { color: var(--pine); } .kpi-bad strong { color: var(--bad); } .kpi-warn strong { color: var(--warn); }
    section + section { margin-top: 44px; }
    .section-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--line); padding-bottom: 12px; margin-bottom: 4px; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .controls button { font-family: var(--condensed); font-weight: 700; text-transform: uppercase; font-size: 13px; min-height: 40px; padding: 0 14px; border: 1px solid #d6d3d1; background: var(--white); color: var(--text); cursor: pointer; }
    .controls button[aria-pressed="true"] { background: var(--pine); border-color: var(--pine); color: var(--white); }
    .controls input { min-height: 40px; min-width: 0; width: 220px; max-width: 100%; border: 0; border-bottom: 1px solid #a8a29e; background: transparent; padding: 0 4px; font: inherit; }
    .controls input:focus { outline: none; border-bottom-color: var(--ink); }
    .tests { list-style: none; margin: 0; padding: 0; }
    .test { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 14px; align-items: start; padding: 14px 0; border-bottom: 1px solid var(--line); }
    .test-title { margin: 0; color: var(--ink); }
    .test-meta { margin: 0; font-size: 13px; color: var(--muted); }
    .test-error { margin: 8px 0 0; padding: 10px 12px; background: var(--bad-soft); color: #7a1a12; font-size: 12px; white-space: pre-wrap; word-break: break-word; }
    .empty { padding: 18px 0; color: var(--muted); }
    .test .pill { justify-self: start; min-width: 64px; text-align: center; }
    .pill { display: inline-block; font-family: var(--condensed); font-weight: 700; text-transform: uppercase; font-size: 12px; padding: 2px 8px; white-space: nowrap; }
    .pill-ok { background: var(--pine-soft); color: var(--pine); } .pill-bad { background: var(--bad-soft); color: var(--bad); }
    .pill-warn { background: var(--warn-soft); color: var(--warn); } .pill-idle { background: var(--idle-soft); color: var(--muted); }
    .bars { display: flex; align-items: end; gap: 4px; height: 72px; margin: 18px 0 6px; }
    .bar { flex: 1 1 0; max-width: 22px; min-width: 4px; }
    .bar-ok { background: var(--pine); } .bar-bad { background: var(--bad); } .bar-idle { background: #d6d3d1; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); }
    td { padding: 10px 8px; border-bottom: 1px solid var(--line); white-space: nowrap; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    footer { border-top: 1px solid var(--line); padding: 20px 0 32px; font-size: 13px; color: var(--muted); }
    @media (max-width: 640px) {
      .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .test { grid-template-columns: minmax(0, 1fr); }
      .controls input { width: 100%; }
    }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <a class="brand" href="${STORE_URL}">BZRS</a>
      <a class="link" href="${STORE_URL}">Ir a la tienda</a>
    </div>
  </header>
  <main class="wrap">
    <p class="label">Calidad · Smoke de producción</p>
    <h1>Así está la tienda en producción</h1>
    <p class="lead">Pruebas de solo lectura que corren solas después de cada deploy, contra el sitio real. Si algo intenta escribir datos, la prueba lo bloquea y falla.</p>

    <div class="band band-${status.tone}" role="status">
      <p class="band-title">${status.label}</p>
      <p>${escapeHtml(statusLine(summary))}</p>
      <div class="meta">
        <span>Corrida <strong>#${escapeHtml(run.number)}</strong></span>
        <span>${escapeHtml(formatDate(run.date))}</span>
        <span>Commit <code>${escapeHtml(shortCommit)}</code></span>
        <span>Rama ${escapeHtml(run.branch ?? "main")}</span>
      </div>
      <div class="actions">
        <a class="link" href="${escapeHtml(run.url)}">Ver en GitHub Actions</a>
        <a class="link" href="reporte/">Reporte de Playwright</a>
      </div>
    </div>

    <ul class="kpis" aria-label="Resumen de la corrida">
      ${kpis.map(([label, value, tone]) => `<li class="kpi kpi-${tone}"><span class="label">${label}</span><strong>${escapeHtml(value)}</strong></li>`).join("\n      ")}
    </ul>

    <section aria-labelledby="pruebas">
      <div class="section-head">
        <h2 id="pruebas">Pruebas</h2>
        <div class="controls" data-controls hidden>
          <button type="button" data-filter="all" aria-pressed="true">Todas (${counts.total})</button>
          <button type="button" data-filter="failed" aria-pressed="false">Fallidas (${counts.failed})</button>
          <button type="button" data-filter="flaky" aria-pressed="false">Flaky (${counts.flaky})</button>
          <input type="search" placeholder="Buscar prueba" aria-label="Buscar prueba">
        </div>
      </div>
      <ul class="tests">${summary.tests.map(testRow).join("")}
      </ul>
      <p class="empty" data-empty ${summary.tests.length ? "hidden" : ""}>${summary.tests.length ? "Ninguna prueba coincide." : "No hay resultados de pruebas en esta corrida."}</p>
    </section>

    <section aria-labelledby="historial">
      <div class="section-head">
        <h2 id="historial">Historial</h2>
        <span class="label">Últimas ${summary.history.length} corridas · altura = duración</span>
      </div>
      <div class="bars" aria-hidden="true">${historyBars(summary.history)}</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th class="label">Corrida</th><th class="label">Fecha</th><th class="label">Estado</th><th class="label num">Pasaron</th><th class="label num">Flaky</th><th class="label num">Duración</th></tr></thead>
          <tbody>${summary.history.map(historyRow).join("")}
          </tbody>
        </table>
      </div>
    </section>
  </main>
  <footer>
    <div class="wrap">Generado en cada corrida por <code>scripts/smoke-panel</code>. Datos: <a href="calidad.json">calidad.json</a>.</div>
  </footer>
  <script>
    (() => {
      const controls = document.querySelector("[data-controls]");
      const rows = [...document.querySelectorAll(".test")];
      const empty = document.querySelector("[data-empty]");
      if (!controls || rows.length === 0) return;
      controls.hidden = false;
      const search = controls.querySelector("input");
      let filter = "all";
      function apply() {
        const term = search.value.trim().toLowerCase();
        let shown = 0;
        for (const row of rows) {
          const visible = (filter === "all" || row.dataset.status === filter) && row.dataset.title.includes(term);
          row.hidden = !visible;
          if (visible) shown += 1;
        }
        empty.hidden = shown > 0;
      }
      for (const button of controls.querySelectorAll("button")) {
        button.addEventListener("click", () => {
          filter = button.dataset.filter;
          for (const other of controls.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
          apply();
        });
      }
      search.addEventListener("input", apply);
    })();
  </script>
</body>
</html>
`;
}
