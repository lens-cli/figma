const FIGMA_MODIFY_COMMANDS = new Set([
  "set.fill",
  "set.stroke",
  "set.opacity",
  "set.text",
  "rename",
  "move",
  "resize",
  "delete",
  "clone",
  "duplicate",
  "group",
  "ungroup",
  "flatten",
  "select",
  "set.page",
  "set.parent",
  "component.create",
  "component.detach",
  "autolayout",
  "comments",
  "comments.list",
  "comments.add",
  "comment.add",
  "zoom",
  "eval",
  "set.radius",
  "set.image",
  "set.effect",
  "set.blend",
  "set.visible",
  "set.locked",
  "set.rotation",
  "set.text-resize",
  "set.font",
  "set.font-range",
  "set.text-props",
  "set.constraints",
  "set.layout",
  "set.layout-child",
  "set.min-max",
  "set.stroke-align",
  "set.instance-props",
  "set.component-refs",
  "replace",
  "boolean",
]);

function canHandleFigmaModifyCommand(sub) {
  return FIGMA_MODIFY_COMMANDS.has(sub);
}

async function runFigmaModifyCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { parseCreateOpts, cdpCommand },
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
      figmaSelection,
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
  } = ctx;

  switch (sub) {
    case "set.fill": {
      const [id, color] = cleanRest;
      if (!id || !color) { console.error("Usage: lens-figma set.fill <node-id> <hex-color>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaSetFill({ id, color });
    }
    case "set.stroke": {
      const [id, color] = cleanRest;
      const weight = cleanRest.find((a) => a.startsWith("--weight="))?.split("=")[1];
      if (!id || !color) { console.error("Usage: lens-figma set.stroke <node-id> <hex-color>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaSetStroke({ id, color, weight: weight ? parseFloat(weight) : undefined });
    }
    case "set.opacity": {
      const [id, value] = cleanRest;
      if (!id || !value) { console.error("Usage: lens-figma set.opacity <node-id> <0-100>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaSetOpacity({ id, value: parseFloat(value) });
    }
    case "set.text": {
      const id = cleanRest[0];
      const text = cleanRest.slice(1).filter((a) => !a.startsWith("--")).join(" ");
      if (!id || !text) { console.error("Usage: lens-figma set.text <node-id> <text>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaSetText({ id, text });
    }
    case "rename": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const name = cleanRest.filter((a) => !a.startsWith("-") && !/^\d+:\d+$/.test(a)).join(" ");
      if (!name) { console.error("Usage: lens-figma rename [node-id] <name>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaRename({ id, name });
    }
    case "move": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const nums = cleanRest.filter((a) => /^-?\d+$/.test(a));
      if (nums.length < 2) { console.error("Usage: lens-figma move [node-id] <dx> <dy>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaMove({ id, dx: parseInt(nums[0]), dy: parseInt(nums[1]) });
    }
    case "resize": {
      const [id, w, h] = cleanRest;
      if (!id || !w || !h) { console.error("Usage: lens-figma resize <node-id> <width> <height>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaResize({ id, width: parseFloat(w), height: parseFloat(h) });
    }
    case "delete": return figmaDelete({ id: cleanRest[0] });
    case "clone": {
      const id = cleanRest[0];
      if (!id) { console.error("Usage: lens-figma clone <node-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaClone({ id });
    }
    case "duplicate":
      return figmaClone({});
    case "group":
      return figmaGroup({ ids: cleanRest.filter((a) => /^\d+:\d+$/.test(a)), name: cleanRest.find((a) => a.startsWith("--name="))?.split("=")[1] });
    case "ungroup":
      return figmaUngroup({ id: cleanRest[0] });
    case "flatten":
      return figmaFlatten({ ids: cleanRest.filter((a) => /^\d+:\d+$/.test(a)) });
    case "select": {
      const name = cleanRest.filter((a) => !a.startsWith("-") && !/^\d+:\d+$/.test(a)).join(" ");
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (ids.length > 0) return figmaSelect({ ids });
      if (name) return figmaSelect({ name });
      return figmaSelection();
    }
    case "set.page":
      return figmaSetPage({ name: cleanRest.join(" ") });
    case "set.parent": {
      const [id, parentId] = cleanRest;
      if (!id || !parentId) { console.error("Usage: lens-figma set.parent <node-id> <parent-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set.parent", { id, parentId });
    }
    case "component.create": return figmaComponentCreate({ id: cleanRest[0] });
    case "component.detach": return figmaComponentDetach({ id: cleanRest[0] });
    case "autolayout": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const mode = cleanRest.find((a) => a === "HORIZONTAL" || a === "VERTICAL");
      const spacing = cleanRest.find((a) => a.startsWith("--spacing="))?.split("=")[1];
      const padding = cleanRest.find((a) => a.startsWith("--padding="))?.split("=")[1];
      return figmaAutoLayout({ id, mode: mode || "VERTICAL", spacing: spacing ? parseFloat(spacing) : undefined, padding: padding ? parseFloat(padding) : undefined });
    }
    case "comments":
    case "comments.list":
      return figmaCommentsList();
    case "comments.add":
    case "comment.add": {
      const message = cleanRest.filter((a) => !a.startsWith("-")).join(" ");
      if (!message) { console.error("Usage: lens-figma comment.add <message>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaCommentsAdd({ message });
    }
    case "zoom":
      return figmaZoomTo({ level: cleanRest[0] || "fit", id: cleanRest.find((a) => /^\d+:\d+$/.test(a)) });
    case "eval": {
      const code = cleanRest.join(" ");
      if (!code) { console.error("Usage: lens-figma eval <code>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return figmaEval(code);
    }
    case "set.radius": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const radius = cleanRest.find((a) => /^\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      const opts = parseCreateOpts(cleanRest);
      if (!radius && !opts.topLeft) { console.error("Usage: lens-figma set.radius <node-id> <radius> [--topLeft --topRight --bottomLeft --bottomRight]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-corner-radius", { id, radius: radius ? parseFloat(radius) : undefined, ...opts });
    }
    case "set.image": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const url = cleanRest.find((a) => a.startsWith("http"));
      const scaleMode = cleanRest.find((a) => a.startsWith("--scaleMode="))?.split("=")[1];
      if (!id || !url) { console.error("Usage: lens-figma set.image <node-id> <url> [--scaleMode=FILL|FIT|CROP|TILE]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-image-fill", { id, url, scaleMode });
    }
    case "set.effect": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      const colorStr = cleanRest.find((a) => a.startsWith("--color="))?.split("=")[1];
      if (colorStr) opts.color = colorStr;
      if (!id) { console.error("Usage: lens-figma set.effect <node-id> [--type=DROP_SHADOW|INNER_SHADOW|LAYER_BLUR|BACKGROUND_BLUR] [--radius --color --offset]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-effect", { id, ...opts });
    }
    case "set.blend": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const mode = cleanRest.find((a) => !a.startsWith("--") && !/^\d+:\d+$/.test(a));
      if (!id || !mode) { console.error("Usage: lens-figma set.blend <node-id> <PASS_THROUGH|MULTIPLY|SCREEN|...>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-blend-mode", { id, mode });
    }
    case "set.visible": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const visible = cleanRest.find((a) => a === "true" || a === "false");
      if (!id) { console.error("Usage: lens-figma set.visible <node-id> <true|false>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-visible", { id, visible: visible !== "false" });
    }
    case "set.locked": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const locked = cleanRest.find((a) => a === "true" || a === "false");
      if (!id) { console.error("Usage: lens-figma set.locked <node-id> <true|false>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-locked", { id, locked: locked !== "false" });
    }
    case "set.rotation": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const angle = cleanRest.find((a) => /^-?\d+(\.\d+)?$/.test(a) && !a.includes(":"));
      if (!id || angle === undefined) { console.error("Usage: lens-figma set.rotation <node-id> <angle>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-rotation", { id, angle: parseFloat(angle) });
    }
    case "set.text-resize": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const mode = cleanRest.find((a) => ["WIDTH_AND_HEIGHT", "HEIGHT", "NONE", "TRUNCATE"].includes(a));
      if (!id || !mode) { console.error("Usage: lens-figma set.text-resize <node-id> <WIDTH_AND_HEIGHT|HEIGHT|NONE|TRUNCATE>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-text-auto-resize", { id, mode });
    }
    case "set.font": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma set.font <node-id> [--fontFamily --fontStyle --fontSize]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-font", { id, ...parseCreateOpts(cleanRest) });
    }
    case "set.font-range": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      if (!id || !opts.start || !opts.end) { console.error("Usage: lens-figma set.font-range <node-id> --start=0 --end=5 [--family --style --size --color]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-font-range", { id, start: parseInt(opts.start), end: parseInt(opts.end), family: opts.family, style: opts.style, size: opts.size ? parseFloat(opts.size) : undefined, color: opts.color });
    }
    case "set.text-props": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma set.text-props <node-id> [--lineHeight --letterSpacing --textAlign --verticalAlign --maxLines --paragraphSpacing --textCase --textDecoration]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-text-properties", { id, ...parseCreateOpts(cleanRest) });
    }
    case "set.constraints": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma set.constraints <node-id> [--horizontal=MIN|CENTER|MAX|STRETCH|SCALE --vertical=...]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-constraints", { id, ...parseCreateOpts(cleanRest) });
    }
    case "set.layout": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const mode = cleanRest.find((a) => ["HORIZONTAL", "VERTICAL", "NONE"].includes(a));
      if (!id) { console.error("Usage: lens-figma set.layout <node-id> [HORIZONTAL|VERTICAL|NONE] [--wrap --clip --itemSpacing --padding --sizing]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-layout", { id, mode, ...parseCreateOpts(cleanRest) });
    }
    case "set.layout-child": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) { console.error("Usage: lens-figma set.layout-child <node-id> [--hSizing --vSizing --positioning --x --y]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-layout-child", { id, ...parseCreateOpts(cleanRest) });
    }
    case "set.min-max": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const opts = parseCreateOpts(cleanRest);
      if (!id) { console.error("Usage: lens-figma set.min-max <node-id> [--minW --maxW --minH --maxH]"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-min-max", { id, minW: opts.minW ? parseFloat(opts.minW) : undefined, maxW: opts.maxW ? parseFloat(opts.maxW) : undefined, minH: opts.minH ? parseFloat(opts.minH) : undefined, maxH: opts.maxH ? parseFloat(opts.maxH) : undefined });
    }
    case "set.stroke-align": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const align = cleanRest.find((a) => ["INSIDE", "OUTSIDE", "CENTER"].includes(a));
      if (!id || !align) { console.error("Usage: lens-figma set.stroke-align <node-id> <INSIDE|OUTSIDE|CENTER>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-stroke-align", { id, align });
    }
    case "set.instance-props": {
      const instanceId = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const propsStr = cleanRest.find((a) => a.startsWith("--props="))?.split("=").slice(1).join("=");
      if (!instanceId || !propsStr) { console.error("Usage: lens-figma set.instance-props <instance-id> --props='{\"key\":\"value\"}'"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-instance-properties", { instanceId, properties: JSON.parse(propsStr) });
    }
    case "set.component-refs": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      const refsStr = cleanRest.find((a) => a.startsWith("--refs="))?.split("=").slice(1).join("=");
      if (!id || !refsStr) { console.error("Usage: lens-figma set.component-refs <node-id> --refs='{\"key\":\"value\"}'"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("set-node-component-property-refs", { id, refs: JSON.parse(refsStr) });
    }
    case "replace": {
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (ids.length < 2) { console.error("Usage: lens-figma replace <target-id> <source-id>"); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("replace-node-with", { targetId: ids[0], sourceId: ids[1] });
    }
    case "boolean": {
      const operation = cleanRest.find((a) => ["union", "subtract", "intersect", "exclude"].includes(a.toLowerCase()));
      const ids = cleanRest.filter((a) => /^\d+:\d+$/.test(a));
      if (!operation || ids.length < 2) { console.error("Usage: lens-figma boolean <union|subtract|intersect|exclude> <id1> <id2> ..."); process.stderr.write("Run: lens-figma help (list all commands)\n"); process.exit(1); }
      return cdpCommand("boolean-operation", { ids, operation: operation.toUpperCase() });
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_MODIFY_COMMANDS,
  canHandleFigmaModifyCommand,
  runFigmaModifyCommand,
};
