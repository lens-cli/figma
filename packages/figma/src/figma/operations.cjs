const { createFigmaBrowserRecipes } = require("@lens-cli/lens/figma-browser");

function rgbToHex(r, g, b) {
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function createFigmaOperations(deps) {
  const {
    fs,
    path,
    os,
    getTransport,
    cdpCommand,
    sendLensCommand,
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
  } = deps;

  const browserRecipes = createFigmaBrowserRecipes({
    fs,
    os,
    path,
    sendLensCommand,
    extractContent,
    sleep,
  });

  async function figmaStatus() {
    const transport = await getTransport();
    if (transport !== "browser") {
      try {
        const result = await cdpCommand("status");
        const tLabel = transport === "plugin" ? "plugin (Lens Bridge)" : "cdp (Plugin API)";
        return { ...result, transport: tLabel };
      } catch (err) {
        return { connected: false, transport, message: err.message };
      }
    }
    try {
      return await browserRecipes.status();
    } catch (err) {
      return { connected: false, transport: "browser", message: err.message };
    }
  }

  async function figmaTree(opts = {}) {
    const transport = await getTransport();
    if (transport !== "browser") {
      const treeArgs = { depth: opts.depth || 3 };
      if (opts.limit) treeArgs.limit = opts.limit;
      else if (transport === "plugin") treeArgs.limit = 500;
      return cdpCommand("tree", treeArgs, 120000);
    }
    return browserRecipes.tree(opts);
  }

  async function figmaSelection() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("selection");
    return browserRecipes.selection();
  }

  async function figmaInspect(nodeId) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (nodeId) return cdpCommand("get-node", { id: nodeId });
      return cdpCommand("inspect");
    }
    return browserRecipes.inspect();
  }

  async function figmaComponents() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("components", {}, 120000);
    return browserRecipes.components();
  }

  async function figmaStyles() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("styles");
    return browserRecipes.styles();
  }

  async function figmaVariables() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("variables");
    return browserRecipes.variables();
  }

  async function figmaPages() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("pages");
    return browserRecipes.pages();
  }

  async function figmaFind(opts) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("find", opts);
    return browserRecipes.find(opts);
  }

  async function figmaScreenshot(opts = {}) {
    const transport = await getTransport();
    if (transport !== "browser") {
      const result = await cdpCommand("screenshot", { id: opts.nodeId, scale: opts.scale || 2 });
      if (result && result.base64) {
        const savePath = opts.savePath || path.join(os.tmpdir(), `figma-${Date.now()}.png`);
        fs.writeFileSync(savePath, Buffer.from(result.base64, "base64"));
        return { path: savePath };
      }
      return result;
    }
    return browserRecipes.screenshot(opts);
  }

  async function figmaCreate(type, opts = {}) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand(`create.${type}`, opts);
    return browserRecipes.create(type, opts);
  }

  async function figmaSetFill(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("set.fill", args);
    return browserRecipes.setFill(args);
  }

  async function figmaSetStroke(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("set.stroke", args);
    return browserRecipes.setStroke(args);
  }

  async function figmaSetText(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("set.text", args);
    return browserRecipes.setText(args);
  }

  async function figmaRename(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("rename", args);
    return browserRecipes.rename(args);
  }

  async function figmaMove(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("move", args);
    return browserRecipes.move(args);
  }

  async function figmaResize(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("resize", args);
    return browserRecipes.resize(args);
  }

  async function figmaDelete(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("delete", args);
    return browserRecipes.delete(args);
  }

  async function figmaClone(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("clone", args);
    return browserRecipes.clone(args);
  }

  async function figmaGroup(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!Array.isArray(args.ids) || args.ids.length === 0) {
        throw new Error("group needs node ids on CDP or the plugin. In browser mode it groups the selection.");
      }
      return cdpCommand("group", args);
    }
    return browserRecipes.group(args);
  }

  async function figmaUngroup(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!args.id) {
        throw new Error("ungroup needs a node id on CDP or the plugin. In browser mode it ungroups the selection.");
      }
      return cdpCommand("ungroup", args);
    }
    return browserRecipes.ungroup(args);
  }

  async function figmaFlatten(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!Array.isArray(args.ids) || args.ids.length === 0) {
        throw new Error("flatten needs node ids on CDP or the plugin. In browser mode it flattens the selection.");
      }
      return cdpCommand("flatten", args);
    }
    return browserRecipes.flatten(args);
  }

  async function figmaSelect(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (args.ids) return cdpCommand("select", args);
      if (args.name) {
        const found = await cdpCommand("find", { name: args.name, limit: 50 });
        if (Array.isArray(found) && found.length > 0) {
          const ids = found.map((n) => n.id);
          await cdpCommand("select", { ids });
          return { selected: found.length, nodes: found };
        }
        return { selected: 0, message: `No nodes found matching "${args.name}"` };
      }
    }
    return browserRecipes.select(args);
  }

  async function figmaSetPage(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("set.page", args);
    return browserRecipes.setPage(args);
  }

  async function figmaCommentsList() {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("comments.list");
    return browserRecipes.commentsList();
  }

  async function figmaCommentsAdd(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("comments.add", args);
    return browserRecipes.commentsAdd(args);
  }

  async function figmaComponentCreate(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!args.id) {
        throw new Error("component.create needs a node id on CDP or the plugin. In browser mode it uses the selection.");
      }
      return cdpCommand("component.create", args);
    }
    return browserRecipes.componentCreate(args);
  }

  async function figmaComponentDetach(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!args.id) {
        throw new Error("component.detach needs a node id on CDP or the plugin. In browser mode it uses the selection.");
      }
      return cdpCommand("component.detach", args);
    }
    return browserRecipes.componentDetach(args);
  }

  async function figmaAutoLayout(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!args.id) {
        throw new Error("autolayout needs a node id on CDP or the plugin. In browser mode it uses the selection.");
      }
      return cdpCommand("autolayout", args);
    }
    return browserRecipes.autoLayout(args);
  }

  async function figmaEval(code) {
    const transport = await getTransport();
    if (transport === "browser") throw new Error("eval requires CDP or plugin transport.");
    return cdpCommand("eval", { code });
  }

  async function figmaZoomTo(args) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (args.id) return cdpCommand("zoom-to", args);
      throw new Error("zoom <level> is browser-only. On CDP or the plugin, zoom to a node: zoom <node-id>.");
    }
    return browserRecipes.zoomTo(args);
  }

  async function figmaSetOpacity(args) {
    const transport = await getTransport();
    if (transport !== "browser") return cdpCommand("set.opacity", args);
    return browserRecipes.setOpacity(args);
  }

  async function figmaExport(args = {}) {
    const transport = await getTransport();
    if (transport !== "browser") {
      if (!args.id) {
        throw new Error("export needs a node id on CDP or the plugin. Use export.selection to export the selection.");
      }
      return cdpCommand("export-node", { id: args.id, format: args.format, scale: args.scale });
    }
    return browserRecipes.exportDialog();
  }

  async function figmaCopyProps() {
    const transport = await getTransport();
    if (transport !== "browser") throw new Error("copy.props requires the browser transport.");
    return browserRecipes.copyProps();
  }

  async function figmaPasteProps() {
    const transport = await getTransport();
    if (transport !== "browser") throw new Error("paste.props requires the browser transport.");
    return browserRecipes.pasteProps();
  }

  async function figmaBatch(commands) {
    return cdpCommand("batch", { commands });
  }

  async function figmaRender(jsxStr, opts = {}) {
    return renderCore.figmaRender(jsxStr, opts);
  }

  function figmaNodeToJsx(node, indent = 0) {
    return jsxExport.figmaNodeToJsx(node, indent);
  }

  async function figmaExportJsx(nodeId) {
    return jsxExport.figmaExportJsx(nodeId);
  }

  async function figmaExportStories(opts = {}) {
    return storiesExport.figmaExportStories(opts);
  }

  function serializeNode(node) {
    return diffCore.serializeNode(node);
  }

  function flattenTree(node, parentPath = "") {
    return diffCore.flattenTree(node, parentPath);
  }

  function myersDiff(oldLines, newLines) {
    return diffCore.myersDiff(oldLines, newLines);
  }

  function formatUnifiedDiff(fromLabel, toLabel, edits) {
    return diffCore.formatUnifiedDiff(fromLabel, toLabel, edits);
  }

  function createTreeDiff(fromMap, toMap, fromLabel, toLabel) {
    return diffCore.createTreeDiff(fromMap, toMap, fromLabel, toLabel);
  }

  function parsePatch(patchStr) {
    return patchHelpers.parsePatch(patchStr);
  }

  async function applyPatchEntry(entry) {
    return patchHelpers.applyPatchEntry(entry);
  }

  async function figmaLintRun(rootId, presetName = "recommended") {
    return lintCore.figmaLintRun(rootId, presetName);
  }

  async function figmaPathTransform(nodeId, opts) {
    const pathData = await cdpCommand("path-get", { id: nodeId });
    if (!pathData || !pathData.paths) throw new Error("No path data found");

    const transformed = pathData.paths.map((p) => {
      const parsed = pathTransform.parseSVGPath(p.data);
      const result = pathTransform.transformPath(parsed, opts);
      return { ...p, data: pathTransform.stringifySVGPath(result) };
    });

    for (const p of transformed) {
      await cdpCommand("path-set", { id: nodeId, path: p.data, windingRule: p.windingRule });
    }

    return { id: nodeId, paths: transformed.length };
  }

  function daemonLog(msg) {
    return daemonStateHelpers.daemonLog(msg);
  }

  function isDaemonRunning() {
    return daemonStateHelpers.isDaemonRunning();
  }

  function getDaemonInfo() {
    return daemonStateHelpers.getDaemonInfo();
  }

  function stopDaemon() {
    return daemonStateHelpers.stopDaemon();
  }

  function daemonSend(command, args) {
    return daemonIPC.daemonSend(command, args);
  }

  function startDaemonProcess() {
    return daemonProcessController.startDaemonProcess();
  }

  async function runDaemonWorker() {
    return daemonWorker.runDaemonWorker();
  }

  return {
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
  };
}

module.exports = {
  rgbToHex,
  createFigmaOperations,
};
