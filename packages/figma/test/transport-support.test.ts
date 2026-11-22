import { describe, expect, it } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import {
  assertTransportSupports,
  requiredTransports,
  supportsTransport,
} from "../src/figma/transport-support.cjs";

describe("transport support", () => {
  it("leaves ordinary commands available everywhere", () => {
    expect(requiredTransports("tree")).toBeNull();
    expect(supportsTransport("tree", "cdp")).toBe(true);
    expect(supportsTransport("tree", "plugin")).toBe(true);
    expect(() => assertTransportSupports("tree", "plugin")).not.toThrow();
  });

  it("allows eval on CDP and plugin transports", () => {
    expect(supportsTransport("eval", "cdp")).toBe(true);
    expect(supportsTransport("eval", "plugin")).toBe(true);
  });

  it("rejects removed browser transport selection", () => {
    expect(() => assertTransportSupports("eval", "browser")).toThrow(
      "eval runs on CDP or the plugin transport only. Current transport: browser. Use --cdp or --plugin to pick a transport.",
    );
  });
});
