/**
 * Figma integration — triple transport: CDP + Plugin + browser-native
 *
 * Three paths, zero MCP:
 *   CDP    → Runtime.evaluate → injected RPC → figma.* API  (Figma Desktop)
 *   Plugin → WebSocket → companion plugin → figma.* API     (figma.com + Lens Bridge plugin)
 *   Browser → Lens tools (inspect/click/key) → figma.com UI  (Chrome, fallback)
 *
 * Auto-detects: CDP available? Use it. Plugin connected? Use it. Otherwise browser-native.
 * No MCP, no REST API, no tokens, no costs.
 */

const net = require("net");
const path = require("path");
const os = require("os");
const fs = require("fs");
const { createDaemonStateHelpers } = require("./figma/daemon/state.cjs");
const { createDaemonIPC } = require("./figma/daemon/ipc.cjs");
const { createDaemonProcessController } = require("./figma/daemon/process.cjs");
const { createDaemonWorker } = require("./figma/daemon/worker.cjs");
const { canHandleFigmaConnectorCommand, runFigmaConnectorCommand } = require("./figma/commands/connectors.cjs");
const { canHandleFigmaCreateCommand, runFigmaCreateCommand } = require("./figma/commands/create.cjs");
const { canHandleFigmaDiffCommand, runFigmaDiffCommand } = require("./figma/commands/diff.cjs");
const { canHandleFigmaExportAnalysisCommand, runFigmaExportAnalysisCommand } = require("./figma/commands/export-analysis.cjs");
const {
  FIGMA_LIFECYCLE_TERMINAL,
  canHandleFigmaLifecycleCommand,
  runFigmaLifecycleCommand,
} = require("./figma/commands/lifecycle.cjs");
const { canHandleFigmaModifyCommand, runFigmaModifyCommand } = require("./figma/commands/modify.cjs");
const { canHandleFigmaReadCommand, runFigmaReadCommand } = require("./figma/commands/read.cjs");
const { canHandleFigmaRenderCommand, runFigmaRenderCommand } = require("./figma/commands/render.cjs");
const { canHandleFigmaVariablesCommand, runFigmaVariablesCommand } = require("./figma/commands/variables.cjs");
const { createDiffCore } = require("./figma/diff/core.cjs");
const { createPatchHelpers } = require("./figma/diff/patch.cjs");
const { createJsxExport } = require("./figma/export/jsx.cjs");
const { createStoriesExport } = require("./figma/export/stories.cjs");
const { createLintCore } = require("./figma/lint/core.cjs");
const { createFigmaOperations, rgbToHex } = require("./figma/operations.cjs");
const { createPathTransform } = require("./figma/path/transform.cjs");
const { createRenderCore } = require("./figma/render/core.cjs");
const { parseDesignJSX } = require("./figma/render/jsx-parse.cjs");
const { createTransportState } = require("./figma/transport-state.cjs");
const { createBrowserTransport } = require("./figma/transports/browser.cjs");
const { createAutoDetectTransport } = require("./figma/transports/auto-detect.cjs");
const { createPluginBridgeTransport } = require("./figma/transports/plugin-bridge.cjs");
const { createCDPTransport } = require("./figma/transports/cdp.cjs");
const { assertTransportSupports, requiredTransports } = require("./figma/transport-support.cjs");

const state = createTransportState();

