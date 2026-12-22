/** Runs the history script against a local remote that, like GitHub, holds main and the data branch. */
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const SCRIPT = join(__dirname, "../.github/scripts/save-history.sh");
const env = {
  PATH: process.env.PATH, HOME: tmpdir(), GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t",
};

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "rsi-history-"));
  const remote = join(dir, "remote.git");
  const work = join(dir, "work");
  const results = join(dir, "results");
  mkdirSync(results);
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, env, encoding: "utf-8" }).trim();
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  git(dir, "init", "-q", "-b", "main", work);
  git(work, "remote", "add", "origin", remote);
  git(work, "commit", "-q", "--allow-empty", "-m", "code");
  git(work, "push", "-q", "origin", "main");
  git(work, "checkout", "-q", "--orphan", "audit-history");
  mkdirSync(join(work, "logs/history/2026-01-01"), { recursive: true });
  writeFileSync(join(work, "logs/history/2026-01-01/old.json"), "{}");
  git(work, "add", "logs");
  git(work, "commit", "-q", "-m", "old");
  git(work, "push", "-q", "origin", "audit-history");
  git(work, "checkout", "-q", "main");
  const save = () => execFileSync(SCRIPT, [results], { cwd: work, env, encoding: "utf-8", stdio: "pipe" });
  const files = () => git(remote, "ls-tree", "-r", "--name-only", "audit-history").split("\n");
  return { remote, results, git, save, files };
}

test("adds results to the data branch and leaves main alone", () => {
  const { remote, results, git, save, files } = setup();
  const main = git(remote, "rev-parse", "main");
  writeFileSync(join(results, "a.json"), "{}");
  expect(save()).toContain("Saved 1 results");
  expect(files()).toEqual(["logs/history/2026-01-01/old.json", expect.stringMatching(/^logs\/history\/[\d-]{10}\/a\.json$/)]);
  expect(git(remote, "rev-parse", "main")).toBe(main);
  expect(save()).toContain("already up to date");
});

test("does nothing without results", () => {
  const { save, files } = setup();
  expect(save()).toContain("No audit results");
  expect(files()).toHaveLength(1);
});

test("tries again when another run pushed first", () => {
  const { remote, results, save, files } = setup();
  writeFileSync(join(results, "a.json"), "{}");
  // The first push finds the branch moved by a commit of another run.
  const hook = join(remote, "hooks/pre-receive");
  writeFileSync(hook, `#!/bin/sh
[ -e raced ] && exit 0
touch raced
unset GIT_QUARANTINE_PATH GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
new=$(git commit-tree -p audit-history -m other 'audit-history^{tree}')
git update-ref refs/heads/audit-history "$new"
`);
  chmodSync(hook, 0o755);
  expect(save()).toContain("Saved 1 results");
  expect(files()).toHaveLength(2);
  expect(execFileSync("git", ["log", "--format=%s", "audit-history"], { cwd: remote, encoding: "utf-8" }))
    .toMatch(/^RSI: audit history .*\nother\nold\n$/);
});
