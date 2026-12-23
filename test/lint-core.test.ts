import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createLintCore } from "../src/figma/lint/core.cjs";

const rgbToHex = (r: number, g: number, b: number) => {
  const toHex = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

describe("figma lint core", () => {
  it("reports hardcoded colors and low contrast issues from the fetched tree", async () => {
    const cdpCommand = vi.fn().mockResolvedValue({
      id: "1:1",
      name: "Frame 1",
      type: "FRAME",
      fills: [{ type: "SOLID", visible: true, color: { r: 1, g: 1, b: 1 } }],
      children: [
        {
          id: "1:2",
          name: "Text 1",
          type: "TEXT",
          characters: "Low contrast",
          fontSize: 14,
          fills: [{ type: "SOLID", visible: true, color: { r: 0.92, g: 0.92, b: 0.92 } }],
        },
      ],
    });

    const lintCore = createLintCore({ cdpCommand, rgbToHex });
    const result = await lintCore.figmaLintRun("1:1", "recommended");

    expect(cdpCommand).toHaveBeenCalledWith("lint-tree", { rootId: "1:1" }, 120000);
    expect(result.total).toBeGreaterThan(0);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: "no-hardcoded-colors", nodeId: "1:1" }),
        expect.objectContaining({ ruleId: "color-contrast", nodeId: "1:2", severity: "error" }),
      ])
    );
  });
});
