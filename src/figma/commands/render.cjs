const FIGMA_RENDER_COMMANDS = new Set(["export.jsx", "export.stories", "render", "batch"]);

function canHandleFigmaRenderCommand(sub) {
  return FIGMA_RENDER_COMMANDS.has(sub);
}

async function runFigmaRenderCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { fs, path },
    renderOps: { figmaExportJsx, figmaExportStories, figmaRender, figmaBatch },
  } = ctx;

  switch (sub) {
    case "export.jsx": {
      const nodeId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const outFile = cleanRest.find((a) => a.startsWith("--out="))?.split("=")[1];
      if (!nodeId) {
        console.error("Usage: lens-figma export.jsx <node-id> [--out=file.jsx]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const jsx = await figmaExportJsx(nodeId);
      if (outFile) {
        fs.writeFileSync(outFile, jsx);
        return `Written to ${outFile}`;
      }
      return jsx;
    }
    case "export.stories": {
      const outDir = cleanRest.find((a) => a.startsWith("--out="))?.split("=")[1] || ".";
      const files = await figmaExportStories();
      for (const file of files) {
        const fullPath = path.join(outDir, file.path);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, file.content);
      }
      return `Exported ${files.length} files to ${outDir}:\n${files.map((f) => `  ${f.path}`).join("\n")}`;
    }
    case "render": {
      let jsx = "";
      const fileArg = cleanRest.find((a) => a.startsWith("--file="));
      const parentArg = cleanRest.find((a) => a.startsWith("--parent="))?.split("=")[1];
      const xArg = cleanRest.find((a) => a.startsWith("--x="))?.split("=")[1];
      const yArg = cleanRest.find((a) => a.startsWith("--y="))?.split("=")[1];
      if (fileArg) jsx = fs.readFileSync(fileArg.split("=")[1], "utf-8");
      else if (cleanRest[0] && !cleanRest[0].startsWith("-")) jsx = cleanRest.join(" ");
      else jsx = fs.readFileSync(0, "utf-8");
      return figmaRender(jsx, {
        parentId: parentArg,
        x: xArg ? parseFloat(xArg) : undefined,
        y: yArg ? parseFloat(yArg) : undefined,
      });
    }
    case "batch": {
      let input = "";
      const fileArg = cleanRest.find((a) => a.startsWith("--file="));
      if (fileArg) input = fs.readFileSync(fileArg.split("=")[1], "utf-8");
      else if (cleanRest[0] && !cleanRest[0].startsWith("-")) input = cleanRest[0];
      else input = fs.readFileSync(0, "utf-8");
      const commands = JSON.parse(input);
      if (!Array.isArray(commands)) {
        console.error("Batch input must be a JSON array of {command, args, ref?}");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return figmaBatch(commands);
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_RENDER_COMMANDS,
  canHandleFigmaRenderCommand,
  runFigmaRenderCommand,
};
