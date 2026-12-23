import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createTransportState } from "../src/figma/transport-state.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createAutoDetectTransport } from "../src/figma/transports/auto-detect.cjs";

describe("figma auto-detect transport", () => {
  it("prefers cdp over plugin", async () => {
    const state = createTransportState();
    state.pluginConnected = true;

    const transport = createAutoDetectTransport(state, {
      isCDPAvailable: vi.fn(async () => true),
      isPluginServerRunning: vi.fn(() => true),
    });

    await expect(transport.getTransport()).resolves.toBe("cdp");
  });

  it("uses plugin when cdp is unavailable", async () => {
    const state = createTransportState();

    const transport = createAutoDetectTransport(state, {
      isCDPAvailable: vi.fn(async () => false),
      isPluginServerRunning: vi.fn(() => true),
    });

    await expect(transport.getTransport()).resolves.toBe("plugin");
  });

  it("requires CDP or the companion plugin", async () => {
    const state = createTransportState();

    const transport = createAutoDetectTransport(state, {
      isCDPAvailable: vi.fn(async () => false),
      isPluginServerRunning: vi.fn(() => false),
    });

    await expect(transport.getTransport()).rejects.toThrow("No Figma transport is available");
  });
});
