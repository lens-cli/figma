function createLintCore(deps = {}) {
  const cdpCommand = deps.cdpCommand;
  const rgbToHex = deps.rgbToHex;

  function linearize(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function luminance(r, g, b) { return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b); }
  function contrastRatio(l1, l2) { const lighter = Math.max(l1, l2), darker = Math.min(l1, l2); return (lighter + 0.05) / (darker + 0.05); }

  function getSolidFill(node) {
    if (!node || !node.fills || !Array.isArray(node.fills)) return null;
    const f = node.fills.find((f) => f.type === "SOLID" && f.visible !== false);
    return f ? f.color : null;
  }

  function getBackgroundColor(node) {
    let current = node.parent || node._parent;
    while (current) {
      const fill = getSolidFill(current);
      if (fill) {
        const opacity = current.fills?.[0]?.opacity ?? 1;
        if (opacity < 1) return { r: fill.r * opacity + 1 * (1 - opacity), g: fill.g * opacity + 1 * (1 - opacity), b: fill.b * opacity + 1 * (1 - opacity) };
        return fill;
      }
      current = current.parent || current._parent;
    }
    return { r: 1, g: 1, b: 1 };
  }

  const DEFAULT_NAMES = /^(Frame|Rectangle|Ellipse|Group|Text|Line|Vector|Star|Polygon|Section|Component|Instance|Image|Slice|Stamp|Highlight)\s*\d*$/;
  const INTERACTIVE_NAMES = /button|btn|link|icon|checkbox|radio|toggle|switch|tab|chip|tag|badge|menu-item|select|dropdown/i;
  const COMPONENT_NAMES = /button|card|modal|nav|header|footer|sidebar|menu|tab|dialog|tooltip|popover|dropdown|input|select|badge|chip|avatar|alert|toast|banner/i;
  const SPACING_SCALE = [0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128];
  const RADIUS_SCALE = [0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 9999];

  const LINT_RULES = [
    { id: "no-hardcoded-colors", cat: "design-tokens", match: ["RECTANGLE","ELLIPSE","FRAME","TEXT","VECTOR","LINE","POLYGON","STAR","COMPONENT","INSTANCE"], check(n) { const f = getSolidFill(n); if (f && !n.boundVariables?.fills) return `Hardcoded fill color ${rgbToHex(f.r, f.g, f.b)} — use a variable`; } },
    { id: "no-default-names", cat: "naming", check(n) { if (n.name && DEFAULT_NAMES.test(n.name) && (n.width > 24 || n.height > 24)) return `Default layer name "${n.name}" — rename to something meaningful`; } },
    { id: "prefer-auto-layout", cat: "layout", match: ["FRAME","COMPONENT"], check(n) { if (n.layoutMode && n.layoutMode !== "NONE") return; const children = n.children || []; if (children.length < 2) return; for (let i = 0; i < children.length; i++) { for (let j = i + 1; j < children.length; j++) { const a = children[i], b = children[j]; if (a.x < b.x + (b.width||0) && a.x + (a.width||0) > b.x && a.y < b.y + (b.height||0) && a.y + (a.height||0) > b.y) return; } } return `Frame has ${children.length} non-overlapping children but no auto-layout`; } },
    { id: "consistent-spacing", cat: "layout", match: ["FRAME","COMPONENT"], check(n) { if (!n.layoutMode || n.layoutMode === "NONE") return; const issues = []; if (n.itemSpacing && !SPACING_SCALE.includes(n.itemSpacing)) issues.push(`gap ${n.itemSpacing} not on 8pt scale`); for (const key of ["paddingTop","paddingRight","paddingBottom","paddingLeft"]) { if (n[key] && !SPACING_SCALE.includes(n[key])) issues.push(`${key} ${n[key]} not on 8pt scale`); } if (issues.length) return issues.join("; "); } },
    { id: "consistent-radius", cat: "design-tokens", match: ["RECTANGLE","FRAME","COMPONENT","INSTANCE"], check(n) { if (n.cornerRadius && n.cornerRadius > 0 && !RADIUS_SCALE.includes(n.cornerRadius)) return `Corner radius ${n.cornerRadius} not on standard scale`; } },
    { id: "color-contrast", cat: "accessibility", match: ["TEXT"], severity: "error", check(n) { const textFill = getSolidFill(n); if (!textFill) return; const bg = getBackgroundColor(n); const textL = luminance(textFill.r, textFill.g, textFill.b); const bgL = luminance(bg.r, bg.g, bg.b); const ratio = contrastRatio(textL, bgL); const isLarge = (n.fontSize || 14) >= 18; const minRatio = isLarge ? 3 : 4.5; if (ratio < minRatio) return `Contrast ratio ${ratio.toFixed(2)}:1 below WCAG AA minimum ${minRatio}:1 (${isLarge ? "large" : "normal"} text)`; } },
    { id: "touch-target-size", cat: "accessibility", match: ["FRAME","COMPONENT","INSTANCE","RECTANGLE","ELLIPSE"], check(n) { if (n.name && INTERACTIVE_NAMES.test(n.name) && ((n.width && n.width < 44) || (n.height && n.height < 44))) return `Touch target ${Math.round(n.width)}×${Math.round(n.height)} below 44×44 minimum`; } },
    { id: "text-style-required", cat: "typography", match: ["TEXT"], check(n) { if (n.characters && n.characters.length > 2 && !n.textStyleId) return "Text has no shared text style"; } },
    { id: "min-text-size", cat: "accessibility", match: ["TEXT"], check(n) { if (n.fontSize && n.fontSize < 12) return `Font size ${n.fontSize}px below 12px minimum`; } },
    { id: "no-hidden-layers", cat: "structure", check(n) { if (n.visible === false) { let parent = n.parent || n._parent; while (parent) { if (parent.type === "COMPONENT" || parent.type === "COMPONENT_SET") return; parent = parent.parent || parent._parent; } return "Hidden layer — consider removing if unused"; } } },
    { id: "no-deeply-nested", cat: "structure", check(n) { let depth = 0, p = n.parent || n._parent; while (p) { depth++; p = p.parent || p._parent; } if (depth > 6) return `Nested ${depth} levels deep (max 6) — flatten hierarchy`; } },
    { id: "no-empty-frames", cat: "structure", match: ["FRAME"], check(n) { if (n.children && n.children.length > 0) return; if (n.name && /spacer/i.test(n.name)) return; if ((n.width && n.width <= 1) || (n.height && n.height <= 1)) return; const hasFill = n.fills && Array.isArray(n.fills) && n.fills.some((f) => f.type === "SOLID" && f.visible !== false); if (hasFill) return; return "Empty frame with no fill — remove or add content"; } },
    { id: "pixel-perfect", cat: "layout", check(n) { const issues = []; if (n.x !== undefined && Math.abs(n.x - Math.round(n.x)) > 0.01) issues.push(`x=${n.x}`); if (n.y !== undefined && Math.abs(n.y - Math.round(n.y)) > 0.01) issues.push(`y=${n.y}`); if (n.width !== undefined && Math.abs(n.width - Math.round(n.width)) > 0.01) issues.push(`w=${n.width}`); if (n.height !== undefined && Math.abs(n.height - Math.round(n.height)) > 0.01) issues.push(`h=${n.height}`); if (issues.length) return `Subpixel values: ${issues.join(", ")}`; } },
    { id: "no-groups", cat: "structure", match: ["GROUP"], check() { return "Use a Frame with auto-layout instead of a Group"; } },
    { id: "effect-style-required", cat: "design-tokens", check(n) { if (n.effects && Array.isArray(n.effects) && n.effects.some((e) => e.visible !== false)) { if (!n.effectStyleId) return "Effect has no shared effect style"; } } },
    { id: "no-mixed-styles", cat: "typography", match: ["TEXT"], check(n) { if (n.characters && n.characters.length > 0 && n.fontSize === undefined) return "Text layer has mixed font styles — split into separate text layers"; } },
    { id: "no-detached-instances", cat: "components", match: ["FRAME"], check(n) { if (n.type !== "FRAME") return; if (!n.name || !COMPONENT_NAMES.test(n.name)) return; if (!n.children || n.children.length === 0) return; if (!n.layoutMode || n.layoutMode === "NONE") return; return `Frame "${n.name}" looks like a detached component — consider creating a component`; } },
  ];

  const LINT_PRESETS = {
    recommended: {
      "no-hardcoded-colors": "warning", "no-default-names": "info", "prefer-auto-layout": "info",
      "consistent-spacing": "warning", "consistent-radius": "info", "color-contrast": "error",
      "touch-target-size": "warning", "text-style-required": "info", "min-text-size": "warning",
      "no-hidden-layers": "info", "no-deeply-nested": "warning", "no-empty-frames": "info",
      "pixel-perfect": "info", "no-groups": "info", "effect-style-required": "info",
      "no-mixed-styles": "warning", "no-detached-instances": "off",
    },
    strict: {
      "no-hardcoded-colors": "error", "no-default-names": "warning", "prefer-auto-layout": "warning",
      "consistent-spacing": "error", "consistent-radius": "warning", "color-contrast": "error",
      "touch-target-size": "error", "text-style-required": "warning", "min-text-size": "error",
      "no-hidden-layers": "warning", "no-deeply-nested": "error", "no-empty-frames": "warning",
      "pixel-perfect": "warning", "no-groups": "warning", "effect-style-required": "warning",
      "no-mixed-styles": "error", "no-detached-instances": "warning",
    },
    accessibility: {
      "color-contrast": "error", "touch-target-size": "error", "min-text-size": "error",
    },
    "design-system": Object.fromEntries(LINT_RULES.map((r) => [r.id, "error"])),
  };

  function annotateParents(node, parent) {
    if (!node) return;
    node._parent = parent || null;
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) annotateParents(child, node);
    }
  }

  function collectAllNodes(node, path = []) {
    const results = [];
    if (!node) return results;
    const nodePath = [...path, node.name || node.type];
    results.push({ node, path: nodePath });
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) results.push(...collectAllNodes(child, nodePath));
    }
    return results;
  }

  async function figmaLintRun(rootId, presetName = "recommended") {
    const raw = await cdpCommand("lint-tree", { rootId }, 120000);
    if (!raw) throw new Error("Node not found");
    const tree = typeof raw === "string" ? JSON.parse(raw) : raw;

    annotateParents(tree, null);
    const allNodes = collectAllNodes(tree);
    const preset = LINT_PRESETS[presetName] || LINT_PRESETS.recommended;
    const issues = [];

    for (const { node, path } of allNodes) {
      for (const rule of LINT_RULES) {
        const severity = preset[rule.id] || rule.severity || "warning";
        if (severity === "off") continue;
        if (rule.match && !rule.match.includes(node.type)) continue;

        const message = rule.check(node);
        if (message) {
          issues.push({
            ruleId: rule.id,
            severity,
            category: rule.cat,
            message,
            nodeId: node.id,
            nodeName: node.name || node.type,
            nodePath: path.join("/"),
          });
        }
      }
    }

    return {
      total: issues.length,
      errors: issues.filter((i) => i.severity === "error").length,
      warnings: issues.filter((i) => i.severity === "warning").length,
      info: issues.filter((i) => i.severity === "info").length,
      preset: presetName,
      issues,
    };
  }

  return { figmaLintRun, LINT_PRESETS, LINT_RULES };
}

module.exports = { createLintCore };
