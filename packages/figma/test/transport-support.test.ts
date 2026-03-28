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
    expect(supportsTransport("tree", "browser")).toBe(true);
    expect(() => assertTransportSupports("tree", "plugin")).not.toThrow();
  });

  it("keeps keyboard commands on the browser transport", () => {
    for (const sub of ["copy.props", "paste.props", "key"]) {
      expect(supportsTransport(sub, "browser")).toBe(true);
      expect(supportsTransport(sub, "cdp")).toBe(false);
      expect(supportsTransport(sub, "plugin")).toBe(false);
    }
  });

  it("keeps eval off the browser transport", () => {
    expect(supportsTransport("eval", "cdp")).toBe(true);
    expect(supportsTransport("eval", "plugin")).toBe(true);
    expect(supportsTransport("eval", "browser")).toBe(false);
  });

  it("names the allowed and the current transport when refusing", () => {
    expect(() => assertTransportSupports("copy.props", "cdp")).toThrow(
      "copy.props runs on the browser transport only. Current transport: CDP.",
    );
    expect(() => assertTransportSupports("eval", "browser")).toThrow(
      "eval runs on CDP or the plugin transport only. Current transport: the browser transport.",
    );
  });
});
