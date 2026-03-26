import { describe, expect, it, vi } from "vitest";

// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaCreateCommand, runFigmaCreateCommand } from "../src/figma/commands/create.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaVariablesCommand, runFigmaVariablesCommand } from "../src/figma/commands/variables.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaExportAnalysisCommand, runFigmaExportAnalysisCommand } from "../src/figma/commands/export-analysis.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaModifyCommand, runFigmaModifyCommand } from "../src/figma/commands/modify.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaReadCommand, runFigmaReadCommand } from "../src/figma/commands/read.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaRenderCommand, runFigmaRenderCommand } from "../src/figma/commands/render.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaConnectorCommand, runFigmaConnectorCommand } from "../src/figma/commands/connectors.cjs";
// @ts-expect-error CommonJS module without type definitions
import { FIGMA_LIFECYCLE_TERMINAL, canHandleFigmaLifecycleCommand, runFigmaLifecycleCommand } from "../src/figma/commands/lifecycle.cjs";
// @ts-expect-error CommonJS module without type definitions
import { canHandleFigmaDiffCommand, runFigmaDiffCommand } from "../src/figma/commands/diff.cjs";
// @ts-expect-error CommonJS module without type definitions
import { createLintCore } from "../src/figma/lint/core.cjs";

describe("figma command families", () => {
  it("detects isolated family handlers", () => {
    expect(canHandleFigmaReadCommand("tree")).toBe(true);
    expect(canHandleFigmaReadCommand("screenshot")).toBe(true);
    expect(canHandleFigmaCreateCommand("create.page")).toBe(true);
    expect(canHandleFigmaModifyCommand("set.fill")).toBe(true);
    expect(canHandleFigmaVariablesCommand("variable.find")).toBe(true);
    expect(canHandleFigmaExportAnalysisCommand("export")).toBe(true);
    expect(canHandleFigmaRenderCommand("render")).toBe(true);
    expect(canHandleFigmaConnectorCommand("connector.list")).toBe(true);
    expect(canHandleFigmaLifecycleCommand("daemon")).toBe(true);
    expect(canHandleFigmaDiffCommand("diff.preview")).toBe(true);
  });

  it("routes read, create, modify, and export-analysis families through their shared dependencies", async () => {
    const readResult = await runFigmaReadCommand({
      sub: "query",
      rest: ["name:Hero", "--limit=2"],
      cleanRest: ["name:Hero", "--limit=2"],
      runtime: { cdpCommand: vi.fn().mockResolvedValue([{ id: "1:1" }]) },
      readOps: {
        figmaStatus: vi.fn(),
        figmaTree: vi.fn(),
        figmaSelection: vi.fn(),
        figmaInspect: vi.fn(),
        figmaComponents: vi.fn(),
        figmaStyles: vi.fn(),
        figmaVariables: vi.fn(),
        figmaPages: vi.fn(),
        figmaFind: vi.fn(),
        figmaScreenshot: vi.fn(),
      },
    });
    expect(readResult).toEqual([{ id: "1:1" }]);

    const figmaScreenshot = vi.fn().mockResolvedValue({ path: "/tmp/figma.png" });

    const screenshotResult = await runFigmaReadCommand({
      sub: "screenshot",
      rest: ["4:1"],
      cleanRest: ["4:1"],
      runtime: { cdpCommand: vi.fn() },
      readOps: {
        figmaStatus: vi.fn(),
        figmaTree: vi.fn(),
        figmaSelection: vi.fn(),
        figmaInspect: vi.fn(),
        figmaComponents: vi.fn(),
        figmaStyles: vi.fn(),
        figmaVariables: vi.fn(),
        figmaPages: vi.fn(),
        figmaFind: vi.fn(),
        figmaScreenshot,
      },
    });
    expect(screenshotResult).toEqual({ path: "/tmp/figma.png" });
    expect(figmaScreenshot).toHaveBeenCalledWith({ nodeId: "4:1" });

    const createResult = await runFigmaCreateCommand({
      sub: "create.page",
      cleanRest: ["Marketing"],
      runtime: {
        parseCreateOpts: vi.fn(),
        cdpCommand: vi.fn().mockResolvedValue({ id: "2:1" }),
        fs: { existsSync: vi.fn(), readFileSync: vi.fn() },
      },
      createOps: {
        figmaCreate: vi.fn(),
      },
    });
    expect(createResult).toEqual({ id: "2:1" });

    const modifyResult = await runFigmaModifyCommand({
      sub: "set.fill",
      cleanRest: ["3:1", "#ff0000"],
      runtime: {
        parseCreateOpts: vi.fn(),
        getTransport: vi.fn(),
        sendLensCommand: vi.fn(),
        sleep: vi.fn(),
        cdpCommand: vi.fn(),
      },
      modifyOps: {
        figmaSetFill: vi.fn().mockResolvedValue({ ok: true }),
        figmaSetStroke: vi.fn(),
        figmaSetText: vi.fn(),
        figmaRename: vi.fn(),
        figmaMove: vi.fn(),
        figmaResize: vi.fn(),
        figmaDelete: vi.fn(),
        figmaClone: vi.fn(),
        figmaGroup: vi.fn(),
        figmaUngroup: vi.fn(),
        figmaFlatten: vi.fn(),
        figmaSelect: vi.fn(),
        figmaSelection: vi.fn(),
        figmaSetPage: vi.fn(),
        figmaComponentCreate: vi.fn(),
        figmaComponentDetach: vi.fn(),
        figmaAutoLayout: vi.fn(),
        figmaCommentsList: vi.fn(),
        figmaCommentsAdd: vi.fn(),
        figmaZoomTo: vi.fn(),
        figmaEval: vi.fn(),
      },
    });
    expect(modifyResult).toEqual({ ok: true });

    const exportResult = await runFigmaExportAnalysisCommand({
      sub: "export.selection",
      cleanRest: ["--format=PNG"],
      runtime: {
        parseCreateOpts: vi.fn().mockReturnValue({ format: "PNG" }),
        getTransport: vi.fn(),
        cdpCommand: vi.fn().mockResolvedValue({ ok: true }),
      },
      exportOps: {
        figmaExport: vi.fn(),
        figmaCopyProps: vi.fn(),
        figmaPasteProps: vi.fn(),
      },
    });
    expect(exportResult).toEqual({ ok: true });
  });

  it("runs variables through the shared rpc client", async () => {
    const cdpCommand = vi.fn().mockResolvedValue([{ id: "v1" }]);

    const result = await runFigmaVariablesCommand({
      sub: "variable.find",
      cleanRest: ["brand", "--type=COLOR", "--limit=5"],
      runtime: {
        parseCreateOpts: vi.fn(),
        cdpCommand,
      },
    });

    expect(result).toEqual([{ id: "v1" }]);
    expect(cdpCommand).toHaveBeenCalledWith("find-variables", {
      query: "brand",
      type: "COLOR",
      limit: 5,
    });
  });

  it("renders and exports via the dedicated render family", async () => {
    const figmaRender = vi.fn().mockResolvedValue({ id: "1:1" });
    const figmaExportStories = vi.fn().mockResolvedValue([{ path: "Card.stories.tsx", content: "story" }]);
    const fsMock = {
      readFileSync: vi.fn().mockReturnValue('[{\"command\":\"inspect\"}]'),
      writeFileSync: vi.fn(),
      mkdirSync: vi.fn(),
    };

    const renderResult = await runFigmaRenderCommand({
      sub: "render",
      cleanRest: ["--file=card.jsx", "--x=10"],
      runtime: {
        fs: fsMock,
        path: { join: vi.fn(), dirname: vi.fn() },
      },
      renderOps: {
        figmaExportJsx: vi.fn(),
        figmaExportStories,
        figmaRender,
        figmaBatch: vi.fn(),
      },
    });

    expect(renderResult).toEqual({ id: "1:1" });
    expect(figmaRender).toHaveBeenCalledWith('[{\"command\":\"inspect\"}]', {
      parentId: undefined,
      x: 10,
      y: undefined,
    });

    await runFigmaRenderCommand({
      sub: "export.stories",
      cleanRest: ["--out=stories"],
      runtime: {
        fs: fsMock,
        path: { join: vi.fn().mockReturnValue("/tmp/stories/Card.stories.tsx"), dirname: vi.fn().mockReturnValue("/tmp/stories") },
      },
      renderOps: {
        figmaExportJsx: vi.fn(),
        figmaExportStories,
        figmaRender: vi.fn(),
        figmaBatch: vi.fn(),
      },
    });

    expect(figmaExportStories).toHaveBeenCalled();
    expect(fsMock.mkdirSync).toHaveBeenCalled();
    expect(fsMock.writeFileSync).toHaveBeenCalledWith("/tmp/stories/Card.stories.tsx", "story");
  });

  it("updates connectors and keeps lifecycle terminal commands out of normal result printing", async () => {
    const connectorResult = await runFigmaConnectorCommand({
      sub: "connector.set",
      cleanRest: ["1:1", "--start=2:1:left", "--name=Flow"],
      runtime: {
        cdpCommand: vi.fn().mockResolvedValue({ ok: true }),
      },
    });

    expect(connectorResult).toEqual({ ok: true });

    const lifecycleResult = await runFigmaLifecycleCommand({
      sub: "daemon",
      cleanRest: ["status"],
      lifecycle: {
        state: { figmaDaemonLog: "/tmp/figma.log" },
        fs: { readFileSync: vi.fn() },
        isDaemonRunning: vi.fn().mockReturnValue(false),
        getDaemonInfo: vi.fn(),
        startDaemonProcess: vi.fn(),
        stopDaemon: vi.fn(),
        startPluginWsServer: vi.fn(),
        isPluginServerRunning: vi.fn(),
        pluginServerSend: vi.fn(),
      },
    });

    expect(lifecycleResult).toBe(FIGMA_LIFECYCLE_TERMINAL);
  });

  it("rejects extra args for plugin-server instead of starting the server", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("EXIT");
    }) as never);
    const startPluginWsServer = vi.fn();

    await expect(
      runFigmaLifecycleCommand({
        sub: "plugin-server",
        cleanRest: ["status"],
        lifecycle: {
          state: { pluginWsHost: "127.0.0.1", pluginWsPort: 18412 },
          fs: { readFileSync: vi.fn() },
          isDaemonRunning: vi.fn(),
          getDaemonInfo: vi.fn(),
          startDaemonProcess: vi.fn(),
          stopDaemon: vi.fn(),
          startPluginWsServer,
          isPluginServerRunning: vi.fn(),
          pluginServerSend: vi.fn(),
        },
      }),
    ).rejects.toThrow("EXIT");

    expect(error).toHaveBeenCalledWith("Usage: lens-figma plugin-server");
    expect(startPluginWsServer).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("rejects extra args for plugin-status", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("EXIT");
    }) as never);

    await expect(
      runFigmaLifecycleCommand({
        sub: "plugin-status",
        cleanRest: ["help"],
        lifecycle: {
          state: {},
          fs: { readFileSync: vi.fn() },
          isDaemonRunning: vi.fn(),
          getDaemonInfo: vi.fn(),
          startDaemonProcess: vi.fn(),
          stopDaemon: vi.fn(),
          startPluginWsServer: vi.fn(),
          isPluginServerRunning: vi.fn(),
          pluginServerSend: vi.fn(),
        },
      }),
    ).rejects.toThrow("EXIT");

    expect(error).toHaveBeenCalledWith("Usage: lens-figma plugin-status");
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("treats a stale plugin socket as not connected and cleans it up", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const cleanupEndpoint = vi.fn();

    const result = await runFigmaLifecycleCommand({
      sub: "plugin-status",
      cleanRest: [],
      lifecycle: {
        state: {
          pluginIpcSock: "/tmp/lens-figma-plugin.sock",
          cleanupEndpoint,
        },
        fs: { readFileSync: vi.fn() },
        isDaemonRunning: vi.fn(),
        getDaemonInfo: vi.fn(),
        startDaemonProcess: vi.fn(),
        stopDaemon: vi.fn(),
        startPluginWsServer: vi.fn(),
        isPluginServerRunning: vi.fn().mockReturnValue(true),
        pluginServerSend: vi.fn().mockRejectedValue(new Error("Plugin server connection failed: connect ECONNREFUSED /tmp/lens-figma-plugin.sock")),
      },
    });

    expect(result).toBe(FIGMA_LIFECYCLE_TERMINAL);
    expect(cleanupEndpoint).toHaveBeenCalledWith("/tmp/lens-figma-plugin.sock");
    expect(log.mock.calls.map(([line]) => line)).toEqual([
      "Plugin not connected.",
      "Start server: lens-figma plugin-server",
      "Then open 'Lens Bridge' plugin in Figma.",
    ]);
  });

  it("formats lint rule listings from the shared lint core export", async () => {
    const lintCore = createLintCore({
      cdpCommand: vi.fn(),
      rgbToHex: () => "#000000",
    });

    const result = await runFigmaDiffCommand({
      sub: "lint.rules",
      cleanRest: [],
      json: false,
      runtime: {
        fs: {},
        path: {},
        os: {},
        cdpCommand: vi.fn(),
      },
      analysisOps: {
        serializeNode: vi.fn(),
        flattenTree: vi.fn(),
        createTreeDiff: vi.fn(),
        parsePatch: vi.fn(),
        applyPatchEntry: vi.fn(),
        figmaNodeToJsx: vi.fn(),
        myersDiff: vi.fn(),
        formatUnifiedDiff: vi.fn(),
        figmaPathTransform: vi.fn(),
        figmaLintRun: vi.fn(),
        lintCore,
      },
    });

    expect(result).toContain("Available lint rules:");
    expect(result).toContain("no-hardcoded-colors");
  });
});
