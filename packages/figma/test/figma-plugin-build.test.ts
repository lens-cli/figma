import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "..");
const pluginDir = path.join(repoRoot, "src", "figma-plugin");
const buildScriptPath = path.join(pluginDir, "build.cjs");
const committedOutputPath = path.join(pluginDir, "code.js");
const contractPath = path.join(repoRoot, "src", "figma", "rpc-contract.cjs");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "figma-plugin-build-"));
const generatedPath = path.join(tempDir, "code.js");

let buildStatus: number | null = null;
let buildStderr = "";

beforeAll(() => {
  const build = spawnSync(process.execPath, [buildScriptPath, generatedPath], { encoding: "utf8" });
  buildStatus = build.status;
  buildStderr = build.stderr;
});

afterAll(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("figma plugin build", () => {
  it("generates a code.js that parses", () => {
    expect(buildStderr).toBe("");
    expect(buildStatus).toBe(0);

    const syntax = spawnSync(process.execPath, ["--check", generatedPath], { encoding: "utf8" });
    expect(syntax.stderr).toBe("");
    expect(syntax.status).toBe(0);
  });

  it("keeps the committed code.js in sync with the build", () => {
    expect(fs.readFileSync(committedOutputPath, "utf8")).toBe(
      fs.readFileSync(generatedPath, "utf8"),
    );
  });

  it("generates every command the shared contract defines", () => {
    const caseNames = (source: string) =>
      new Set([...source.matchAll(/case "([^"]+)":/g)].map((match) => match[1]));

    const contractCases = caseNames(fs.readFileSync(contractPath, "utf8"));
    const generatedCases = caseNames(fs.readFileSync(generatedPath, "utf8"));
    const missing = [...contractCases].filter((name) => !generatedCases.has(name));

    expect(missing).toEqual([]);
  });
});
