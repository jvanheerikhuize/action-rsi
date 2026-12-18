/** Runs the committed bundle the way a workflow does, against a local stand-in for the LLM provider. */
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const ACTION = join(__dirname, "../actions/llm-analyze/dist/index.js");

async function analyze(answer: (body: string) => boolean) {
  const reply = JSON.stringify({ findings: [], summary: "Looks fine." });
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk)).on("end", () => {
      const ok = answer(body);
      res.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
      res.end(ok ? JSON.stringify({ message: { role: "assistant", content: reply }, response: reply, done: true }) : "{}");
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const dir = mkdtempSync(join(tmpdir(), "rsi-"));
  writeFileSync(join(dir, "bundle.json"), JSON.stringify({
    repo: "o/r", timestamp: "", isBootstrap: false, fileStructure: "", keyFiles: [], webResearch: [], repoSummary: {},
    staticAnalysis: { total: 0, bySeverity: { high: 0, medium: 0, low: 0 }, bySource: {}, topFindings: [] },
  }));
  const run = await new Promise<{ code: number; out: string }>((done) => {
    execFile(process.execPath, [ACTION], {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        "INPUT_CONTEXT-BUNDLE": "bundle.json", INPUT_PROVIDER: "ollama", INPUT_MODEL: "m",
        "INPUT_BASE-URL": `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      },
    }, (err, stdout) => done({ code: err ? Number(err.code) : 0, out: stdout }));
  });
  server.close();
  return { ...run, result: () => JSON.parse(readFileSync(join(dir, "audit-result.json"), "utf-8")) };
}

test("an audit in which every pass fails is a failed run", async () => {
  const run = await analyze(() => false);
  expect(run.out).toContain("::error::No audit pass succeeded");
  expect(run.code).toBe(1);
}, 60_000);

test("a partly failed audit names the missing passes", async () => {
  let first: string | undefined;
  const run = await analyze((body) => body !== (first ??= body)); // one pass fails, on every retry
  expect(run.code).toBe(0);
  expect(run.result().passes).toHaveLength(3);
  expect(run.result().summary).toMatch(/Incomplete: failed passes: \w+\./);
}, 60_000);
