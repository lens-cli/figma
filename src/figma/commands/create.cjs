const FIGMA_CREATE_COMMANDS = new Set([
  "create.rect",
  "create.frame",
  "create.text",
  "create.ellipse",
  "create.line",
  "create.polygon",
  "create.star",
  "create.vector",
  "create.section",
  "create.slice",
  "create.component",
  "create.instance",
  "create.page",
  "style.create-paint",
  "style.create-text",
  "style.create-effect",
  "import.svg",
  "combine-variants",
]);

function canHandleFigmaCreateCommand(sub) {
  return FIGMA_CREATE_COMMANDS.has(sub);
}

async function runFigmaCreateCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { parseCreateOpts, cdpCommand, fs },
    createOps: { figmaCreate },
  } = ctx;

  switch (sub) {
    case "create.rect":
      return figmaCreate("rect", parseCreateOpts(cleanRest));
    case "create.frame":
      return figmaCreate("frame", parseCreateOpts(cleanRest));
    case "create.text": {
      const text = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      return figmaCreate("text", { ...parseCreateOpts(cleanRest), text });
    }
    case "create.ellipse":
      return figmaCreate("ellipse", parseCreateOpts(cleanRest));
    case "create.line": {
      const opts = parseCreateOpts(cleanRest);
      const length = cleanRest.find((a) => /^\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      return cdpCommand("create-line", { ...opts, length: length ? parseFloat(length) : opts.length });
    }
    case "create.polygon": {
      const opts = parseCreateOpts(cleanRest);
      const size = cleanRest.find((a) => /^\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      return cdpCommand("create-polygon", { ...opts, size: size ? parseFloat(size) : opts.size });
    }
    case "create.star": {
      const opts = parseCreateOpts(cleanRest);
      const size = cleanRest.find((a) => /^\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      return cdpCommand("create-star", { ...opts, size: size ? parseFloat(size) : opts.size });
    }
    case "create.vector": {
      const opts = parseCreateOpts(cleanRest);
      const path = cleanRest.find((a) => a.startsWith("M") || a.startsWith("m"));
      return cdpCommand("create-vector", { ...opts, path: path || opts.path });
    }
    case "create.section": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      return cdpCommand("create-section", { ...opts, name: name || opts.name });
    }
    case "create.slice": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      return cdpCommand("create-slice", { ...opts, name: name || opts.name });
    }
    case "create.component": {
      const opts = parseCreateOpts(cleanRest);
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      return cdpCommand("create-component", { ...opts, name: name || opts.name });
    }
    case "create.instance": {
      const componentId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!componentId) {
        console.error("Usage: lens-figma create.instance <component-id> [--x --y --parentId]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-instance", { componentId, ...parseCreateOpts(cleanRest) });
    }
    case "create.page": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      if (!name) {
        console.error("Usage: lens-figma create.page <name>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-page", { name });
    }
    case "style.create-paint": {
      const name = cleanRest.filter((a) => !a.startsWith("--") && !/^#?[0-9a-fA-F]{6}$/.test(a)).join(" ");
      const color = cleanRest.find((a) => /^#?[0-9a-fA-F]{6}$/.test(a));
      if (!name || !color) {
        console.error("Usage: lens-figma style.create-paint <name> <hex-color>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-paint-style", { name, color });
    }
    case "style.create-text": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      if (!name) {
        console.error("Usage: lens-figma style.create-text <name> [--fontFamily --fontSize --fontStyle]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-text-style", { name, ...opts });
    }
    case "style.create-effect": {
      const name = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      if (!name) {
        console.error("Usage: lens-figma style.create-effect <name> [--type --radius --color]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("create-effect-style", { name, ...opts });
    }
    case "import.svg": {
      const svgArg = cleanRest.filter((a) => !a.startsWith("--")).join(" ");
      const opts = parseCreateOpts(cleanRest);
      let svg = svgArg;
      if (svgArg && !svgArg.startsWith("<") && fs.existsSync(svgArg)) svg = fs.readFileSync(svgArg, "utf8");
      if (!svg) {
        console.error("Usage: lens-figma import.svg <svg-string-or-file> [--x --y --name --parentId]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("import-svg", { svg, ...opts });
    }
    case "combine-variants": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      const name = cleanRest.find((a) => a.startsWith("--name="))?.split("=")[1];
      if (ids.length < 2) {
        console.error("Usage: lens-figma combine-variants <id1> <id2> ... [--name=SetName]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("combine-as-variants", { ids, name });
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_CREATE_COMMANDS,
  canHandleFigmaCreateCommand,
  runFigmaCreateCommand,
};
