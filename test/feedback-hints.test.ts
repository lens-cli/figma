import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { successHint, errorHint } from "../src/figma/feedback.cjs";

describe("lens-figma feedback hints", () => {
  it("points an empty components list toward all-components and pages", () => {
    expect(successHint("components", [], [] as never)).toContain("lens-figma all-components");
  });

  it("points inspect toward a visual check", () => {
    expect(successHint("inspect", ["12:34"], { id: "12:34" } as never)).toContain("lens-figma screenshot 12:34");
  });

  it("points a failed connection at status and recovery", () => {
    expect(errorHint("tree", ["2"], "Failed to connect to Figma CDP")).toContain("lens-figma status");
  });

  it("points a missing node at tree/find", () => {
    expect(errorHint("inspect", ["1:2"], "Node not found: 1:2")).toContain("lens-figma tree 3");
  });
});
