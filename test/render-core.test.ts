import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { parseDesignJSX } from "../src/figma/render/jsx-parse.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createRenderCore } from "../src/figma/render/core.cjs";

describe("figma render core", () => {
  it("parses simple design jsx trees", () => {
    const tree = parseDesignJSX('<Frame name="Card"><Text color="#fff">Hello</Text></Frame>');
    expect(tree).toEqual({
      type: "Frame",
      props: { name: "Card" },
      children: [{ type: "Text", props: { color: "#fff" }, children: ["Hello"] }],
    });
  });

  it("renders parsed jsx through the create-from-tree rpc", async () => {
    const cdpCommand = vi.fn().mockResolvedValue({ id: "1:1" });
    const renderCore = createRenderCore({ cdpCommand, parseDesignJSX });

    const result = await renderCore.figmaRender('<Frame name="Card" />', { parentId: "2:1", x: 10, y: 20 });

    expect(result).toEqual({ id: "1:1" });
    expect(cdpCommand).toHaveBeenCalledWith("create-from-tree", {
      tree: { type: "Frame", props: { name: "Card" }, children: [] },
      parentId: "2:1",
      x: 10,
      y: 20,
    });
  });
});
