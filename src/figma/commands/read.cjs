const FIGMA_READ_COMMANDS = new Set([
  "status",
  "tree",
  "selection",
  "inspect",
  "components",
  "styles",
  "variables",
  "pages",
  "ancestors",
  "children",
  "bindings",
  "bounds",
  "find-at",
  "viewport",
  "page.bounds",
  "fonts",
  "fonts.used",
  "all-components",
  "find-page",
  "query",
  "find",
  "screenshot",
]);

function canHandleFigmaReadCommand(sub) {
  return FIGMA_READ_COMMANDS.has(sub);
}

async function runFigmaReadCommand(ctx) {
  const {
    sub,
    rest,
    cleanRest,
    runtime: { cdpCommand },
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
  } = ctx;

  switch (sub) {
    case "status":
      return figmaStatus();
    case "tree": {
      const depth = parseInt(cleanRest.find((a) => /^\d+$/.test(a)) || "3");
      const all = rest.includes("--all");
      const limitFlag = rest.find((a) => a.startsWith("--limit="));
      const limit = limitFlag ? parseInt(limitFlag.split("=")[1]) : undefined;
      return figmaTree({ depth, all, limit });
    }
    case "selection":
      return figmaSelection();
    case "inspect":
      return figmaInspect(cleanRest[0]);
    case "components":
      return figmaComponents();
    case "styles":
      return figmaStyles();
    case "variables":
      return figmaVariables();
    case "pages":
      return figmaPages();
    case "ancestors": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const depth = cleanRest.find((a) => /^\d+$/.test(a) && !/^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma ancestors <node-id> [depth]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("get-ancestors", { id, depth: depth ? parseInt(depth) : undefined });
    }
    case "children": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const depth = cleanRest.find((a) => /^\d+$/.test(a) && !/^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma children <node-id> [depth]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("get-children", { id, depth: depth ? parseInt(depth) : undefined });
    }
    case "bindings": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma bindings <node-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("get-node-bindings", { id });
    }
    case "bounds": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma bounds <node-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("node-bounds", { id });
    }
    case "find-at": {
      const parentId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const nums = cleanRest.filter((a) => /^-?\d+(\.\d+)?$/.test(a));
      if (!parentId || nums.length < 2) {
        console.error("Usage: lens-figma find-at <parent-id> <x> <y>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("find-node-at-point", { parentId, x: parseFloat(nums[0]), y: parseFloat(nums[1]) });
    }
    case "viewport":
      return cdpCommand("get-viewport");
    case "page.bounds":
      return cdpCommand("get-page-bounds");
    case "fonts":
      return cdpCommand("list-fonts", {}, 120000);
    case "fonts.used":
      return cdpCommand("get-fonts", {}, 120000);
    case "all-components": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const page = cleanRest.find((a) => a.startsWith("--page="))?.split("=")[1];
      const limit = cleanRest.find((a) => a.startsWith("--limit="))?.split("=")[1];
      return cdpCommand("get-all-components", { name: name || undefined, page, limit: limit ? parseInt(limit) : undefined });
    }
    case "find-page": {
      const name = cleanRest.join(" ");
      if (!name) {
        console.error("Usage: lens-figma find-page <name>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("find-page", { name });
    }
    case "query": {
      const selector = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const rootId = cleanRest.find((a) => a.startsWith("--root="))?.split("=")[1];
      const select = cleanRest.find((a) => a.startsWith("--select="))?.split("=")[1]?.split(",");
      const limit = cleanRest.find((a) => a.startsWith("--limit="))?.split("=")[1];
      if (!selector) {
        console.error("Usage: lens-figma query <selector> [--root=id] [--select=fields] [--limit=n]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("query", { selector, rootId, select, limit: limit ? parseInt(limit) : undefined });
    }
    case "find": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const type = cleanRest.find((a) => a.startsWith("--type="))?.split("=")[1];
      return figmaFind({ name, type });
    }
    case "screenshot":
      return figmaScreenshot({ nodeId: cleanRest[0] });
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_READ_COMMANDS,
  canHandleFigmaReadCommand,
  runFigmaReadCommand,
};
