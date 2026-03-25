import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createPathTransform } from "../src/figma/path/transform.cjs";

describe("figma path transform", () => {
  const pathTools = createPathTransform();

  it("parses and stringifies svg path commands", () => {
    const parsed = pathTools.parseSVGPath("M 10 20 L 30 40 Z");
    expect(parsed).toEqual([
      { cmd: "M", args: [10, 20] },
      { cmd: "L", args: [30, 40] },
      { cmd: "Z", args: [] },
    ]);
    expect(pathTools.stringifySVGPath(parsed)).toBe("M 10 20 L 30 40 Z");
  });

  it("applies affine transforms to absolute path commands", () => {
    const transformed = pathTools.transformPath(
      [{ cmd: "M", args: [10, 20] }, { cmd: "L", args: [30, 40] }],
      { tx: 5, ty: -5, sx: 2, sy: 3 }
    );

    expect(transformed).toEqual([
      { cmd: "M", args: [25, 55] },
      { cmd: "L", args: [65, 115] },
    ]);
  });
});
