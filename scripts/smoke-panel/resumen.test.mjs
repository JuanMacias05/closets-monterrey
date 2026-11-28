import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSummary } from "./resumen.mjs";

// A real report of the production smoke (9 tests, all green), minus its local config.
const realReport = JSON.parse(readFileSync(new URL("./fixtures/playwright.json", import.meta.url), "utf8"));
const run = { number: 12, url: "https://github.com/x/y/actions/runs/1", commit: "abcdef1234567", branch: "main", date: "2026-11-28T20:06:28.178Z" };

function reportWith(...tests) {
  return {
    suites: [{ title: "catalog.spec.ts", file: "catalog.spec.ts", specs: tests.map(([title, status, results], index) => ({
      title, id: `id-${index}`, file: "catalog.spec.ts", tests: [{ status, results }],
    })) }],
    errors: [],
    stats: { startTime: run.date, duration: 4200, expected: 0, unexpected: 0, flaky: 0, skipped: 0 },
  };
}
const passed = (duration = 100) => ({ status: "passed", duration, errors: [] });
const failed = (message, duration = 100) => ({ status: "failed", duration, errors: [{ message }] });

describe("buildSummary", () => {
  it("summarizes the real smoke report", () => {
    const summary = buildSummary({ report: realReport, run, previous: undefined });

    expect(summary.version).toBe(1);
    expect(summary.status).toBe("ok");
    expect(summary.counts).toEqual({ passed: 9, failed: 0, flaky: 0, skipped: 0, total: 9 });
    expect(summary.durationMs).toBe(Math.round(realReport.stats.duration));
    expect(summary.tests).toHaveLength(9);
    expect(summary.tests[0]).toMatchObject({ title: "sorts the catalog by price-asc", file: "catalog.spec.ts", status: "passed", error: null });
    expect(summary.tests[0].id).toBe("30aa42b97d8966d0c2dc-55f76cc958c176e25c3c");
    expect(summary.history).toEqual([
      { number: 12, date: run.date, status: "ok", passed: 9, total: 9, flaky: 0, durationMs: summary.durationMs, url: run.url },
    ]);
  });

  it("marks the run as failing and keeps the last attempt's error, without ANSI codes", () => {
    const report = reportWith(
      ["paginates", "unexpected", [failed("first try"), failed("\u001b[31mExpected: visible\u001b[39m\nReceived: hidden")]],
      ["sorts", "expected", [passed()]],
    );

    const summary = buildSummary({ report, run, previous: undefined });

    expect(summary.status).toBe("fallo");
    expect(summary.counts).toMatchObject({ passed: 1, failed: 1, total: 2 });
    expect(summary.tests[0]).toMatchObject({ status: "failed", error: "Expected: visible\nReceived: hidden", durationMs: 200 });
  });

  it("counts a test that passed on retry as flaky, not as passed or failed", () => {
    const summary = buildSummary({ report: reportWith(["search", "flaky", [failed("boom"), passed()]]), run, previous: undefined });

    expect(summary.status).toBe("ok");
    expect(summary.counts).toMatchObject({ passed: 0, failed: 0, flaky: 1, total: 1 });
    expect(summary.tests[0].status).toBe("flaky");
  });

  it("trims a long error to 400 characters", () => {
    const summary = buildSummary({ report: reportWith(["x", "unexpected", [failed("a".repeat(1000))]]), run, previous: undefined });

    expect(summary.tests[0].error).toHaveLength(400);
    expect(summary.tests[0].error.endsWith("…")).toBe(true);
  });

  it("never reports green without results, and keeps the history", () => {
    const previous = { version: 1, history: [{ number: 11, date: "2026-11-27T00:00:00Z", status: "ok", passed: 9, total: 9, flaky: 0, durationMs: 9000, url: "u" }] };

    for (const report of [undefined, reportWith(["x", "skipped", []])]) {
      const summary = buildSummary({ report, run, previous });
      expect(summary.status).toBe("sin-datos");
      expect(summary.history.map((entry) => entry.number)).toEqual([12, 11]);
    }
  });

  it("keeps the newest 30 runs and does not duplicate a re-run", () => {
    const history = Array.from({ length: 35 }, (_, index) => ({ number: 40 - index, date: "d", status: "ok", passed: 9, total: 9, flaky: 0, durationMs: 1, url: "u" }));
    const summary = buildSummary({ report: realReport, run: { ...run, number: 40 }, previous: { version: 1, history } });

    expect(summary.history).toHaveLength(30);
    expect(summary.history.filter((entry) => entry.number === 40)).toHaveLength(1);
    expect(summary.history[0].durationMs).toBe(summary.durationMs);
    expect(summary.history.at(-1).number).toBe(11);
  });

  it("ignores a previous file in another format", () => {
    for (const previous of [{}, { history: "nope" }, null]) {
      expect(buildSummary({ report: realReport, run, previous }).history).toHaveLength(1);
    }
  });
});
