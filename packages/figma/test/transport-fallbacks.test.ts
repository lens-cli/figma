import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { createFigmaOperations } from "../src/figma/operations.cjs";

function makeOperations(transport: string) {
  const cdpCommand = vi.fn().mockResolvedValue({ ok: true });
  const ops = createFigmaOperations({
    fs: require("node:fs"),
    path: require("node:path"),
    os: require("node:os"),
    getTransport: async () => transport,
    cdpCommand,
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
  return { ops, cdpCommand };
}

describe("plugin transport never falls back to browser shortcuts", () => {
  it("moves and deletes through the plugin API", async () => {
    const { ops, cdpCommand } = makeOperations("plugin");

    await ops.figmaMove({ dx: 4, dy: 2 });
    await ops.figmaDelete({});
    await ops.figmaClone({});

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["move", "delete", "clone"]);
  });

  it("groups and flattens with ids through the plugin API", async () => {
    const { ops, cdpCommand } = makeOperations("plugin");

    await ops.figmaGroup({ ids: ["1:2", "1:3"] });
    await ops.figmaFlatten({ ids: ["1:4"] });
    await ops.figmaUngroup({ id: "1:5" });

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["group", "flatten", "ungroup"]);
  });

  it("asks for ids instead of pressing keys when the API cannot use the selection", async () => {
    const { ops } = makeOperations("plugin");

    await expect(ops.figmaGroup({})).rejects.toThrow("group requires node ids");
    await expect(ops.figmaUngroup({})).rejects.toThrow("ungroup requires a node id");
    await expect(ops.figmaFlatten({})).rejects.toThrow("flatten requires node ids");
    await expect(ops.figmaComponentCreate({})).rejects.toThrow("component.create requires a node id");
    await expect(ops.figmaComponentDetach({})).rejects.toThrow("component.detach requires a node id");
    await expect(ops.figmaAutoLayout({})).rejects.toThrow("autolayout requires a node id");
  });

  it("requires node ids for zoom and export", async () => {
    const { ops } = makeOperations("plugin");

    await expect(ops.figmaZoomTo({ level: "fit" })).rejects.toThrow("zoom requires a node id");
    await expect(ops.figmaExport({})).rejects.toThrow("export requires a node id");
  });

  it("still uses the API when an id is available", async () => {
    const { ops, cdpCommand } = makeOperations("plugin");

    await ops.figmaZoomTo({ id: "1:2" });
    await ops.figmaExport({ id: "1:3", format: "PNG" });

    expect(cdpCommand.mock.calls.map((call) => call[0])).toEqual(["zoom-to", "export-node"]);
  });
});
