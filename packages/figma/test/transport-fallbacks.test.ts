import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createFigmaOperations } from "../src/figma/operations.cjs";

function makeOperations(transport: string) {
  const cdpCommand = vi.fn().mockResolvedValue({ ok: true });
  const sendLensCommand = vi.fn().mockResolvedValue({ result: {} });
  const ops = createFigmaOperations({
    fs: require("node:fs"),
    path: require("node:path"),
    os: require("node:os"),
    getTransport: async () => transport,
    cdpCommand,
    sendLensCommand,
    extractContent: (response: unknown) => response,
    sleep: async () => undefined,
    renderCore: {},
    jsxExport: {},
    storiesExport: {},
    diffCore: {},
    patchHelpers: {},
    lintCore: {},
    pathTransform: {},
    daemonStateHelpers: {},
    daemonIPC: {},
    daemonProcessController: {},
    daemonWorker: {},
  });
  return { ops, cdpCommand, sendLensCommand };
}

describe("plugin transport never falls back to browser shortcuts", () => {
  it("moves and deletes through the plugin API when no id is given", async () => {
    const { ops, cdpCommand, sendLensCommand } = makeOperations("plugin");

    await ops.figmaMove({ dx: 4, dy: 2 });
    await ops.figmaDelete({});
    await ops.figmaClone({});

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["move", "delete", "clone"]);
    expect(sendLensCommand).not.toHaveBeenCalled();
  });

  it("groups and flattens with ids through the plugin API", async () => {
    const { ops, cdpCommand, sendLensCommand } = makeOperations("plugin");

    await ops.figmaGroup({ ids: ["1:2", "1:3"] });
    await ops.figmaFlatten({ ids: ["1:4"] });
    await ops.figmaUngroup({ id: "1:5" });

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["group", "flatten", "ungroup"]);
    expect(sendLensCommand).not.toHaveBeenCalled();
  });

  it("asks for ids instead of pressing keys when the API cannot use the selection", async () => {
    const { ops, sendLensCommand } = makeOperations("plugin");

    await expect(ops.figmaGroup({})).rejects.toThrow("group needs node ids on CDP or the plugin");
    await expect(ops.figmaUngroup({})).rejects.toThrow("ungroup needs a node id on CDP or the plugin");
    await expect(ops.figmaFlatten({})).rejects.toThrow("flatten needs node ids on CDP or the plugin");
    await expect(ops.figmaComponentCreate({})).rejects.toThrow("component.create needs a node id");
    await expect(ops.figmaComponentDetach({})).rejects.toThrow("component.detach needs a node id");
    await expect(ops.figmaAutoLayout({})).rejects.toThrow("autolayout needs a node id");
    await expect(sendLensCommand).not.toHaveBeenCalled();
  });

  it("refuses level-based zoom and id-less export instead of opening a dialog in Chrome", async () => {
    const { ops, sendLensCommand } = makeOperations("plugin");

    await expect(ops.figmaZoomTo({ level: "fit" })).rejects.toThrow("zoom <level> is browser-only");
    await expect(ops.figmaExport({})).rejects.toThrow("export needs a node id");
    expect(sendLensCommand).not.toHaveBeenCalled();
  });

  it("still uses the API when an id is available", async () => {
    const { ops, cdpCommand, sendLensCommand } = makeOperations("plugin");

    await ops.figmaZoomTo({ id: "1:2" });
    await ops.figmaExport({ id: "1:3", format: "PNG" });

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["zoom-to", "export-node"]);
    expect(sendLensCommand).not.toHaveBeenCalled();
  });
});

describe("browser transport keeps its recipes", () => {
  it("uses the recipe when the plugin API is unavailable", async () => {
    const { ops, cdpCommand, sendLensCommand } = makeOperations("browser");

    await ops.figmaMove({ dx: 1, dy: 0 });
    await ops.figmaGroup({});
    await ops.figmaZoomTo({ level: "fit" });
    await ops.figmaExport({});

    expect(cdpCommand).not.toHaveBeenCalled();
    expect(sendLensCommand).toHaveBeenCalled();
  });
});