const browserTransport = createBrowserTransport(state, { net });
const pluginBridgeTransport = createPluginBridgeTransport(state, {
  fs,
  net,
  isWindows: require("./runtime-paths.cjs").isWindows,
});
const cdpTransport = createCDPTransport(state, {
  pluginCommand: (...args) => pluginBridgeTransport.pluginCommand(...args),
  pluginServerSend: (...args) => pluginBridgeTransport.pluginServerSend(...args),
  isPluginServerRunning: () => pluginBridgeTransport.isPluginServerRunning(),
  daemonSend: (...args) => daemonSend(...args),
  isDaemonRunning: () => isDaemonRunning(),
});
const autoDetectTransport = createAutoDetectTransport(state, {
  isCDPAvailable: () => cdpTransport.isCDPAvailable(),
  isPluginServerRunning: () => pluginBridgeTransport.isPluginServerRunning(),
});
const daemonStateHelpers = createDaemonStateHelpers(state, { fs, processRef: process });
const daemonIPC = createDaemonIPC(state, { net });
const daemonProcessController = createDaemonProcessController(state, {
  filename: __filename,
  isDaemonRunning: () => daemonStateHelpers.isDaemonRunning(),
  processRef: process,
});
const daemonWorker = createDaemonWorker(state, {
  fs,
  net,
  processRef: process,
  daemonLog: (...args) => daemonStateHelpers.daemonLog(...args),
  cdpCommand: (...args) => cdpCommand(...args),
  closeCDP: () => closeCDP(),
});
const diffCore = createDiffCore({ rgbToHex: (...args) => rgbToHex(...args) });
const jsxExport = createJsxExport({
  cdpCommand: (...args) => cdpCommand(...args),
  rgbToHex: (...args) => rgbToHex(...args),
});
const patchHelpers = createPatchHelpers({ cdpCommand: (...args) => cdpCommand(...args) });
const lintCore = createLintCore({
  cdpCommand: (...args) => cdpCommand(...args),
  rgbToHex: (...args) => rgbToHex(...args),
});
const pathTransform = createPathTransform();
const renderCore = createRenderCore({
  cdpCommand: (...args) => cdpCommand(...args),
  parseDesignJSX,
});
const storiesExport = createStoriesExport({ cdpCommand: (...args) => cdpCommand(...args) });

function getCDPTarget() {
  return cdpTransport.getCDPTarget();
}

function getCDPWebSocket() {
  return cdpTransport.getCDPWebSocket();
}

async function cdpEval(code, timeout = 30000) {
  return cdpTransport.cdpEval(code, timeout);
}

async function ensureRpcInjected() {
  return cdpTransport.ensureRpcInjected();
}

async function cdpCommand(command, args, timeout = 30000) {
  return cdpTransport.cdpCommand(command, args, timeout);
}

async function isCDPAvailable() {
  return cdpTransport.isCDPAvailable();
}

function closeCDP() {
  return cdpTransport.closeCDP();
}

function pluginCommand(command, args, timeout = 30000) {
  return pluginBridgeTransport.pluginCommand(command, args, timeout);
}

function isPluginServerRunning() {
  return pluginBridgeTransport.isPluginServerRunning();
}

function pluginServerSend(command, args, timeout = 30000) {
  return pluginBridgeTransport.pluginServerSend(command, args, timeout);
}

function startPluginWsServer() {
  return pluginBridgeTransport.startPluginWsServer();
}

function sendLensCommand(toolName, toolArgs = {}, timeout = 10000) {
  return browserTransport.sendLensCommand(toolName, toolArgs, timeout);
}

function extractContent(resp) {
  return browserTransport.extractContent(resp);
}

