import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createTransportState } from "../src/figma/transport-state.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createBrowserTransport } from "../src/figma/transports/browser.cjs";

describe("figma browser transport", () => {
  it("extracts structured text payloads in priority order", () => {
    const state = createTransportState();
    const browser = createBrowserTransport(state);

    expect(browser.extractContent({ result: { content: [{ text: "from-content" }] } })).toBe("from-content");
    expect(browser.extractContent({ result: { text: "from-text" } })).toBe("from-text");
    expect(browser.extractContent({ result: { accessibilityTree: "from-tree" } })).toBe("from-tree");
    expect(browser.extractContent({ result: { layoutContent: "from-layout" } })).toBe("from-layout");
    expect(browser.extractContent({ result: "raw-string" })).toBe("raw-string");
  });
});
