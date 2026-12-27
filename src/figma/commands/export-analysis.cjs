const FIGMA_EXPORT_ANALYSIS_COMMANDS = new Set([
  "export",
  "export.svg",
  "export.selection",
  "analyze.colors",
  "analyze.typography",
  "analyze.spacing",
  "analyze.clusters",
  "snapshot",
  "lint",
  "viewport.set",
  "arrange",
  "comment.delete",
  "comment.resolve",
  "versions",
  "me",
  "component.add-prop",
  "component.edit-prop",
  "component.delete-prop",
  "path.get",
  "path.set",
]);

function canHandleFigmaExportAnalysisCommand(sub) {
  return FIGMA_EXPORT_ANALYSIS_COMMANDS.has(sub);
}

async function runFigmaExportAnalysisCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { parseCreateOpts, cdpCommand },
    exportOps: { figmaExport },
  } = ctx;

  switch (sub) {
    case "export": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const format = cleanRest.find((a) => a.startsWith("--format="))?.split("=")[1] || "PNG";
      const scale = cleanRest.find((a) => a.startsWith("--scale="))?.split("=")[1];
      return figmaExport({ id, format, scale: scale ? parseFloat(scale) : undefined });
    }
    case "export.svg": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma export.svg <node-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("export-node-svg", { id });
    }
    case "export.selection":
      return cdpCommand("export-selection", parseCreateOpts(cleanRest));
    case "analyze.colors":
      return cdpCommand("analyze-colors");
    case "analyze.typography":
      return cdpCommand("analyze-typography");
    case "analyze.spacing":
      return cdpCommand("analyze-spacing");
    case "analyze.clusters":
      return cdpCommand("analyze-clusters", parseCreateOpts(cleanRest));
    case "snapshot": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      return cdpCommand("snapshot", { id, ...opts });
    }
    case "lint": {
      const rootId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      return cdpCommand("lint-tree", { rootId }, 120000);
    }
    case "viewport.set": {
      const opts = parseCreateOpts(cleanRest);
      const nums = cleanRest.filter((a) => /^-?\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      if (nums.length >= 2) {
        opts.x = opts.x || parseFloat(nums[0]);
        opts.y = opts.y || parseFloat(nums[1]);
        if (nums[2]) opts.zoom = opts.zoom || parseFloat(nums[2]);
      }
      return cdpCommand("set-viewport", opts);
    }
    case "arrange": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      const mode = cleanRest.find((a) => ["grid", "row", "column"].includes(a)) || "grid";
      return cdpCommand("arrange", { ids: ids.length > 0 ? ids : undefined, mode, ...parseCreateOpts(cleanRest) });
    }
    case "comment.delete": {
      const commentId = cleanRest[0];
      if (!commentId) { console.error("Usage: lens-figma comment.delete <comment-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("comments.delete", { commentId });
    }
    case "comment.resolve": {
      const commentId = cleanRest[0];
      if (!commentId) { console.error("Usage: lens-figma comment.resolve <comment-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("comments.resolve", { commentId });
    }
    case "versions": {
      const limit = cleanRest.find((a) => a.startsWith("--limit="))?.split("=")[1];
      return cdpCommand("versions", { limit: limit ? parseInt(limit) : undefined });
    }
    case "me":
      return cdpCommand("me");
    case "component.add-prop": {
      const componentId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      if (!componentId || !opts.name || !opts.type) { console.error("Usage: lens-figma component.add-prop <component-id> --name=PropName --type=BOOLEAN|TEXT|INSTANCE_SWAP|VARIANT --defaultValue=..."); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("add-component-property", { componentId, name: opts.name, type: opts.type, defaultValue: opts.defaultValue });
    }
    case "component.edit-prop": {
      const componentId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      if (!componentId || !opts.name) { console.error("Usage: lens-figma component.edit-prop <component-id> --name=PropName [--defaultValue=...]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("edit-component-property", { componentId, name: opts.name, defaultValue: opts.defaultValue });
    }
    case "component.delete-prop": {
      const componentId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const name = cleanRest.find((a) => a.startsWith("--name="))?.split("=")[1] || cleanRest.filter((a) => !a.startsWith("--") && !/^\d+:\d+$/.test(a)).join(" ");
      if (!componentId || !name) { console.error("Usage: lens-figma component.delete-prop <component-id> --name=PropName"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("delete-component-property", { componentId, name });
    }
    case "path.get": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma path.get <node-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("path-get", { id });
    }
    case "path.set": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const pathData = cleanRest.find((a) => a.startsWith("M") || a.startsWith("m"));
      const windingRule = cleanRest.find((a) => a.startsWith("--windingRule="))?.split("=")[1];
      if (!id || !pathData) { console.error("Usage: lens-figma path.set <node-id> <svg-path-data> [--windingRule=NONZERO|EVENODD]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("path-set", { id, path: pathData, windingRule });
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_EXPORT_ANALYSIS_COMMANDS,
  canHandleFigmaExportAnalysisCommand,
  runFigmaExportAnalysisCommand,
};
