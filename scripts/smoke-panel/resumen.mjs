// Turns a Playwright JSON report of the production smoke into the panel's calidad.json
// (docs/superpowers/specs/2026-11-28-panel-calidad-smoke-design.md). Pure functions: the CLI
// (generar.mjs) does the file reading and writing.

const HISTORY_LIMIT = 30;
const ERROR_LIMIT = 400;
const STATUS_BY_OUTCOME = { expected: "passed", unexpected: "failed", flaky: "flaky", skipped: "skipped" };

const ANSI = /\u001b\[[0-9;]*m/g;

function firstError(results) {
  const last = results.at(-1);
  const message = last?.errors?.[0]?.message ?? last?.error?.message;
  if (!message) return null;
  const clean = message.replace(ANSI, "").trim();
  return clean.length > ERROR_LIMIT ? `${clean.slice(0, ERROR_LIMIT - 1)}…` : clean;
}

function collectSpecs(suites, file) {
  return (suites ?? []).flatMap((suite) => [
    ...(suite.specs ?? []).map((spec) => ({ spec, file: spec.file ?? suite.file ?? file })),
    ...collectSpecs(suite.suites, suite.file ?? file),
  ]);
}

function testsOf(report) {
  return collectSpecs(report?.suites).flatMap(({ spec, file }) => (spec.tests ?? []).map((test) => {
    const results = test.results ?? [];
    return {
      id: spec.id,
      title: spec.title,
      file,
      status: STATUS_BY_OUTCOME[test.status] ?? "failed",
      durationMs: results.reduce((sum, result) => sum + (result.duration ?? 0), 0),
      error: test.status === "expected" || test.status === "skipped" ? null : firstError(results),
    };
  }));
}

function countsOf(tests) {
  const count = (status) => tests.filter((test) => test.status === status).length;
  return { passed: count("passed"), failed: count("failed"), flaky: count("flaky"), skipped: count("skipped"), total: tests.length };
}

// IMPORTANT: a run where nothing executed (no report, or every test skipped) is "sin-datos",
// never "ok": a green panel over a run that tested nothing is the failure this guards against.
function statusOf(counts) {
  if (counts.total - counts.skipped === 0) return "sin-datos";
  return counts.failed > 0 ? "fallo" : "ok";
}

function previousHistory(previous) {
  return Array.isArray(previous?.history) ? previous.history : [];
}

export function buildSummary({ report, run, previous }) {
  const tests = testsOf(report);
  const counts = countsOf(tests);
  const status = statusOf(counts);
  const durationMs = Math.round(report?.stats?.duration ?? 0);
  const entry = { number: run.number, date: run.date, status, passed: counts.passed, total: counts.total, flaky: counts.flaky, durationMs, url: run.url };
  // A re-run of the same workflow run keeps one row: the newest result replaces the old one.
  const history = [entry, ...previousHistory(previous).filter((old) => old.number !== run.number)].slice(0, HISTORY_LIMIT);

  return { version: 1, status, run, counts, durationMs, tests, history };
}
