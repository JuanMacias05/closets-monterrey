#!/usr/bin/env node
// Writes the smoke panel (index.html + calidad.json) into the site folder.
//
//   node scripts/smoke-panel/generar.mjs --playwright results-smoke/playwright.json \
//     --anterior anterior.json --salida smoke-site --run-number 12 --run-url <url> --commit <sha>
//
// A missing or unreadable report is not an error: the panel then says "Sin datos" and the
// history is kept, so an interrupted run still shows up.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { renderPage } from "./pagina.mjs";
import { buildSummary } from "./resumen.mjs";

const { values: args } = parseArgs({
  options: {
    playwright: { type: "string", default: "results-smoke/playwright.json" },
    anterior: { type: "string" },
    salida: { type: "string", default: "smoke-site" },
    "run-number": { type: "string", default: "0" },
    "run-url": { type: "string", default: "" },
    commit: { type: "string", default: "" },
    branch: { type: "string", default: "main" },
  },
});

function readJson(path) {
  if (!path || !existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    console.warn(`No se pudo leer ${path}: ${error.message}`);
    return undefined;
  }
}

const report = readJson(args.playwright);
const run = {
  number: Number(args["run-number"]),
  url: args["run-url"],
  commit: args.commit,
  branch: args.branch,
  date: report?.stats?.startTime ?? new Date().toISOString(),
};
const summary = buildSummary({ report, run, previous: readJson(args.anterior) });

mkdirSync(args.salida, { recursive: true });
writeFileSync(join(args.salida, "calidad.json"), `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(join(args.salida, "index.html"), renderPage(summary));
console.log(`Panel: ${summary.status} · ${summary.counts.passed}/${summary.counts.total} · historial ${summary.history.length} → ${args.salida}/`);
