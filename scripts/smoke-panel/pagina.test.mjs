import { describe, expect, it } from "vitest";
import { escapeHtml, renderPage } from "./pagina.mjs";

const run = { number: 12, url: "https://github.com/x/y/actions/runs/1", commit: "abcdef1234567", branch: "main", date: "2026-11-28T20:06:28.178Z" };
const test = (overrides) => ({ id: "t1", title: "paginates the full catalog", file: "catalog.spec.ts", status: "passed", durationMs: 1900, error: null, ...overrides });
const summary = (overrides) => ({
  version: 1, status: "ok", run, counts: { passed: 1, failed: 0, flaky: 0, skipped: 0, total: 1 }, durationMs: 9266, tests: [test()],
  history: [{ number: 12, date: run.date, status: "ok", passed: 1, total: 1, flaky: 0, durationMs: 9266, url: run.url }],
  ...overrides,
});

describe("renderPage", () => {
  it("is a Spanish, phone-ready page with the store's brand", () => {
    const html = renderPage(summary());

    expect(html).toContain('<html lang="es-MX">');
    expect(html).toContain('name="viewport"');
    expect(html).toContain("<title>Calidad · BZRS</title>");
    expect(html).toContain('<a class="brand" href="https://closets-monterrey-nl.vercel.app/">BZRS</a>');
    expect(html).not.toContain("BZRS Monterrey");
    expect(html).toContain("Smoke de producción");
  });

  it.each([["ok", "Todo en verde"], ["fallo", "Hay pruebas fallando"], ["sin-datos", "Sin datos"]])(
    "says %s plainly in the status band",
    (status, label) => {
      expect(renderPage(summary({ status }))).toContain(label);
    },
  );

  it("links every test to its trace in the Playwright report", () => {
    expect(renderPage(summary())).toContain('href="reporte/#?testId=t1"');
  });

  it("shows a failing test's error as text, never as HTML", () => {
    const html = renderPage(summary({ status: "fallo", tests: [test({ status: "failed", error: '<script>alert("x")</script>' })] }));

    expect(html).not.toContain('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });

  it("lists one history row per run, linked to its GitHub Actions run", () => {
    const history = [11, 10].map((number) => ({ number, date: run.date, status: "fallo", passed: 8, total: 9, flaky: 1, durationMs: 1000, url: `u${number}` }));
    const html = renderPage(summary({ history: [...summary().history, ...history] }));

    for (const number of [12, 11, 10]) expect(html).toContain(`data-run="${number}"`);
    expect(html).toContain('href="u11"');
  });

  it("shows run details and the commit's short hash in Monterrey time", () => {
    const html = renderPage(summary());

    expect(html).toContain("#12");
    expect(html).toContain("abcdef1");
    expect(html).not.toContain("abcdef1234567");
    expect(html).toContain("28 nov 2026, 14:06");
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  });
});
