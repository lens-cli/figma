import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createDaemonStateHelpers } from "../src/figma/daemon/state.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createTransportState } from "../src/figma/transport-state.cjs";

const tempRoots: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("figma daemon state helpers", () => {
  it("reports a running daemon and returns info from the pid file", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "figma-daemon-state-"));
    tempRoots.push(root);
    const state = createTransportState({
      figmaDaemonPid: path.join(root, "figma.pid"),
      figmaDaemonSock: path.join(root, "figma.sock"),
      figmaDaemonLog: path.join(root, "figma.log"),
    });

    fs.writeFileSync(state.figmaDaemonPid, "4242");
    const processRef = { kill: vi.fn() };
    const helpers = createDaemonStateHelpers(state, { processRef });

    expect(helpers.isDaemonRunning()).toBe(true);
    expect(helpers.getDaemonInfo()).toEqual({
      pid: 4242,
      socket: state.figmaDaemonSock,
      log: state.figmaDaemonLog,
    });
    expect(processRef.kill).toHaveBeenCalledWith(4242, 0);
  });

  it("stops the daemon and cleans pid/socket artifacts", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "figma-daemon-stop-"));
    tempRoots.push(root);
    const cleanupEndpoint = vi.fn();
    const state = createTransportState({
      figmaDaemonPid: path.join(root, "figma.pid"),
      figmaDaemonSock: path.join(root, "figma.sock"),
    });
    state.cleanupEndpoint = cleanupEndpoint;

    fs.writeFileSync(state.figmaDaemonPid, "4343");
    const processRef = { kill: vi.fn() };
    const helpers = createDaemonStateHelpers(state, { processRef });

    expect(helpers.stopDaemon()).toBe(true);
    expect(processRef.kill).toHaveBeenCalledWith(4343, "SIGTERM");
    expect(cleanupEndpoint).toHaveBeenCalledWith(state.figmaDaemonSock);
    expect(fs.existsSync(state.figmaDaemonPid)).toBe(false);
  });
});
