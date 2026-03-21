function createJsxExport(deps = {}) {
  const cdpCommand = deps.cdpCommand;
  const rgbToHex = deps.rgbToHex;

  function figmaNodeToJsx(node, indent = 0) {
    if (!node || node.visible === false) return "";
    const pad = "  ".repeat(indent);
    const type = node.type;
    const tagMap = {
      FRAME: "Frame",
      COMPONENT: "Frame",
      COMPONENT_SET: "Frame",
      INSTANCE: "Frame",
      TEXT: "Text",
      RECTANGLE: "Rect",
      ELLIPSE: "Ellipse",
      LINE: "Line",
      GROUP: "Frame",
      SECTION: "Frame",
      VECTOR: "Rect",
      STAR: "Rect",
      POLYGON: "Rect",
    };
    let tag = tagMap[type] || "Frame";

    const attrs = [];
    if (node.name && node.name !== type) attrs.push(`name="${node.name}"`);

    if (node.layoutMode === "HORIZONTAL") tag = "HStack";
    else if (node.layoutMode === "VERTICAL") tag = "VStack";

    if (node.layoutSizingHorizontal === "FILL") attrs.push('w="fill"');
    else if (node.width && type !== "TEXT") attrs.push(`w={${Math.round(node.width)}}`);
    if (node.layoutSizingVertical === "FILL") attrs.push('h="fill"');
    else if (node.height && type !== "TEXT") attrs.push(`h={${Math.round(node.height)}}`);

    if (node.fills && Array.isArray(node.fills) && node.fills.length > 0) {
      const fill = node.fills[0];
      if (fill.type === "SOLID" && fill.color) {
        const hex = rgbToHex(fill.color.r, fill.color.g, fill.color.b);
        if (type === "TEXT") attrs.push(`color="${hex}"`);
        else attrs.push(`bg="${hex}"`);
      }
    }

    if (node.strokes && Array.isArray(node.strokes) && node.strokes.length > 0) {
      const stroke = node.strokes[0];
      if (stroke.type === "SOLID" && stroke.color) {
        attrs.push(`stroke="${rgbToHex(stroke.color.r, stroke.color.g, stroke.color.b)}"`);
      }
      if (node.strokeWeight) attrs.push(`strokeWeight={${node.strokeWeight}}`);
    }

    if (node.cornerRadius && node.cornerRadius > 0) attrs.push(`radius={${Math.round(node.cornerRadius)}}`);
    if (node.itemSpacing && node.itemSpacing > 0) attrs.push(`gap={${Math.round(node.itemSpacing)}}`);

    const pt = node.paddingTop || 0;
    const pr = node.paddingRight || 0;
    const pb = node.paddingBottom || 0;
    const pl = node.paddingLeft || 0;
    if (pt === pr && pr === pb && pb === pl && pt > 0) attrs.push(`p={${pt}}`);
    else if (pt === pb && pt > 0 && pl === pr && pl > 0) {
      attrs.push(`py={${pt}}`);
      attrs.push(`px={${pl}}`);
    } else {
      if (pt > 0) attrs.push(`pt={${pt}}`);
      if (pr > 0) attrs.push(`pr={${pr}}`);
      if (pb > 0) attrs.push(`pb={${pb}}`);
      if (pl > 0) attrs.push(`pl={${pl}}`);
    }

    const primaryMap = { MIN: null, CENTER: "center", MAX: "end", SPACE_BETWEEN: "between" };
    const counterMap = { MIN: null, CENTER: "center", MAX: "end" };
    if (node.primaryAxisAlignItems && primaryMap[node.primaryAxisAlignItems]) attrs.push(`justify="${primaryMap[node.primaryAxisAlignItems]}"`);
    if (node.counterAxisAlignItems && counterMap[node.counterAxisAlignItems]) attrs.push(`items="${counterMap[node.counterAxisAlignItems]}"`);

    if (node.opacity !== undefined && node.opacity < 1) attrs.push(`opacity={${node.opacity.toFixed(2)}}`);
    if (node.clipsContent) attrs.push('overflow="hidden"');
    if (node.rotation && node.rotation !== 0) attrs.push(`rotate={${Math.round(node.rotation)}}`);

    if (type === "TEXT") {
      if (node.fontSize && node.fontSize !== 14) attrs.push(`fontSize={${node.fontSize}}`);
      if (node.fontName && node.fontName.family && node.fontName.family !== "Inter") attrs.push(`font="${node.fontName.family}"`);
      if (node.fontName && node.fontName.style && node.fontName.style !== "Regular") {
        const weightMap = {
          Thin: 100,
          ExtraLight: 200,
          Light: 300,
          Regular: 400,
          Medium: 500,
          SemiBold: 600,
          Bold: 700,
          ExtraBold: 800,
          Black: 900,
        };
        if (weightMap[node.fontName.style]) attrs.push(`weight={${weightMap[node.fontName.style]}}`);
      }
    }

    const attrStr = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
    if (type === "TEXT") {
      const text = node.characters || "";
      if (text) return `${pad}<Text${attrStr}>${text}</Text>`;
      return `${pad}<Text${attrStr} />`;
    }

    const children = (node.children || []).map((child) => figmaNodeToJsx(child, indent + 1)).filter(Boolean);
    if (children.length === 0) return `${pad}<${tag}${attrStr} />`;
    return `${pad}<${tag}${attrStr}>\n${children.join("\n")}\n${pad}</${tag}>`;
  }

  async function figmaExportJsx(nodeId) {
    const raw = await cdpCommand("lint-tree", { rootId: nodeId }, 120000);
    if (!raw) throw new Error("Node not found");
    const tree = typeof raw === "string" ? JSON.parse(raw) : raw;
    return figmaNodeToJsx(tree);
  }

  return { figmaNodeToJsx, figmaExportJsx };
}

module.exports = { createJsxExport };
