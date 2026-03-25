import { afterEach, describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createDaemonProcessController } from "../src/figma/daemon/process.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createTransportState } from "../src/figma/transport-state.cjs";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("figma daemon process controller", () => {
  it("spawns the detached worker with the active socket path", async () => {
    const state = createTransportState({ socketPath: "/tmp/lens.sock" });
    const unref = vi.fn();
    const spawn = vi.fn(() => ({ unref }));
    const isDaemonRunning = vi.fn();
    isDaemonRunning.mockReturnValueOnce(false).mockReturnValueOnce(true);

    const controller = createDaemonProcessController(state, {
      spawn,
      isDaemonRunning,
      filename: "/repo/native/extractors/figma.cjs",
      processRef: { execPath: "/usr/local/bin/node", env: { FOO: "bar" } },
    });

    await expect(controller.startDaemonProcess()).resolves.toBe(true);
    expect(spawn).toHaveBeenCalledWith(
      "/usr/local/bin/node",
      ["/repo/native/extractors/figma.cjs", "daemon", "--worker"],
      expect.objectContaining({
        detached: true,
        stdio: "ignore",
        env: expect.objectContaining({ FOO: "bar", LENS_SOCKET: "/tmp/lens.sock" }),
      })
    );
    expect(unref).toHaveBeenCalled();
  });
});