async function getTransport() {
  return autoDetectTransport.getTransport();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function formatResult(result, format) {
  if (format === "json") return JSON.stringify(result, null, 2);
  if (result === null || result === undefined) return "(no result)";
  if (typeof result === "string") return result;
  if (typeof result === "object") return JSON.stringify(result, null, 2);
  return String(result);
}

const figmaOps = createFigmaOperations({
  fs,
  path,
  os,
  getTransport: () => getTransport(),
  cdpCommand: (...args) => cdpCommand(...args),
  sendLensCommand: (...args) => sendLensCommand(...args),
  extractContent,
  sleep,
  renderCore,
  jsxExport,
  storiesExport,
  diffCore,
  patchHelpers,
  lintCore,
  pathTransform,
  daemonStateHelpers,
  daemonIPC,
  daemonProcessController,
  daemonWorker,
});

const {
  figmaStatus,
  figmaTree,
  figmaSelection,
  figmaInspect,
  figmaComponents,
  figmaStyles,
  figmaVariables,
  figmaPages,
  figmaFind,
  figmaScreenshot,
  figmaCreate,
  figmaSetFill,
  figmaSetStroke,
  figmaSetText,
  figmaRename,
  figmaMove,
  figmaResize,
  figmaDelete,
  figmaClone,
  figmaGroup,
  figmaUngroup,
  figmaFlatten,
  figmaSelect,
  figmaSetPage,
  figmaCommentsList,
  figmaCommentsAdd,
  figmaComponentCreate,
  figmaComponentDetach,
  figmaAutoLayout,
  figmaEval,
  figmaZoomTo,
  figmaSetOpacity,
  figmaExport,
  figmaCopyProps,
  figmaPasteProps,
  figmaBatch,
  figmaRender,
  figmaNodeToJsx,
  figmaExportJsx,
  figmaExportStories,
  serializeNode,
  flattenTree,
  myersDiff,
  formatUnifiedDiff,
  createTreeDiff,
  parsePatch,
  applyPatchEntry,
  figmaLintRun,
  figmaPathTransform,
  daemonLog,
  isDaemonRunning,
  getDaemonInfo,
  stopDaemon,
  daemonSend,
  startDaemonProcess,
  runDaemonWorker,
} = figmaOps;

// ============================================================================
// Main CLI entry point
// ============================================================================

async function runFigmaCommand(args, socketPath, globalOpts = {}) {
  state.socketPath = socketPath || state.socketPath;
  state.globalOpts = globalOpts;

  // Allow forcing transport: --cdp, --plugin, or --browser
  if (args.includes("--cdp")) {
    state.transport = "cdp";
    args = args.filter((a) => a !== "--cdp");
  } else if (args.includes("--plugin")) {
    state.transport = "plugin";
    args = args.filter((a) => a !== "--plugin");
  } else if (args.includes("--browser")) {
    state.transport = "browser";
    args = args.filter((a) => a !== "--browser");
  }

  const sub = args[0];
  const rest = args.slice(1);
  const json = args.includes("--json");
  const cleanRest = rest.filter((a) => a !== "--json");

  // Naming the current transport is what lets the refusal be useful, so
  // auto-detection runs first. A forced transport is already known, and
  // getTransport returns it without probing.
  if (requiredTransports(sub)) {
    assertTransportSupports(sub, await getTransport());
  }

  try {
    let result;
    const commandContext = {
      sub,
      rest,
      cleanRest,
      json,
      runtime: {
        fs,
        path,
        os,
        parseCreateOpts,
        cdpCommand,
        sendLensCommand,
        getTransport,
        sleep,
      },
      readOps: {
        figmaStatus,
        figmaTree,
        figmaSelection,
        figmaInspect,
        figmaComponents,
        figmaStyles,
        figmaVariables,
        figmaPages,
        figmaFind,
        figmaScreenshot,
      },
      createOps: {
        figmaCreate,
      },
      modifyOps: {
        figmaSetFill,
        figmaSetStroke,
        figmaSetText,
        figmaRename,
        figmaMove,
        figmaResize,
        figmaDelete,
        figmaClone,
        figmaGroup,
        figmaUngroup,
        figmaFlatten,
        figmaSelect,
        figmaSetPage,
        figmaComponentCreate,
        figmaComponentDetach,
        figmaAutoLayout,
        figmaCommentsList,
        figmaCommentsAdd,
        figmaZoomTo,
        figmaSetOpacity,
        figmaEval,
      },
      exportOps: {
        figmaExport,
        figmaCopyProps,
        figmaPasteProps,
      },
      renderOps: {
        figmaExportJsx,
        figmaExportStories,
        figmaRender,
        figmaBatch,
      },
      analysisOps: {
        figmaNodeToJsx,
        figmaPathTransform,
        figmaLintRun,
        lintCore,
        serializeNode,
        flattenTree,
        createTreeDiff,
        parsePatch,
        applyPatchEntry,
        myersDiff,
        formatUnifiedDiff,
      },
      lifecycle: {
        state,
        fs,
        isDaemonRunning,
        getDaemonInfo,
        startDaemonProcess,
        stopDaemon,
        startPluginWsServer,
        isPluginServerRunning,
        pluginServerSend,
      },
    };

    if (canHandleFigmaReadCommand(sub)) {
      result = await runFigmaReadCommand(commandContext);
    } else if (canHandleFigmaCreateCommand(sub)) {
      result = await runFigmaCreateCommand(commandContext);
    } else if (canHandleFigmaModifyCommand(sub)) {
      result = await runFigmaModifyCommand(commandContext);
    } else if (canHandleFigmaVariablesCommand(sub)) {
      result = await runFigmaVariablesCommand(commandContext);
    } else if (canHandleFigmaExportAnalysisCommand(sub)) {
      result = await runFigmaExportAnalysisCommand(commandContext);
    } else if (canHandleFigmaRenderCommand(sub)) {
      result = await runFigmaRenderCommand(commandContext);
    } else if (canHandleFigmaConnectorCommand(sub)) {
      result = await runFigmaConnectorCommand(commandContext);
    } else if (canHandleFigmaDiffCommand(sub)) {
      result = await runFigmaDiffCommand(commandContext);
    } else if (canHandleFigmaLifecycleCommand(sub)) {
      result = await runFigmaLifecycleCommand(commandContext);
      if (result === FIGMA_LIFECYCLE_TERMINAL) {
        closeCDP();
        return;
      }
    }

    if (sub === "screenshot" && result && result.path) {
      console.log(result.path);
      closeCDP();
      return;
    }

    if (result === undefined) {
      switch (sub) {
      case undefined:
      case "help":
        console.log(`lens-figma — Figma Design CLI (CDP + Plugin + browser-native)

  Transport: auto-detects CDP (Desktop) → Plugin (Lens Bridge) → browser (keyboard)
  Force: --cdp, --plugin, or --browser

Reading:
  status                        Connection info + transport mode
  tree [depth] [--all]          Page structure (full node tree)
  selection                     Current selection details
  inspect [node-id]             Node properties (fill, stroke, size, etc.)
  components                    Page components
  all-components [name]         All components across all pages
  styles                        Paint/text/effect styles
  variables                     Design variables & collections
  pages                         List all pages
  find <name> [--type=FRAME]    Find nodes by name/type
  find-page <name>              Find page by name
  ancestors <id> [depth]        Walk parent chain
  children <id> [depth]         List children to depth
  bindings <id>                 Variable bindings on node
  bounds <id>                   Node bounding box (x/y/w/h)
  find-at <parent-id> <x> <y>  Find node at point
  viewport                      Current viewport center/zoom
  page.bounds                   Bounding box of all page content
  fonts                         List available fonts
  fonts.used                    Fonts used in current page
  query <selector>              Query nodes (type:FRAME, name:Header, etc.)
  screenshot [node-id]          Export as PNG → temp file
  snapshot [node-id]            ARIA-like accessibility tree

Creating:
  create.rect [--x --y --w --h --name --fill]
  create.frame [--x --y --w --h --name --fill --layout]
  create.text [content] [--x --y --name --fontSize --fill]
  create.ellipse [--x --y --w --h --name --fill]
  create.line [length] [--rotation --stroke --strokeWeight]
  create.polygon [size] [--sides]
  create.star [size] [--points --innerRadius]
  create.vector <svg-path> [--x --y]
  create.section [name] [--x --y --w --h]
  create.slice [name] [--x --y --w --h]
  create.component [name] [--x --y --w --h --fill]
  create.instance <component-id> [--x --y --parentId]
  create.page <name>
  import.svg <file-or-string> [--x --y --name]
  combine-variants <id1> <id2>... [--name=SetName]

Modifying:
  set.fill <id> <hex>           Set fill color
  set.stroke <id> <hex>         Set stroke color [--weight=N]
  set.opacity <id> <0-100>      Set opacity
  set.text <id> <text>          Set text content
  set.radius <id> <r>           Corner radius [--topLeft --topRight ...]
  set.image <id> <url>          Image fill [--scaleMode=FILL|FIT|CROP|TILE]
  set.effect <id>               Shadow/blur [--type --radius --color --offset]
  set.blend <id> <mode>         Blend mode (MULTIPLY, SCREEN, etc.)
  set.visible <id> <bool>       Show/hide node
  set.locked <id> <bool>        Lock/unlock node
  set.rotation <id> <angle>     Rotate node (degrees)
  set.font <id>                 Font [--fontFamily --fontStyle --fontSize]
  set.font-range <id>           Range font [--start --end --family --size --color]
  set.text-props <id>           Text props [--lineHeight --letterSpacing --textAlign ...]
  set.text-resize <id> <mode>   Text resize (WIDTH_AND_HEIGHT|HEIGHT|NONE|TRUNCATE)
  set.constraints <id>          Constraints [--horizontal --vertical]
  set.layout <id> [mode]        Auto-layout [--wrap --clip --itemSpacing --padding]
  set.layout-child <id>         Child sizing [--hSizing --vSizing --positioning]
  set.min-max <id>              Min/max size [--minW --maxW --minH --maxH]
  set.stroke-align <id> <align> Stroke align (INSIDE|OUTSIDE|CENTER)
  rename [id] <name>            Rename node
  move [id] <dx> <dy>           Move node
  resize <id> <w> <h>           Resize node
  delete [id]                   Delete node
  clone <id>                    Clone node
  duplicate                     Duplicate selection
  group <id1> <id2>...          Group nodes
  ungroup <id>                  Ungroup
  flatten <id1> <id2>...        Flatten to vector
  set.parent <id> <parent-id>   Reparent node (CDP only)
  autolayout [id] [H|V]         Auto-layout shorthand
  replace <target-id> <src-id>  Replace node with clone/instance of another
  boolean <op> <id1> <id2>...   Boolean op (union|subtract|intersect|exclude)

Components:
  component.create [id]         Create component from node
  component.detach [id]         Detach instance
  component.add-prop <id>       Add prop [--name --type --defaultValue]
  component.edit-prop <id>      Edit prop [--name --defaultValue]
  component.delete-prop <id>    Delete prop [--name]
  set.instance-props <id>       Set instance overrides --props='{...}'
  set.component-refs <id>       Set component refs --refs='{...}'
  select <name> or <id1> <id2>  Select by name or IDs

Variables & Collections:
  variables                     List all variables (current page)
  variable.get <var-id>         Get variable details
  variable.find <query>         Search variables [--type --limit]
  variable.create <name>        Create variable --collectionId --type [--value]
  variable.set <var-id>         Set value --modeId --value
  variable.delete <var-id>      Delete variable
  variable.bind <node-id>       Bind variable --field --variableId [--paintIndex]
  collection.list               List all collections
  collection.get <id>           Get collection details
  collection.create <name>      Create collection
  collection.delete <id>        Delete collection

Comments:
  comments                      List all comments
  comment.add <message>         Post comment
  comment.delete <id>           Delete comment
  comment.resolve <id>          Resolve comment thread

Export & Analysis:
  export <id> [--format=PNG|SVG|PDF|JPG] [--scale=2]
  export.svg <id>               Export as SVG string
  export.selection               Export current selection
  analyze.colors                Color usage analysis
  analyze.typography            Font usage analysis
  analyze.spacing               Spacing/gap analysis
  analyze.clusters              Size-based clustering
  lint [root-id]                Full property serialization
  snapshot [id]                 ARIA-like tree snapshot

Navigation:
  zoom <100|fit|selection|in|out> [node-id]
  set.page <name>               Switch page
  viewport.set [x] [y] [zoom]   Set viewport position

Path Operations:
  path.get <id>                 Get vector path data
  path.set <id> <svg-path>      Set vector path [--windingRule]
  path.move <id> <tx> <ty>      Translate path points
  path.scale <id> <factor>      Scale path points
  path.flip <id> <x|y>          Flip path horizontally or vertically

Info:
  versions [--limit=20]         File version history
  me                            Current user info

Lint:
  lint.run [root-id] [--preset=recommended] Run 17 design lint rules
  lint.rules                  List all available rules and presets
    Presets: recommended, strict, accessibility, design-system

Diff:
  diff.preview <id> --props    Preview property changes
  diff.patch <id1> <id2>       Create unified patch between nodes [--out=f]
  diff.apply <patch> [--dry-run] Apply patch file to Figma [--force]
  diff.pixels <id1> <id2>      Visual pixel diff via ImageMagick [--out=f --metric=AE]
  diff.code <id1> <id2>        JSX code diff between nodes [--out=f]

Code Generation:
  render <jsx|--file=f.jsx>   Create nodes from JSX markup (stdin/file/inline)
    Supports: Frame, HStack, VStack, Text, Rect, Ellipse, Line
    Props: w, h, bg, flex, gap, p/pt/pr/pb/pl, radius, fontSize, color, name
    Options: --parent=<id> --x=N --y=N
  export.jsx <id> [--out=f]   Convert Figma node to JSX markup
  export.stories [--out=dir]  Generate Storybook files from components

Connectors (FigJam):
  connector.create              Create connector --start=<id>[:magnet] --end=<id>[:magnet]
  connector.list                List all connectors on page
  connector.get <id>            Get connector details
  connector.set <id>            Update connector endpoints/name

Batch & Daemon:
  batch [json|--file=cmds.json] Run multiple commands in one transaction
  daemon start                  Start persistent CDP daemon
  daemon stop                   Stop daemon
  daemon status                 Check if daemon is running
  daemon logs [--lines=50]      View daemon logs

Plugin Bridge (for figma.com):
  plugin-server                 Start WebSocket server for Lens Bridge plugin
  plugin-status                 Check if plugin is connected

Advanced:
  eval <code>                   Run JS in Figma context (CDP only)
  key <combo>                   Raw key press (browser)
  arrange [ids] <grid|row|column> [--gap --cols]
  copy.props / paste.props      Copy/paste properties (browser only)

Flags:
  --json       Raw JSON output
  --cdp        Force CDP transport
  --plugin     Force plugin transport
  --browser    Force browser transport`);
        closeCDP();
        return;

      default:
        console.error(`Unknown figma command: ${sub}\nRun 'lens-figma help' for usage.`);
        process.exit(1);
    }
    }

    console.log(formatResult(result, json ? "json" : "pretty"));
    closeCDP();
  } catch (err) {
    closeCDP();
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

function parseCreateOpts(rest) {
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith("--")) {
      const [key, val] = a.substring(2).split("=");
      if (val !== undefined) {
        opts[key === "w" ? "width" : key === "h" ? "height" : key] = isNaN(val) ? val : parseFloat(val);
      } else if (rest[i + 1] && !rest[i + 1].startsWith("-")) {
        const v = rest[++i];
        opts[key === "w" ? "width" : key === "h" ? "height" : key] = isNaN(v) ? v : parseFloat(v);
      }
    }
  }
  return opts;
}

module.exports = { runFigmaCommand };

// ============================================================================
// Daemon worker bootstrap — runs when invoked as: node figma.cjs daemon --worker
// ============================================================================
if (
  require.main === module &&
  process.argv[2] === "daemon" &&
  process.argv[3] === "--worker"
) {
  state.isDaemonWorker = true;
  if (process.env.LENS_SOCKET) state.socketPath = process.env.LENS_SOCKET;
  runDaemonWorker().catch((err) => {
    daemonLog(`Worker crashed: ${err.message}`);
    process.exit(1);
  });
}
