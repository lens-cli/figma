import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "..");
const buildScriptPath = path.join(repoRoot, "src", "figma-plugin", "build.cjs");
const { RPC_CODE, RPC_VERSION } = require("../src/figma/rpc-contract.cjs");

describe("figma rpc contract", () => {
  it("exports the shared rpc version and code", () => {
    expect(RPC_VERSION).toBeTypeOf("number");
    expect(RPC_CODE).toBeTypeOf("string");
    expect(RPC_CODE).toContain("window.__figmaRpcVersion");
    expect(RPC_CODE).toContain("switch (command) {");
  });

  it("makes the plugin build consume the shared contract directly", () => {
    const source = fs.readFileSync(buildScriptPath, "utf8");
    expect(source).toContain('require("../figma/rpc-contract.cjs")');
    expect(source).not.toContain('indexOf("const RPC_CODE = `\\n")');
    expect(source).not.toContain('path.join(__dirname, "..", "extractors", "figma.cjs")');
  });
});
