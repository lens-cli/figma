import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { parseGlobalFlags } from "../src/cli.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createBrowserTransport } from "../src/figma/transports/browser.cjs";

describe("lens-figma command line", () => {
  it("pulls the global flags out and leaves the command alone", () => {
    const parsed = parseGlobalFlags(["tree", "3", "--tab-id", "42", "--profile", "work"]);

    expect(parsed.args).toEqual(["tree", "3"]);
    expect(parsed.profile).toBe("work");
    expect(parsed.globalOpts).toEqual({ tabId: 42 });
  });

  it("keeps window ids numeric", () => {
    const parsed = parseGlobalFlags(["screenshot", "--window-id", "7", "--json"]);

    expect(parsed.args).toEqual(["screenshot", "--json"]);
    expect(parsed.globalOpts).toEqual({ windowId: 7 });
  });

  it("rejects a flag without a value", () => {
    expect(() => parseGlobalFlags(["tree", "--profile"])).toThrow("--profile needs a value");
  });

  it("rejects a non-numeric id", () => {
    expect(() => parseGlobalFlags(["tree", "--tab-id", "abc"])).toThrow("--tab-id must be a number");
  });
});

describe("browser transport wiring", () => {
  it("sends through the lens client with the socket, timeout and global options", async () => {
    const sendTool = vi.fn().mockResolvedValue({ result: { text: "ok" } });
    const transport = createBrowserTransport(
      { socketPath: "/tmp/lens.sock", globalOpts: { tabId: 5, windowId: 9 } },
      { sendTool },
    );

    const response = await transport.sendLensCommand("page.inspect", { depth: 2 }, 15000);

    expect(sendTool).toHaveBeenCalledWith("page.inspect", { depth: 2 }, {
      socketPath: "/tmp/lens.sock",
      timeout: 15000,
      tabId: 5,
      windowId: 9,
    });
    expect(transport.extractContent(response)).toBe("ok");
  });

  it("defaults to a ten second timeout", async () => {
    const sendTool = vi.fn().mockResolvedValue({ result: {} });
    const transport = createBrowserTransport({ socketPath: "/tmp/lens.sock", globalOpts: {} }, { sendTool });

    await transport.sendLensCommand("page.state");

    expect(sendTool.mock.calls[0][2]).toMatchObject({ timeout: 10000, socketPath: "/tmp/lens.sock" });
  });
});
