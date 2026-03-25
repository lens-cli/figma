import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createDiffCore } from "../src/figma/diff/core.cjs";

const diffCore = createDiffCore({
  rgbToHex: (r: number, g: number, b: number) => {
    const toHex = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  },
});

describe("figma diff core", () => {
  it("flattens a node tree into path keyed entries", () => {
    const tree = {
      id: "1:1",
      name: "Root",
      type: "FRAME",
      children: [{ id: "1:2", name: "Child", type: "TEXT", characters: "Hello" }],
    };

    const map = diffCore.flattenTree(tree);
    expect([...map.keys()]).toEqual(["/Root", "/Root/Child"]);
  });

  it("creates a unified diff for modified nodes", () => {
    const fromMap = new Map([["/Root", { id: "1:1", serialized: "type: FRAME\nname: Root" }]]);
    const toMap = new Map([["/Root", { id: "1:1", serialized: "type: FRAME\nname: Root 2" }]]);

    const diff = diffCore.createTreeDiff(fromMap, toMap, "before", "after");
    expect(diff).toContain("--- /Root #1:1");
    expect(diff).toContain("+++ /Root #1:1");
    expect(diff).toContain("-name: Root");
    expect(diff).toContain("+name: Root 2");
  });
});
