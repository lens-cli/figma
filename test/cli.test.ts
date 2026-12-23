import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { parseGlobalFlags } from "../src/cli.cjs";
describe("lens-figma command line", () => {
  it("preserves command arguments without Lens-specific transport flags", () => {
    const parsed = parseGlobalFlags(["tree", "--json"]);

    expect(parsed.args).toEqual(["tree", "--json"]);
  });
});
