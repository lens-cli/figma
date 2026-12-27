
const { comparePngBuffers, formatMetric } = require("../diff/pixels.cjs");

const FIGMA_DIFF_COMMANDS = new Set([
  "diff.preview",
  "diff.patch",
  "diff.apply",
  "diff.pixels",
  "diff.code",
  "lint.run",
  "lint.rules",
  "path.move",
  "path.scale",
  "path.flip",
]);

function canHandleFigmaDiffCommand(sub) {
  return FIGMA_DIFF_COMMANDS.has(sub);
}

async function runFigmaDiffCommand(ctx) {
  const {
    sub,
    cleanRest,
    json,
    runtime: { fs, path, os, cdpCommand },
    analysisOps: {
      serializeNode,
      flattenTree,
      createTreeDiff,
      parsePatch,
      applyPatchEntry,
      figmaNodeToJsx,
      myersDiff,
      formatUnifiedDiff,
      figmaPathTransform,
      figmaLintRun,
      lintCore,
    },
  } = ctx;

  switch (sub) {
    case "path.move": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const nums = cleanRest.filter((a) => /^-?\d+(\.\d+)?$/.test(a));
      if (!id || nums.length < 2) {
        console.error("Usage: lens-figma path.move <vector-id> <tx> <ty>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return figmaPathTransform(id, { tx: parseFloat(nums[0]), ty: parseFloat(nums[1]) });
    }
    case "path.scale": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const factor = cleanRest.find((a) => /^-?\d+(\.\d+)?$/.test(a) && !/^\d+:\d+$/.test(a));
      if (!id || !factor) {
        console.error("Usage: lens-figma path.scale <vector-id> <factor>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const value = parseFloat(factor);
      return figmaPathTransform(id, { sx: value, sy: value });
    }
    case "path.flip": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const axis = cleanRest.find((a) => a === "x" || a === "y");
      if (!id || !axis) {
        console.error("Usage: lens-figma path.flip <vector-id> <x|y>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return figmaPathTransform(id, { flipX: axis === "x", flipY: axis === "y" });
    }
    case "lint.run": {
      const rootId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const preset = cleanRest.find((a) => a.startsWith("--preset="))?.split("=")[1] || "recommended";
      const report = await figmaLintRun(rootId, preset);
      if (json) return report;
      const lines = [`Lint: ${report.total} issues (${report.errors} errors, ${report.warnings} warnings, ${report.info} info) [${report.preset}]`, ""];
      for (const issue of report.issues) {
        const icon = issue.severity === "error" ? "ERR" : issue.severity === "warning" ? "WRN" : "INF";
        lines.push(`  ${icon}  ${issue.ruleId}: ${issue.message}`);
        lines.push(`       ${issue.nodePath} (${issue.nodeId})`);
      }
      return lines.join("\n");
    }
    case "lint.rules": {
      const lines = ["Available lint rules:", ""];
      for (const rule of lintCore.LINT_RULES || []) {
        lines.push(`  ${rule.id.padEnd(26)} [${rule.cat}] ${rule.match ? `(${rule.match.join(",")})` : "(all)"}`);
      }
      if (lines.length === 2) lines.push("  (rules exported internally via lint core presets)");
      lines.push("", "Presets: recommended, strict, accessibility, design-system");
      return lines.join("\n");
    }
    case "diff.preview": {
      const nodeId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const propsArg = cleanRest.find((a) => a.startsWith("--props="));
      if (!nodeId || !propsArg) {
        console.error("Usage: lens-figma diff.preview <node-id> --props='{\"opacity\":0.5}'");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const newProps = JSON.parse(propsArg.split("=").slice(1).join("="));
      const raw = await cdpCommand("lint-tree", { rootId: nodeId }, 120000);
      const nodeInfo = typeof raw === "string" ? JSON.parse(raw) : raw;
      const oldSerialized = serializeNode(nodeInfo);
      const modified = { ...nodeInfo, ...newProps };
      const newSerialized = serializeNode(modified);
      return formatUnifiedDiff(`a/${nodeInfo.name || nodeId}`, `b/${nodeInfo.name || nodeId}`, myersDiff(oldSerialized.split("\n"), newSerialized.split("\n"))) || "(no changes)";
    }
    case "diff.patch": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (ids.length < 2) {
        console.error("Usage: lens-figma diff.patch <from-id> <to-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const [fromId, toId] = ids;
      const fromRaw = await cdpCommand("lint-tree", { rootId: fromId }, 120000);
      const toRaw = await cdpCommand("lint-tree", { rootId: toId }, 120000);
      const fromTree = typeof fromRaw === "string" ? JSON.parse(fromRaw) : fromRaw;
      const toTree = typeof toRaw === "string" ? JSON.parse(toRaw) : toRaw;
      const diff = createTreeDiff(flattenTree(fromTree), flattenTree(toTree), fromId, toId);
      const outFile = cleanRest.find((a) => a.startsWith("--out="))?.split("=")[1];
      if (outFile) {
        fs.writeFileSync(outFile, diff);
        return `Patch written to ${outFile}`;
      }
      return diff || "(no differences)";
    }
    case "diff.apply": {
      const patchFile = cleanRest.find((a) => !a.startsWith("-"));
      const dryRun = cleanRest.includes("--dry-run");
      const patchStr = patchFile ? fs.readFileSync(patchFile, "utf-8") : fs.readFileSync(0, "utf-8");
      const entries = parsePatch(patchStr);
      const results = [];
      for (const entry of entries) {
        if (dryRun) results.push({ path: entry.fromPath || entry.toPath, status: "dry-run", changes: entry.changes });
        else results.push({ path: entry.fromPath || entry.toPath, nodeId: entry.nodeId, status: await applyPatchEntry(entry) });
      }
      return results;
    }
    case "diff.pixels": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (ids.length < 2) {
        console.error("Usage: lens-figma diff.pixels <id1> <id2> [--out=diff.png]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const [id1, id2] = ids;
      const scale = cleanRest.find((a) => a.startsWith("--scale="))?.split("=")[1] || "2";
      const outFile = cleanRest.find((a) => a.startsWith("--out="))?.split("=")[1] || path.join(os.tmpdir(), "lens-figma-diff.png");
      const exp1 = await cdpCommand("export-node", { id: id1, format: "PNG", scale: parseFloat(scale) });
      const exp2 = await cdpCommand("export-node", { id: id2, format: "PNG", scale: parseFloat(scale) });
      const tmp1 = path.join(os.tmpdir(), `lens-diff-a-${Date.now()}.png`);
      const tmp2 = path.join(os.tmpdir(), `lens-diff-b-${Date.now()}.png`);
      fs.writeFileSync(tmp1, Buffer.from(exp1.base64 || exp1.data || exp1, "base64"));
      fs.writeFileSync(tmp2, Buffer.from(exp2.base64 || exp2.data || exp2, "base64"));
      try {
        const metric = cleanRest.find((a) => a.startsWith("--metric="))?.split("=")[1] || "AE";
        const result = comparePngBuffers(fs.readFileSync(tmp1), fs.readFileSync(tmp2));
        fs.writeFileSync(outFile, result.png);
        return `Diff saved to ${outFile}\n${formatMetric(result, metric)}`;
      } finally {
        try { fs.unlinkSync(tmp1); } catch {}
        try { fs.unlinkSync(tmp2); } catch {}
      }
    }
    case "diff.code": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (ids.length < 2) {
        console.error("Usage: lens-figma diff.code <id1> <id2>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const [id1, id2] = ids;
      const raw1 = await cdpCommand("lint-tree", { rootId: id1 }, 120000);
      const raw2 = await cdpCommand("lint-tree", { rootId: id2 }, 120000);
      const tree1 = typeof raw1 === "string" ? JSON.parse(raw1) : raw1;
      const tree2 = typeof raw2 === "string" ? JSON.parse(raw2) : raw2;
      const diff = formatUnifiedDiff(`a/${tree1.name || id1}.jsx`, `b/${tree2.name || id2}.jsx`, myersDiff(figmaNodeToJsx(tree1).split("\n"), figmaNodeToJsx(tree2).split("\n")));
      const outFile = cleanRest.find((a) => a.startsWith("--out="))?.split("=")[1];
      if (outFile) {
        fs.writeFileSync(outFile, diff);
        return `JSX diff written to ${outFile}`;
      }
      return diff || "(identical JSX)";
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_DIFF_COMMANDS,
  canHandleFigmaDiffCommand,
  runFigmaDiffCommand,
};
