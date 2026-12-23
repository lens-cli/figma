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

  async function figmaStatus() {
    try {
      const transport = await getTransport();
      const result = await cdpCommand("status");
      const tLabel = transport === "plugin" ? "plugin (Lens Bridge)" : "cdp (Plugin API)";
      return { ...result, transport: tLabel };
    } catch (err) {
      return { connected: false, transport: "unavailable", message: err.message };
    }
  }

  async function figmaTree(opts = {}) {
    const transport = await getTransport();
    const treeArgs = { depth: opts.depth || 3 };
    if (opts.limit) treeArgs.limit = opts.limit;
    else if (transport === "plugin") treeArgs.limit = 500;
    return cdpCommand("tree", treeArgs, 120000);
  }

  async function figmaSelection() {
    await getTransport();
    return cdpCommand("selection");
  }

  async function figmaInspect(nodeId) {
    await getTransport();
    if (nodeId) return cdpCommand("get-node", { id: nodeId });
    return cdpCommand("inspect");
  }

  async function figmaComponents() {
    await getTransport();
    return cdpCommand("components", {}, 120000);
  }

  async function figmaStyles() {
    await getTransport();
    return cdpCommand("styles");
  }

  async function figmaVariables() {
    await getTransport();
    return cdpCommand("variables");
  }

  async function figmaPages() {
    await getTransport();
    return cdpCommand("pages");
  }

  async function figmaFind(opts) {
    await getTransport();
    return cdpCommand("find", opts);
  }

  async function figmaScreenshot(opts = {}) {
    await getTransport();
    const result = await cdpCommand("screenshot", { id: opts.nodeId, scale: opts.scale || 2 });
    if (result && result.base64) {
      const savePath = opts.savePath || path.join(os.tmpdir(), `figma-${Date.now()}.png`);
      fs.writeFileSync(savePath, Buffer.from(result.base64, "base64"));
      return { path: savePath };
    }
    return result;
  }

  async function figmaCreate(type, opts = {}) {
    await getTransport();
    return cdpCommand(`create.${type}`, opts);
  }

  async function figmaSetFill(args) {
    await getTransport();
    return cdpCommand("set.fill", args);
  }

  async function figmaSetStroke(args) {
    await getTransport();
    return cdpCommand("set.stroke", args);
  }

  async function figmaSetText(args) {
    await getTransport();
    return cdpCommand("set.text", args);
  }

  async function figmaRename(args) {
    await getTransport();
    return cdpCommand("rename", args);
  }

  async function figmaMove(args) {
    await getTransport();
    return cdpCommand("move", args);
  }

  async function figmaResize(args) {
    await getTransport();
    return cdpCommand("resize", args);
  }

  async function figmaDelete(args) {
    await getTransport();
    return cdpCommand("delete", args);
  }

  async function figmaClone(args) {
    await getTransport();
    return cdpCommand("clone", args);
  }

  async function figmaGroup(args) {
    await getTransport();
    if (!Array.isArray(args.ids) || args.ids.length === 0) throw new Error("group requires node ids.");
    return cdpCommand("group", args);
  }

  async function figmaUngroup(args) {
    await getTransport();
    if (!args.id) throw new Error("ungroup requires a node id.");
    return cdpCommand("ungroup", args);
  }

  async function figmaFlatten(args) {
    await getTransport();
    if (!Array.isArray(args.ids) || args.ids.length === 0) throw new Error("flatten requires node ids.");
    return cdpCommand("flatten", args);
  }

  async function figmaSelect(args) {
    await getTransport();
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
    throw new Error("select requires node ids or a name.");
  }

  async function figmaSetPage(args) {
    await getTransport();
    return cdpCommand("set.page", args);
  }

  async function figmaCommentsList() {
    await getTransport();
    return cdpCommand("comments.list");
  }

  async function figmaCommentsAdd(args) {
    await getTransport();
    return cdpCommand("comments.add", args);
  }

  async function figmaComponentCreate(args) {
    await getTransport();
    if (!args.id) throw new Error("component.create requires a node id.");
    return cdpCommand("component.create", args);
  }

  async function figmaComponentDetach(args) {
    await getTransport();
    if (!args.id) throw new Error("component.detach requires a node id.");
    return cdpCommand("component.detach", args);
  }

  async function figmaAutoLayout(args) {
    await getTransport();
    if (!args.id) throw new Error("autolayout requires a node id.");
    return cdpCommand("autolayout", args);
  }

  async function figmaEval(code) {
    await getTransport();
    return cdpCommand("eval", { code });
  }

  async function figmaZoomTo(args) {
    await getTransport();
    if (!args.id) throw new Error("zoom requires a node id.");
    return cdpCommand("zoom-to", args);
  }

  async function figmaSetOpacity(args) {
    await getTransport();
    return cdpCommand("set.opacity", args);
  }

  async function figmaExport(args = {}) {
    await getTransport();
    if (!args.id) throw new Error("export requires a node id. Use export.selection to export the selection.");
    return cdpCommand("export-node", { id: args.id, format: args.format, scale: args.scale });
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
