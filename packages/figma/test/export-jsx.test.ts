import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createJsxExport } from "../src/figma/export/jsx.cjs";

const rgbToHex = (r: number, g: number, b: number) => {
  const toHex = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

describe("figma jsx export", () => {
  it("serializes figma trees into jsx markup", () => {
    const jsxExport = createJsxExport({ cdpCommand: vi.fn(), rgbToHex });

    const jsx = jsxExport.figmaNodeToJsx({
      type: "FRAME",
      name: "Card",
      layoutMode: "VERTICAL",
      width: 240,
      fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }],
      children: [{ type: "TEXT", characters: "Hello", fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }] }],
    });

    expect(jsx).toContain('<VStack name="Card"');
    expect(jsx).toContain('bg="#ffffff"');
    expect(jsx).toContain("<Text");
    expect(jsx).toContain(">Hello</Text>");
  });

  it("exports jsx from the lint-tree rpc payload", async () => {
    const cdpCommand = vi.fn().mockResolvedValue({
      type: "TEXT",
      name: "Title",
      characters: "Hello",
      fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }],
    });
    const jsxExport = createJsxExport({ cdpCommand, rgbToHex });

    const jsx = await jsxExport.figmaExportJsx("1:2");

    expect(cdpCommand).toHaveBeenCalledWith("lint-tree", { rootId: "1:2" }, 120000);
    expect(jsx).toBe('<Text name="Title" color="#000000">Hello</Text>');
  });
});
