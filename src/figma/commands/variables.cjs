const FIGMA_VARIABLE_COMMANDS = new Set([
  "variable.get",
  "variable.find",
  "variable.create",
  "variable.set",
  "variable.delete",
  "variable.bind",
  "collection.list",
  "collection.get",
  "collection.create",
  "collection.delete",
]);

function canHandleFigmaVariablesCommand(sub) {
  return FIGMA_VARIABLE_COMMANDS.has(sub);
}

async function runFigmaVariablesCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { parseCreateOpts, cdpCommand },
  } = ctx;

  switch (sub) {
    case "variable.get": {
      const id = cleanRest[0];
      if (!id) {
        console.error("Usage: lens-figma variable.get <variable-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("get-variable", { id });
    }
    case "variable.find": {
      const query = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const type = cleanRest.find((a) => a.startsWith("--type="))?.split("=")[1];
      const limit = cleanRest.find((a) => a.startsWith("--limit="))?.split("=")[1];
      return cdpCommand("find-variables", { query, type, limit: limit ? parseInt(limit) : undefined });
    }
    case "variable.create": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      if (!name || !opts.collectionId || !opts.type) {
        console.error("Usage: lens-figma variable.create <name> --collectionId=id --type=COLOR|FLOAT|STRING|BOOLEAN [--value=...]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-variable", { name, collectionId: opts.collectionId, type: opts.type, value: opts.value });
    }
    case "variable.set": {
      const id = cleanRest.find((a) => !a.startsWith("--"));
      const opts = parseCreateOpts(cleanRest);
      if (!id || !opts.modeId || opts.value === undefined) {
        console.error("Usage: lens-figma variable.set <variable-id> --modeId=id --value=...");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("set-variable-value", { id, modeId: opts.modeId, value: opts.value });
    }
    case "variable.delete": {
      const id = cleanRest[0];
      if (!id) {
        console.error("Usage: lens-figma variable.delete <variable-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("delete-variable", { id });
    }
    case "variable.bind": {
      const nodeId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      if (!nodeId || !opts.field || !opts.variableId) {
        console.error("Usage: lens-figma variable.bind <node-id> --field=fills --variableId=id [--paintIndex=0]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      if (opts.field === "fills" || opts.field === "fill") {
        return cdpCommand("bind-fill-variable", { nodeId, variableId: opts.variableId, paintIndex: opts.paintIndex ? parseInt(opts.paintIndex) : undefined });
      }
      if (opts.field === "strokes" || opts.field === "stroke") {
        return cdpCommand("bind-stroke-variable", { nodeId, variableId: opts.variableId, paintIndex: opts.paintIndex ? parseInt(opts.paintIndex) : undefined });
      }
      return cdpCommand("bind-variable", { nodeId, field: opts.field, variableId: opts.variableId });
    }
    case "collection.list":
      return cdpCommand("get-variable-collections");
    case "collection.get": {
      const id = cleanRest[0];
      if (!id) {
        console.error("Usage: lens-figma collection.get <collection-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("get-variable-collection", { id });
    }
    case "collection.create": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      if (!name) {
        console.error("Usage: lens-figma collection.create <name>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-variable-collection", { name });
    }
    case "collection.delete": {
      const id = cleanRest[0];
      if (!id) {
        console.error("Usage: lens-figma collection.delete <collection-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("delete-variable-collection", { id });
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_VARIABLE_COMMANDS,
  canHandleFigmaVariablesCommand,
  runFigmaVariablesCommand,
};
