// Shared Figma RPC contract for both direct CDP injection and plugin-code generation.
const RPC_VERSION = 7;
const RPC_CODE = `
if (typeof window.__figmaRpc === "undefined" || window.__figmaRpcVersion !== ${RPC_VERSION}) {
  window.__figmaRpcVersion = ${RPC_VERSION};
  window.__figmaRpc = async function(command, args) {
    try {
      switch (command) {
        // === Reads ===
        case "status": {
          return {
            connected: true,
            fileName: figma.root.name,
            currentPage: figma.currentPage.name,
            fileKey: figma.fileKey,
          };
        }
        case "tree": {
          const depth = (args && args.depth) || 2;
          function serializeNode(node, d) {
            const obj = { id: node.id, name: node.name, type: node.type };
            if (node.width !== undefined) { obj.width = Math.round(node.width); obj.height = Math.round(node.height); }
            if (node.x !== undefined) { obj.x = Math.round(node.x); obj.y = Math.round(node.y); }
            if (d < depth && node.children) {
              obj.children = node.children.map(c => serializeNode(c, d + 1));
            } else if (node.children) {
              obj.childCount = node.children.length;
            }
            return obj;
          }
          return serializeNode(figma.currentPage, 0);
        }
        case "selection": {
          return figma.currentPage.selection.map(n => ({
            id: n.id, name: n.name, type: n.type,
            x: Math.round(n.x), y: Math.round(n.y),
            width: Math.round(n.width), height: Math.round(n.height),
          }));
        }
        case "inspect": {
          const sel = figma.currentPage.selection;
          if (sel.length === 0) return { error: "Nothing selected" };
          const node = sel[0];
          const info = {
            id: node.id, name: node.name, type: node.type,
            x: Math.round(node.x), y: Math.round(node.y),
            width: Math.round(node.width), height: Math.round(node.height),
          };
          if (node.fills) info.fills = node.fills;
          if (node.strokes) info.strokes = node.strokes;
          if (node.strokeWeight !== undefined) info.strokeWeight = node.strokeWeight;
          if (node.cornerRadius !== undefined) info.cornerRadius = node.cornerRadius;
          if (node.opacity !== undefined) info.opacity = node.opacity;
          if (node.layoutMode) info.layoutMode = node.layoutMode;
          if (node.characters !== undefined) info.characters = node.characters;
          if (node.fontName) info.fontName = node.fontName;
          if (node.fontSize) info.fontSize = node.fontSize;
          return info;
        }
        case "get-node": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found: " + args.id };
          const info = {
            id: node.id, name: node.name, type: node.type,
            x: Math.round(node.x), y: Math.round(node.y),
            width: Math.round(node.width), height: Math.round(node.height),
          };
          if (node.fills) info.fills = node.fills;
          if (node.strokes) info.strokes = node.strokes;
          if (node.opacity !== undefined) info.opacity = node.opacity;
          if (node.characters !== undefined) info.characters = node.characters;
          return info;
        }
        case "components": {
          const components = figma.currentPage.findAll(n => n.type === "COMPONENT");
          return components.map(c => ({
            id: c.id, name: c.name, key: c.key,
            width: Math.round(c.width), height: Math.round(c.height),
          }));
        }
        case "styles": {
          const paintStyles = await figma.getLocalPaintStylesAsync();
          const textStyles = await figma.getLocalTextStylesAsync();
          const effectStyles = await figma.getLocalEffectStylesAsync();
          return {
            paint: paintStyles.map(s => ({ id: s.id, name: s.name, paints: s.paints })),
            text: textStyles.map(s => ({ id: s.id, name: s.name, fontSize: s.fontSize, fontName: s.fontName })),
            effect: effectStyles.map(s => ({ id: s.id, name: s.name, effects: s.effects })),
          };
        }
        case "variables": {
          const collections = await figma.variables.getLocalVariableCollectionsAsync();
          const result = [];
          for (const coll of collections) {
            const vars = [];
            for (const varId of coll.variableIds) {
              const v = await figma.variables.getVariableByIdAsync(varId);
              if (v) vars.push({ id: v.id, name: v.name, resolvedType: v.resolvedType, valuesByMode: v.valuesByMode });
            }
            result.push({ id: coll.id, name: coll.name, modes: coll.modes, variables: vars });
          }
          return result;
        }
        case "pages": {
          return figma.root.children.map(p => ({ id: p.id, name: p.name }));
        }
        case "get-ancestors": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const ancestors = [];
          let cur = node.parent;
          const maxDepth = args.depth || 10;
          for (let i = 0; i < maxDepth && cur && cur.type !== "DOCUMENT"; i++) {
            ancestors.push({ id: cur.id, name: cur.name, type: cur.type, childCount: cur.children?.length });
            cur = cur.parent;
          }
          return ancestors;
        }
        case "get-children": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || !node.children) return { error: "Node not found or has no children" };
          const depth = args.depth || 1;
          function serChildren(n, d) {
            const info = { id: n.id, name: n.name, type: n.type, x: Math.round(n.x), y: Math.round(n.y), width: Math.round(n.width), height: Math.round(n.height) };
            if (d > 1 && n.children) info.children = n.children.map(c => serChildren(c, d - 1));
            else if (n.children) info.childCount = n.children.length;
            return info;
          }
          return node.children.map(c => serChildren(c, depth));
        }
        case "get-node-bindings": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const result = { id: node.id, name: node.name, type: node.type };
          if (node.fills) {
            result.fills = [];
            for (let i = 0; i < node.fills.length; i++) {
              const bv = node.fills[i].boundVariables?.color;
              if (bv) {
                const v = await figma.variables.getVariableByIdAsync(bv.id);
                result.fills.push({ index: i, variableId: bv.id, variableName: v?.name });
              }
            }
          }
          if (node.strokes) {
            result.strokes = [];
            for (let i = 0; i < node.strokes.length; i++) {
              const bv = node.strokes[i].boundVariables?.color;
              if (bv) {
                const v = await figma.variables.getVariableByIdAsync(bv.id);
                result.strokes.push({ index: i, variableId: bv.id, variableName: v?.name });
              }
            }
          }
          return result;
        }
        case "node-bounds": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const x = Math.round(node.x * 100) / 100;
          const y = Math.round(node.y * 100) / 100;
          const w = Math.round(node.width * 100) / 100;
          const h = Math.round(node.height * 100) / 100;
          return { x, y, width: w, height: h, centerX: Math.round((x + w / 2) * 100) / 100, centerY: Math.round((y + h / 2) * 100) / 100, right: Math.round((x + w) * 100) / 100, bottom: Math.round((y + h) * 100) / 100 };
        }
        case "find-node-at-point": {
          const parent = await figma.getNodeByIdAsync(args.parentId);
          if (!parent || !parent.children) return null;
          let best = null;
          let bestArea = Infinity;
          function checkNode(n) {
            if (!n.visible) return;
            const nx = n.absoluteTransform ? n.absoluteTransform[0][2] : n.x;
            const ny = n.absoluteTransform ? n.absoluteTransform[1][2] : n.y;
            if (args.x >= nx && args.x <= nx + n.width && args.y >= ny && args.y <= ny + n.height) {
              const area = n.width * n.height;
              if (area < bestArea) { bestArea = area; best = n; }
            }
            if (n.children) n.children.forEach(checkNode);
          }
          parent.children.forEach(checkNode);
          return best ? { id: best.id, name: best.name, type: best.type } : null;
        }
        case "get-viewport": {
          return { center: figma.viewport.center, zoom: figma.viewport.zoom, bounds: figma.viewport.bounds };
        }
        case "get-page-bounds": {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const child of figma.currentPage.children) {
            minX = Math.min(minX, child.x);
            minY = Math.min(minY, child.y);
            maxX = Math.max(maxX, child.x + child.width);
            maxY = Math.max(maxY, child.y + child.height);
          }
          return { minX: Math.round(minX), minY: Math.round(minY), maxX: Math.round(maxX), maxY: Math.round(maxY), width: Math.round(maxX - minX), height: Math.round(maxY - minY) };
        }
        case "list-fonts": {
          const fonts = await figma.listAvailableFontsAsync();
          return fonts.map(f => ({ family: f.fontName.family, style: f.fontName.style }));
        }
        case "get-fonts": {
          const fontMap = {};
          function walkFonts(n) {
            if (n.type === "TEXT" && n.fontName && typeof n.fontName === "object") {
              const key = n.fontName.family;
              if (!fontMap[key]) fontMap[key] = new Set();
              fontMap[key].add(n.fontName.style);
            }
            if (n.children) n.children.forEach(walkFonts);
          }
          walkFonts(figma.currentPage);
          return Object.entries(fontMap).map(([family, styles]) => ({ family, styles: [...styles] }));
        }
        case "get-all-components": {
          const limit = args.limit || 50;
          const comps = [];
          for (const page of figma.root.children) {
            if (args.page && !page.name.toLowerCase().includes(args.page.toLowerCase())) continue;
            const found = page.findAll(n => n.type === "COMPONENT" || n.type === "COMPONENT_SET");
            for (const c of found) {
              if (args.name && !c.name.toLowerCase().includes(args.name.toLowerCase())) continue;
              comps.push({ id: c.id, name: c.name, type: c.type, key: c.key, page: page.name, width: Math.round(c.width), height: Math.round(c.height) });
              if (comps.length >= limit) break;
            }
            if (comps.length >= limit) break;
          }
          return comps;
        }
        case "find-page": {
          const exact = figma.root.children.find(p => p.name === args.name);
          if (exact) return exact.id;
          const partial = figma.root.children.find(p => p.name.toLowerCase().includes(args.name.toLowerCase()));
          return partial ? partial.id : null;
        }
        case "query": {
          const root = args.rootId ? await figma.getNodeByIdAsync(args.rootId) : figma.currentPage;
          if (!root) return { error: "Root not found" };
          const limit = args.limit || 100;
          const selectFields = args.select || ["id", "name", "type", "x", "y", "width", "height"];
          const results = [];
          function matchNode(n) {
            if (!args.selector) return true;
            const sel = args.selector;
            if (sel.startsWith("//")) {
              const typeMatch = sel.slice(2).match(/^([A-Z_]+)/);
              if (typeMatch && n.type !== typeMatch[1]) return false;
              const attrMatch = sel.match(/\\[@(\\w+)\\s*([<>=!]+)\\s*['"](.*?)['"]\\]/g) || sel.match(/\\[@(\\w+)\\s*([<>=!]+)\\s*(\\d+)\\]/g);
              // Simple type match only for now
              return true;
            }
            return n.type === sel || n.name.includes(sel);
          }
          function walkQuery(n) {
            if (results.length >= limit) return;
            if (matchNode(n)) {
              const item = {};
              for (const f of selectFields) {
                if (f === "x" || f === "y" || f === "width" || f === "height") item[f] = Math.round(n[f]);
                else item[f] = n[f];
              }
              results.push(item);
            }
            if (n.children) n.children.forEach(walkQuery);
          }
          if (root.children) root.children.forEach(walkQuery);
          return results;
        }

        // === Creates ===
        case "create.rect": {
          const rect = figma.createRectangle();
          rect.x = args.x || 0; rect.y = args.y || 0;
          rect.resize(args.width || 100, args.height || 100);
          if (args.name) rect.name = args.name;
          if (args.fill) rect.fills = [{ type: "SOLID", color: hexToRgb(args.fill) }];
          if (args.radius) rect.cornerRadius = args.radius;
          figma.currentPage.appendChild(rect);
          return { id: rect.id, name: rect.name, type: rect.type };
        }
        case "create.frame": {
          const frame = figma.createFrame();
          frame.x = args.x || 0; frame.y = args.y || 0;
          frame.resize(args.width || 100, args.height || 100);
          if (args.name) frame.name = args.name;
          if (args.fill) frame.fills = [{ type: "SOLID", color: hexToRgb(args.fill) }];
          if (args.layoutMode) frame.layoutMode = args.layoutMode;
          if (args.itemSpacing !== undefined) frame.itemSpacing = args.itemSpacing;
          figma.currentPage.appendChild(frame);
          return { id: frame.id, name: frame.name, type: frame.type };
        }
        case "create.text": {
          const textNode = figma.createText();
          await figma.loadFontAsync({ family: args.fontFamily || "Inter", style: args.fontStyle || "Regular" });
          textNode.fontName = { family: args.fontFamily || "Inter", style: args.fontStyle || "Regular" };
          textNode.characters = args.text || "";
          textNode.x = args.x || 0; textNode.y = args.y || 0;
          if (args.name) textNode.name = args.name;
          if (args.fontSize) textNode.fontSize = args.fontSize;
          if (args.fill) textNode.fills = [{ type: "SOLID", color: hexToRgb(args.fill) }];
          figma.currentPage.appendChild(textNode);
          return { id: textNode.id, name: textNode.name, type: textNode.type };
        }
        case "create.ellipse": {
          const ellipse = figma.createEllipse();
          ellipse.x = args.x || 0; ellipse.y = args.y || 0;
          ellipse.resize(args.width || 100, args.height || 100);
          if (args.name) ellipse.name = args.name;
          if (args.fill) ellipse.fills = [{ type: "SOLID", color: hexToRgb(args.fill) }];
          figma.currentPage.appendChild(ellipse);
          return { id: ellipse.id, name: ellipse.name, type: ellipse.type };
        }
        case "create-line": {
          const line = figma.createLine();
          line.x = args.x || 0; line.y = args.y || 0;
          line.resize(args.length || 100, 0);
          if (args.rotation) line.rotation = args.rotation;
          if (args.stroke) line.strokes = [{ type: "SOLID", color: hexToRgb(args.stroke) }];
          if (args.strokeWeight) line.strokeWeight = args.strokeWeight;
          if (args.name) line.name = args.name;
          const lineParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          lineParent.appendChild(line);
          return { id: line.id, name: line.name, type: line.type };
        }
        case "create-polygon": {
          const poly = figma.createPolygon();
          poly.x = args.x || 0; poly.y = args.y || 0;
          const sz = args.size || 100;
          poly.resize(sz, sz);
          if (args.sides) poly.pointCount = args.sides;
          if (args.name) poly.name = args.name;
          const polyParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          polyParent.appendChild(poly);
          return { id: poly.id, name: poly.name, type: poly.type };
        }
        case "create-star": {
          const star = figma.createStar();
          star.x = args.x || 0; star.y = args.y || 0;
          const ssz = args.size || 100;
          star.resize(ssz, ssz);
          if (args.points) star.pointCount = args.points;
          if (args.innerRadius !== undefined) star.innerRadius = args.innerRadius;
          if (args.name) star.name = args.name;
          const starParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          starParent.appendChild(star);
          return { id: star.id, name: star.name, type: star.type };
        }
        case "create-vector": {
          const svgStr = '<svg><path d="' + (args.path || "M 0 0 L 100 100") + '"/></svg>';
          const vec = figma.createNodeFromSvg(svgStr);
          vec.x = args.x || 0; vec.y = args.y || 0;
          if (args.name) vec.name = args.name;
          const vecParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          vecParent.appendChild(vec);
          return { id: vec.id, name: vec.name, type: vec.type };
        }
        case "create-section": {
          const sec = figma.createSection();
          sec.x = args.x || 0; sec.y = args.y || 0;
          sec.resizeWithoutConstraints(args.width || 400, args.height || 300);
          if (args.name) sec.name = args.name;
          return { id: sec.id, name: sec.name, type: sec.type };
        }
        case "create-slice": {
          const sl = figma.createSlice();
          sl.x = args.x || 0; sl.y = args.y || 0;
          sl.resize(args.width || 100, args.height || 100);
          if (args.name) sl.name = args.name;
          figma.currentPage.appendChild(sl);
          return { id: sl.id, name: sl.name, type: sl.type };
        }
        case "create-component": {
          const comp = figma.createComponent();
          comp.x = args.x || 0; comp.y = args.y || 0;
          comp.resize(args.width || 100, args.height || 100);
          if (args.name) comp.name = args.name;
          if (args.fill) comp.fills = [{ type: "SOLID", color: hexToRgb(args.fill) }];
          const compParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          compParent.appendChild(comp);
          return { id: comp.id, name: comp.name, type: comp.type, key: comp.key };
        }
        case "create-instance": {
          const srcComp = await figma.getNodeByIdAsync(args.componentId);
          if (!srcComp || (srcComp.type !== "COMPONENT" && srcComp.type !== "COMPONENT_SET")) return { error: "Component not found" };
          const inst = srcComp.createInstance();
          if (args.x !== undefined) inst.x = args.x;
          if (args.y !== undefined) inst.y = args.y;
          if (args.name) inst.name = args.name;
          const instParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          instParent.appendChild(inst);
          return { id: inst.id, name: inst.name, type: inst.type };
        }
        case "create-page": {
          const pg = figma.createPage();
          pg.name = args.name || "New Page";
          return { id: pg.id, name: pg.name };
        }
        case "create-paint-style": {
          const ps = figma.createPaintStyle();
          ps.name = args.name;
          ps.paints = [{ type: "SOLID", color: hexToRgb(args.color) }];
          return { id: ps.id, name: ps.name, key: ps.key };
        }
        case "create-text-style": {
          const ts = figma.createTextStyle();
          ts.name = args.name;
          const fam = args.fontFamily || "Inter";
          const sty = args.fontStyle || "Regular";
          await figma.loadFontAsync({ family: fam, style: sty });
          ts.fontName = { family: fam, style: sty };
          if (args.fontSize) ts.fontSize = args.fontSize;
          return { id: ts.id, name: ts.name, key: ts.key };
        }
        case "create-effect-style": {
          const es = figma.createEffectStyle();
          es.name = args.name;
          const eff = { type: args.type || "DROP_SHADOW", visible: true };
          if (args.type === "BLUR" || args.type === "BACKGROUND_BLUR") {
            eff.radius = args.radius || 10;
          } else {
            eff.color = args.color ? { ...hexToRgb(args.color), a: 1 } : { r: 0, g: 0, b: 0, a: 0.25 };
            eff.offset = { x: args.offsetX || 0, y: args.offsetY || 4 };
            eff.radius = args.radius || 4;
          }
          es.effects = [eff];
          return { id: es.id, name: es.name, key: es.key };
        }
        case "import-svg": {
          const svgNode = figma.createNodeFromSvg(args.svg);
          if (args.x !== undefined) svgNode.x = args.x;
          if (args.y !== undefined) svgNode.y = args.y;
          if (args.name) svgNode.name = args.name;
          if (args.noFill) svgNode.fills = [];
          const svgParent = args.parentId ? await figma.getNodeByIdAsync(args.parentId) : figma.currentPage;
          svgParent.appendChild(svgNode);
          return { id: svgNode.id, name: svgNode.name, type: svgNode.type };
        }
        case "combine-as-variants": {
          const variantNodes = [];
          for (const id of (args.ids || [])) {
            const n = await figma.getNodeByIdAsync(id);
            if (n && n.type === "COMPONENT") variantNodes.push(n);
          }
          if (variantNodes.length === 0) return { error: "No valid COMPONENT nodes" };
          const variantSet = figma.combineAsVariants(variantNodes, figma.currentPage);
          if (args.name) variantSet.name = args.name;
          return { id: variantSet.id, name: variantSet.name, type: variantSet.type };
        }

        // === Modifications ===
        case "set.fill": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found (provide ID or select a node)" };
          node.fills = [{ type: "SOLID", color: hexToRgb(args.color) }];
          return { id: node.id, fills: node.fills };
        }
        case "set.stroke": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found (provide ID or select a node)" };
          node.strokes = [{ type: "SOLID", color: hexToRgb(args.color) }];
          if (args.weight) node.strokeWeight = args.weight;
          return { id: node.id, strokes: node.strokes };
        }
        case "set.opacity": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found (provide ID or select a node)" };
          node.opacity = args.value / 100;
          return { id: node.id, opacity: node.opacity };
        }
        case "set.text": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node || node.type !== "TEXT") return { error: "Text node not found" };
          await figma.loadFontAsync(node.fontName);
          node.characters = args.text;
          return { id: node.id, characters: node.characters };
        }
        case "rename": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found (provide ID or select a node)" };
          node.name = args.name;
          return { id: node.id, name: node.name };
        }
        case "move": {
          const nodes = args.id
            ? [await figma.getNodeByIdAsync(args.id)].filter(Boolean)
            : [...figma.currentPage.selection];
          if (nodes.length === 0) return { error: "No node found (provide ID or select a node)" };
          for (const node of nodes) {
            if (args.x !== undefined) node.x = args.x;
            if (args.y !== undefined) node.y = args.y;
            if (args.dx !== undefined) node.x += args.dx;
            if (args.dy !== undefined) node.y += args.dy;
          }
          return {
            moved: nodes.length,
            nodes: nodes.map((node) => ({ id: node.id, x: Math.round(node.x), y: Math.round(node.y) })),
          };
        }
        case "resize": {
          const nodes = args.id
            ? [await figma.getNodeByIdAsync(args.id)].filter(Boolean)
            : [...figma.currentPage.selection];
          if (nodes.length === 0) return { error: "No node found (provide ID or select a node)" };
          for (const node of nodes) node.resize(args.width, args.height);
          return {
            resized: nodes.length,
            nodes: nodes.map((node) => ({ id: node.id, width: Math.round(node.width), height: Math.round(node.height) })),
          };
        }
        case "delete": {
          const nodes = args.id
            ? [await figma.getNodeByIdAsync(args.id)].filter(Boolean)
            : [...figma.currentPage.selection];
          if (nodes.length === 0) return { error: "No node found (provide ID or select a node)" };
          const names = nodes.map((node) => node.name);
          for (const node of nodes) node.remove();
          return { deleted: names.length, names };
        }
        case "clone": {
          const nodes = args.id
            ? [await figma.getNodeByIdAsync(args.id)].filter(Boolean)
            : [...figma.currentPage.selection];
          if (nodes.length === 0) return { error: "No node found (provide ID or select a node)" };
          const clones = nodes.map((node) => node.clone());
          return {
            cloned: clones.length,
            nodes: clones.map((node) => ({ id: node.id, name: node.name, type: node.type })),
          };
        }
        case "group": {
          const nodes = [];
          for (const id of args.ids) {
            const n = await figma.getNodeByIdAsync(id);
            if (n) nodes.push(n);
          }
          if (nodes.length === 0) return { error: "No valid nodes" };
          const group = figma.group(nodes, figma.currentPage);
          if (args.name) group.name = args.name;
          return { id: group.id, name: group.name };
        }
        case "ungroup": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "GROUP") return { error: "Not a group" };
          figma.ungroup(node);
          return { ungrouped: true };
        }
        case "flatten": {
          const nodes = [];
          for (const id of (args.ids || [])) {
            const n = await figma.getNodeByIdAsync(id);
            if (n) nodes.push(n);
          }
          if (nodes.length === 0) return { error: "No valid nodes" };
          const flat = figma.flatten(nodes);
          return { id: flat.id, name: flat.name };
        }
        case "set.parent": {
          const node = await figma.getNodeByIdAsync(args.id);
          const parent = await figma.getNodeByIdAsync(args.parentId);
          if (!node || !parent) return { error: "Node or parent not found" };
          parent.appendChild(node);
          return { id: node.id, parent: parent.id };
        }
        case "component.create": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const comp = figma.createComponentFromNode(node);
          return { id: comp.id, name: comp.name, key: comp.key };
        }
        case "component.detach": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "INSTANCE") return { error: "Not an instance" };
          const detached = node.detachInstance();
          return { id: detached.id, name: detached.name };
        }
        case "autolayout": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          node.layoutMode = args.mode || "VERTICAL";
          if (args.spacing !== undefined) node.itemSpacing = args.spacing;
          if (args.padding !== undefined) {
            node.paddingTop = args.padding; node.paddingBottom = args.padding;
            node.paddingLeft = args.padding; node.paddingRight = args.padding;
          }
          return { id: node.id, layoutMode: node.layoutMode };
        }
        case "set-corner-radius": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          if (args.radius !== undefined) node.cornerRadius = args.radius;
          if (args.topLeft !== undefined) node.topLeftRadius = args.topLeft;
          if (args.topRight !== undefined) node.topRightRadius = args.topRight;
          if (args.bottomLeft !== undefined) node.bottomLeftRadius = args.bottomLeft;
          if (args.bottomRight !== undefined) node.bottomRightRadius = args.bottomRight;
          return { id: node.id, cornerRadius: node.cornerRadius, topLeftRadius: node.topLeftRadius, topRightRadius: node.topRightRadius, bottomLeftRadius: node.bottomLeftRadius, bottomRightRadius: node.bottomRightRadius };
        }
        case "set-image-fill": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          const image = await figma.createImageAsync(args.url);
          node.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: args.scaleMode || "FILL" }];
          return { id: node.id, fills: node.fills };
        }
        case "set-effect": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          const eff = { type: args.type || "DROP_SHADOW", visible: true };
          if (args.type === "LAYER_BLUR" || args.type === "BACKGROUND_BLUR") {
            eff.radius = args.radius || 10;
          } else {
            const col = args.color ? hexToRgb(args.color) : { r: 0, g: 0, b: 0 };
            eff.color = { r: col.r, g: col.g, b: col.b, a: col.a !== undefined ? col.a : 0.25 };
            eff.offset = { x: args.offsetX || 0, y: args.offsetY || 4 };
            eff.radius = args.radius || 4;
            eff.blendMode = args.blendMode || "NORMAL";
            if (args.spread !== undefined) eff.spread = args.spread;
          }
          node.effects = [eff];
          return { id: node.id, effects: node.effects };
        }
        case "set-blend-mode": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          node.blendMode = args.mode;
          return { id: node.id, blendMode: node.blendMode };
        }
        case "set-visible": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          node.visible = args.visible;
          return { id: node.id, visible: node.visible };
        }
        case "set-locked": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          node.locked = args.locked;
          return { id: node.id, locked: node.locked };
        }
        case "set-rotation": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          node.rotation = args.angle;
          return { id: node.id, rotation: node.rotation };
        }
        case "set-text-auto-resize": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node || node.type !== "TEXT") return { error: "Text node not found" };
          await figma.loadFontAsync(node.fontName);
          node.textAutoResize = args.mode;
          return { id: node.id, textAutoResize: node.textAutoResize };
        }
        case "set-font": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node || node.type !== "TEXT") return { error: "Text node not found" };
          const family = args.fontFamily || (typeof node.fontName === "object" ? node.fontName.family : "Inter");
          const style = args.fontStyle || (typeof node.fontName === "object" ? node.fontName.style : "Regular");
          await figma.loadFontAsync({ family, style });
          node.fontName = { family, style };
          if (args.fontSize) node.fontSize = args.fontSize;
          return { id: node.id, fontName: node.fontName, fontSize: node.fontSize };
        }
        case "set-font-range": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node || node.type !== "TEXT") return { error: "Text node not found" };
          const start = args.start || 0;
          const end = args.end || node.characters.length;
          if (args.family || args.style) {
            const existFont = node.getRangeFontName(start, end);
            const fam = args.family || existFont.family;
            const sty = args.style || existFont.style;
            await figma.loadFontAsync({ family: fam, style: sty });
            node.setRangeFontName(start, end, { family: fam, style: sty });
          }
          if (args.size) node.setRangeFontSize(start, end, args.size);
          if (args.color) node.setRangeFills(start, end, [{ type: "SOLID", color: hexToRgb(args.color) }]);
          return { id: node.id, updated: true };
        }
        case "set-text-properties": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node || node.type !== "TEXT") return { error: "Text node not found" };
          await figma.loadFontAsync(node.fontName);
          if (args.lineHeight !== undefined) node.lineHeight = args.lineHeight === "auto" ? { unit: "AUTO" } : { unit: "PIXELS", value: args.lineHeight };
          if (args.letterSpacing !== undefined) node.letterSpacing = { unit: "PIXELS", value: args.letterSpacing };
          if (args.textAlign) node.textAlignHorizontal = args.textAlign;
          if (args.verticalAlign) node.textAlignVertical = args.verticalAlign;
          if (args.autoResize) node.textAutoResize = args.autoResize;
          if (args.maxLines !== undefined) node.maxLines = args.maxLines;
          if (args.paragraphSpacing !== undefined) node.paragraphSpacing = args.paragraphSpacing;
          if (args.paragraphIndent !== undefined) node.paragraphIndent = args.paragraphIndent;
          return { id: node.id, updated: true };
        }
        case "set-constraints": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          const c = { ...node.constraints };
          if (args.horizontal) c.horizontal = args.horizontal;
          if (args.vertical) c.vertical = args.vertical;
          node.constraints = c;
          return { id: node.id, constraints: node.constraints };
        }
        case "set-layout": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          if (args.mode) node.layoutMode = args.mode;
          if (args.wrap !== undefined) node.layoutWrap = args.wrap ? "WRAP" : "NO_WRAP";
          if (args.clip !== undefined) node.clipsContent = args.clip;
          if (args.itemSpacing !== undefined) node.itemSpacing = args.itemSpacing;
          if (args.counterSpacing !== undefined) node.counterAxisSpacing = args.counterSpacing;
          if (args.padding) {
            if (args.padding.top !== undefined) node.paddingTop = args.padding.top;
            if (args.padding.right !== undefined) node.paddingRight = args.padding.right;
            if (args.padding.bottom !== undefined) node.paddingBottom = args.padding.bottom;
            if (args.padding.left !== undefined) node.paddingLeft = args.padding.left;
          }
          if (args.primaryAlign) node.primaryAxisAlignItems = args.primaryAlign;
          if (args.counterAlign) node.counterAxisAlignItems = args.counterAlign;
          if (args.sizingH) node.layoutSizingHorizontal = args.sizingH;
          if (args.sizingV) node.layoutSizingVertical = args.sizingV;
          return { id: node.id, layoutMode: node.layoutMode };
        }
        case "set-layout-child": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          if (args.horizontalSizing) node.layoutSizingHorizontal = args.horizontalSizing;
          if (args.verticalSizing) node.layoutSizingVertical = args.verticalSizing;
          if (args.positioning) node.layoutPositioning = args.positioning;
          if (args.x !== undefined) node.x = args.x;
          if (args.y !== undefined) node.y = args.y;
          return { id: node.id, layoutSizingHorizontal: node.layoutSizingHorizontal, layoutSizingVertical: node.layoutSizingVertical };
        }
        case "set-min-max": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          if (args.minWidth !== undefined) node.minWidth = args.minWidth;
          if (args.maxWidth !== undefined) node.maxWidth = args.maxWidth;
          if (args.minHeight !== undefined) node.minHeight = args.minHeight;
          if (args.maxHeight !== undefined) node.maxHeight = args.maxHeight;
          return { id: node.id, minWidth: node.minWidth, maxWidth: node.maxWidth, minHeight: node.minHeight, maxHeight: node.maxHeight };
        }
        case "set-stroke-align": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage.selection[0];
          if (!node) return { error: "No node found" };
          node.strokeAlign = args.align;
          return { id: node.id, strokeAlign: node.strokeAlign };
        }
        case "set-instance-properties": {
          const node = await figma.getNodeByIdAsync(args.instanceId);
          if (!node || node.type !== "INSTANCE") return { error: "Instance not found" };
          node.setProperties(args.properties);
          return { id: node.id, name: node.name };
        }
        case "set-node-component-property-refs": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const existing = node.componentPropertyReferences || {};
          node.componentPropertyReferences = { ...existing, ...args.refs };
          return { id: node.id, componentPropertyReferences: node.componentPropertyReferences };
        }
        case "replace-node-with": {
          const target = await figma.getNodeByIdAsync(args.targetId);
          const source = await figma.getNodeByIdAsync(args.sourceId);
          if (!target || !source) return { error: "Target or source not found" };
          let replacement;
          if (source.type === "COMPONENT") replacement = source.createInstance();
          else replacement = source.clone();
          const parent = target.parent;
          const idx = parent.children.indexOf(target);
          parent.insertChild(idx, replacement);
          replacement.x = target.x; replacement.y = target.y;
          target.remove();
          return { id: replacement.id, name: replacement.name, type: replacement.type };
        }
        case "boolean-operation": {
          const nodes = [];
          for (const id of (args.ids || [])) {
            const n = await figma.getNodeByIdAsync(id);
            if (n) nodes.push(n);
          }
          if (nodes.length < 2) return { error: "Need at least 2 nodes" };
          let result;
          switch (args.operation) {
            case "UNION": result = figma.union(nodes, figma.currentPage); break;
            case "SUBTRACT": result = figma.subtract(nodes, figma.currentPage); break;
            case "INTERSECT": result = figma.intersect(nodes, figma.currentPage); break;
            case "EXCLUDE": result = figma.exclude(nodes, figma.currentPage); break;
            default: return { error: "Unknown operation: " + args.operation };
          }
          return { id: result.id, name: result.name, type: result.type };
        }

        // === Variables & Collections ===
        case "get-variable": {
          const v = await figma.variables.getVariableByIdAsync(args.id);
          if (!v) return { error: "Variable not found" };
          return { id: v.id, name: v.name, resolvedType: v.resolvedType, valuesByMode: v.valuesByMode };
        }
        case "find-variables": {
          const all = await figma.variables.getLocalVariablesAsync(args.type || undefined);
          const q = (args.query || "").toLowerCase();
          const limit = args.limit || 20;
          return all.filter(v => v.name.toLowerCase().includes(q)).slice(0, limit).map(v => ({ id: v.id, name: v.name, resolvedType: v.resolvedType, valuesByMode: v.valuesByMode }));
        }
        case "get-variable-collections": {
          const colls = await figma.variables.getLocalVariableCollectionsAsync();
          return colls.map(c => ({ id: c.id, name: c.name, modes: c.modes, variableIds: c.variableIds }));
        }
        case "get-variable-collection": {
          const coll = await figma.variables.getVariableCollectionByIdAsync(args.id);
          if (!coll) return { error: "Collection not found" };
          return { id: coll.id, name: coll.name, modes: coll.modes, variableIds: coll.variableIds };
        }
        case "create-variable": {
          const coll = await figma.variables.getVariableCollectionByIdAsync(args.collectionId);
          if (!coll) return { error: "Collection not found" };
          const v = figma.variables.createVariable(args.name, coll, args.type || "COLOR");
          if (args.value !== undefined) {
            const modeId = coll.modes[0]?.modeId;
            if (modeId) v.setValueForMode(modeId, args.type === "COLOR" ? hexToRgb(args.value) : args.value);
          }
          return { id: v.id, name: v.name, resolvedType: v.resolvedType };
        }
        case "create-variable-collection": {
          const vc = figma.variables.createVariableCollection(args.name);
          return { id: vc.id, name: vc.name, modes: vc.modes };
        }
        case "set-variable-value": {
          const v = await figma.variables.getVariableByIdAsync(args.id);
          if (!v) return { error: "Variable not found" };
          const val = v.resolvedType === "COLOR" ? hexToRgb(args.value) : (v.resolvedType === "FLOAT" ? parseFloat(args.value) : (v.resolvedType === "BOOLEAN" ? args.value === "true" : args.value));
          v.setValueForMode(args.modeId, val);
          return { id: v.id, name: v.name, valuesByMode: v.valuesByMode };
        }
        case "delete-variable": {
          const v = await figma.variables.getVariableByIdAsync(args.id);
          if (!v) return { error: "Variable not found" };
          v.remove();
          return { deleted: true };
        }
        case "delete-variable-collection": {
          const coll = await figma.variables.getVariableCollectionByIdAsync(args.id);
          if (!coll) return { error: "Collection not found" };
          coll.remove();
          return { deleted: true };
        }
        case "bind-variable": {
          const node = await figma.getNodeByIdAsync(args.nodeId);
          const v = await figma.variables.getVariableByIdAsync(args.variableId);
          if (!node || !v) return { error: "Node or variable not found" };
          node.setBoundVariable(args.field, v);
          return { id: node.id, field: args.field, variableId: v.id };
        }
        case "bind-fill-variable": {
          const node = await figma.getNodeByIdAsync(args.nodeId);
          const v = await figma.variables.getVariableByIdAsync(args.variableId);
          if (!node || !v) return { error: "Node or variable not found" };
          const idx = args.paintIndex || 0;
          const fills = [...node.fills];
          fills[idx] = figma.variables.setBoundVariableForPaint(fills[idx], "color", v);
          node.fills = fills;
          return { id: node.id, fills: node.fills };
        }
        case "bind-stroke-variable": {
          const node = await figma.getNodeByIdAsync(args.nodeId);
          const v = await figma.variables.getVariableByIdAsync(args.variableId);
          if (!node || !v) return { error: "Node or variable not found" };
          const idx = args.paintIndex || 0;
          const strokes = [...node.strokes];
          strokes[idx] = figma.variables.setBoundVariableForPaint(strokes[idx], "color", v);
          node.strokes = strokes;
          return { id: node.id, strokes: node.strokes };
        }

        // === Export ===
        case "export-node": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const fmt = args.format || "PNG";
          const bytes = await node.exportAsync({ format: fmt, ...(fmt !== "SVG" ? { constraint: { type: "SCALE", value: args.scale || 2 } } : {}) });
          if (fmt === "SVG") return { svg: new TextDecoder("utf-8").decode(bytes) };
          return { base64: figma.base64Encode(bytes), format: fmt };
        }
        case "export-node-svg": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node) return { error: "Node not found" };
          const bytes = await node.exportAsync({ format: "SVG" });
          return { svg: new TextDecoder("utf-8").decode(bytes) };
        }
        case "export-selection": {
          const sel = figma.currentPage.selection;
          if (sel.length === 0) return { error: "Nothing selected" };
          const fmt = args.format || "PNG";
          const scale = args.scale || 2;
          let exportNode;
          if (sel.length === 1) { exportNode = sel[0]; }
          else {
            const frame = figma.createFrame();
            frame.name = "__export_temp";
            let minX = Infinity, minY = Infinity;
            for (const n of sel) { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); }
            for (const n of sel) { const c = n.clone(); c.x = n.x - minX + (args.padding || 0); c.y = n.y - minY + (args.padding || 0); frame.appendChild(c); }
            frame.resize(frame.children.reduce((w, c) => Math.max(w, c.x + c.width), 0) + (args.padding || 0), frame.children.reduce((h, c) => Math.max(h, c.y + c.height), 0) + (args.padding || 0));
            exportNode = frame;
          }
          const bytes = await exportNode.exportAsync({ format: fmt, ...(fmt !== "SVG" ? { constraint: { type: "SCALE", value: scale } } : {}) });
          if (sel.length > 1) exportNode.remove();
          if (fmt === "SVG") return { svg: new TextDecoder("utf-8").decode(bytes) };
          return { base64: figma.base64Encode(bytes), format: fmt };
        }

        // === Analysis ===
        case "analyze-colors": {
          const colorMap = {};
          function walkColors(n) {
            if (n.fills && Array.isArray(n.fills)) for (const f of n.fills) {
              if (f.type === "SOLID" && f.visible !== false) {
                const hex = "#" + [f.color.r, f.color.g, f.color.b].map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
                if (!colorMap[hex]) colorMap[hex] = { hex, count: 0, nodes: [], isVariable: false };
                colorMap[hex].count++;
                colorMap[hex].nodes.push(n.name);
                if (f.boundVariables?.color) colorMap[hex].isVariable = true;
              }
            }
            if (n.strokes && Array.isArray(n.strokes)) for (const s of n.strokes) {
              if (s.type === "SOLID" && s.visible !== false) {
                const hex = "#" + [s.color.r, s.color.g, s.color.b].map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
                if (!colorMap[hex]) colorMap[hex] = { hex, count: 0, nodes: [], isVariable: false };
                colorMap[hex].count++;
              }
            }
            if (n.children) n.children.forEach(walkColors);
          }
          walkColors(figma.currentPage);
          return { colors: Object.values(colorMap).sort((a, b) => b.count - a.count), totalNodes: figma.currentPage.findAll(() => true).length };
        }
        case "analyze-typography": {
          const styleMap = {};
          const textNodes = figma.currentPage.findAll(n => n.type === "TEXT");
          for (const n of textNodes) {
            if (typeof n.fontName !== "object") continue;
            const key = n.fontName.family + "/" + n.fontName.style + "/" + n.fontSize;
            if (!styleMap[key]) styleMap[key] = { family: n.fontName.family, style: n.fontName.style, size: n.fontSize, count: 0, nodes: [] };
            styleMap[key].count++;
            styleMap[key].nodes.push(n.name);
          }
          return { styles: Object.values(styleMap).sort((a, b) => b.count - a.count), totalTextNodes: textNodes.length };
        }
        case "analyze-spacing": {
          const gaps = {}, paddings = {};
          function walkSpacing(n) {
            if (n.layoutMode && n.layoutMode !== "NONE") {
              const g = n.itemSpacing;
              if (g !== undefined) { if (!gaps[g]) gaps[g] = { value: g, count: 0, nodes: [] }; gaps[g].count++; gaps[g].nodes.push(n.name); }
              for (const side of ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]) {
                const p = n[side];
                if (p) { if (!paddings[p]) paddings[p] = { value: p, count: 0, nodes: [] }; paddings[p].count++; paddings[p].nodes.push(n.name); }
              }
            }
            if (n.children) n.children.forEach(walkSpacing);
          }
          walkSpacing(figma.currentPage);
          return { gaps: Object.values(gaps).sort((a, b) => b.count - a.count), paddings: Object.values(paddings).sort((a, b) => b.count - a.count) };
        }
        case "analyze-clusters": {
          const minSz = args.minSize || 30;
          const minCt = args.minCount || 2;
          const limit = args.limit || 20;
          const sigMap = {};
          const all = figma.currentPage.findAll(n => n.width >= minSz && n.height >= minSz);
          for (const n of all) {
            const sig = n.type + ":" + Math.round(n.width) + "x" + Math.round(n.height) + ":" + (n.children?.length || 0);
            if (!sigMap[sig]) sigMap[sig] = { signature: sig, nodes: [] };
            sigMap[sig].nodes.push({ id: n.id, name: n.name, width: Math.round(n.width), height: Math.round(n.height) });
          }
          return { clusters: Object.values(sigMap).filter(c => c.nodes.length >= minCt).sort((a, b) => b.nodes.length - a.nodes.length).slice(0, limit), totalNodes: all.length };
        }
        case "snapshot": {
          const root = args.id ? await figma.getNodeByIdAsync(args.id) : (figma.currentPage.selection[0] || figma.currentPage);
          const maxDepth = args.maxDepth || -1;
          const compact = args.compact !== false;
          const refs = {};
          let refCount = 0;
          const lines = [];
          function snapNode(n, depth, indent) {
            if (maxDepth >= 0 && depth > maxDepth) return;
            if (!n.visible && compact) return;
            let role = n.type.toLowerCase();
            if (n.type === "FRAME" && n.layoutMode) role = n.layoutMode === "HORIZONTAL" ? "hstack" : "vstack";
            if (n.type === "TEXT") role = "text";
            if (n.type === "INSTANCE") role = "instance";
            let line = indent + role;
            if (n.name && n.name !== n.type) line += ' "' + n.name + '"';
            if (n.type === "TEXT" && n.characters) line += ': "' + n.characters.slice(0, 60) + '"';
            const w = Math.round(n.width);
            const h = Math.round(n.height);
            if (w && h) line += " [" + w + "x" + h + "]";
            if (args.interactive && (n.type === "INSTANCE" || n.type === "COMPONENT" || n.name?.toLowerCase().includes("button") || n.name?.toLowerCase().includes("input"))) {
              refCount++;
              const ref = "e" + refCount;
              refs[ref] = { id: n.id, role, name: n.name };
              line += " (" + ref + ")";
            }
            lines.push(line);
            if (n.children) n.children.forEach(c => snapNode(c, depth + 1, indent + "  "));
          }
          snapNode(root, 0, "");
          return { tree: lines.join("\\n"), refs, refCount };
        }
        case "lint-tree": {
          const root = args.rootId ? await figma.getNodeByIdAsync(args.rootId) : figma.currentPage;
          function lintNode(n) {
            const info = { id: n.id, name: n.name, type: n.type, x: Math.round(n.x), y: Math.round(n.y), width: Math.round(n.width), height: Math.round(n.height), visible: n.visible };
            if (n.fills) info.fills = n.fills;
            if (n.strokes) info.strokes = n.strokes;
            if (n.effects) info.effects = n.effects;
            if (n.layoutMode) { info.layoutMode = n.layoutMode; info.itemSpacing = n.itemSpacing; info.paddingTop = n.paddingTop; info.paddingRight = n.paddingRight; info.paddingBottom = n.paddingBottom; info.paddingLeft = n.paddingLeft; }
            if (n.type === "TEXT") { info.characters = n.characters; info.fontSize = n.fontSize; info.fontName = n.fontName; }
            if (n.opacity !== undefined && n.opacity !== 1) info.opacity = n.opacity;
            if (n.cornerRadius) info.cornerRadius = n.cornerRadius;
            if (n.children) info.children = n.children.map(lintNode);
            return info;
          }
          return JSON.stringify(lintNode(root));
        }
        case "set-viewport": {
          if (args.x !== undefined && args.y !== undefined) figma.viewport.center = { x: args.x, y: args.y };
          if (args.zoom !== undefined) figma.viewport.zoom = args.zoom;
          return { center: figma.viewport.center, zoom: figma.viewport.zoom };
        }
        case "arrange": {
          let nodes = [];
          if (args.ids && args.ids.length > 0) {
            for (const id of args.ids) { const n = await figma.getNodeByIdAsync(id); if (n) nodes.push(n); }
          } else {
            nodes = [...figma.currentPage.children];
          }
          const gap = args.gap || 20;
          const cols = args.cols || Math.ceil(Math.sqrt(nodes.length));
          const mode = args.mode || "grid";
          let x = 0, y = 0, rowH = 0, col = 0;
          const positions = [];
          for (const n of nodes) {
            if (mode === "row") { n.x = x; n.y = 0; x += n.width + gap; }
            else if (mode === "column") { n.x = 0; n.y = y; y += n.height + gap; }
            else { n.x = x; n.y = y; rowH = Math.max(rowH, n.height); col++; x += n.width + gap; if (col >= cols) { col = 0; x = 0; y += rowH + gap; rowH = 0; } }
            positions.push({ id: n.id, name: n.name, x: Math.round(n.x), y: Math.round(n.y) });
          }
          return positions;
        }

        // === REST-based (comments, versions, user) ===
        case "comments.delete": {
          const key = figma.fileKey;
          const resp = await fetch("https://www.figma.com/api/file/" + key + "/comments/" + args.commentId, { method: "DELETE", credentials: "include" });
          const data = await resp.json();
          if (data.error) return { error: "Failed to delete comment" };
          return { deleted: true };
        }
        case "comments.resolve": {
          const key = figma.fileKey;
          const resp = await fetch("https://www.figma.com/api/file/" + key + "/comments/" + args.commentId, {
            method: "PUT", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ resolved_at: new Date().toISOString() }),
          });
          const data = await resp.json();
          if (data.error) return { error: "Failed to resolve comment" };
          return { resolved: true };
        }
        case "versions": {
          const key = figma.fileKey;
          const limit = args.limit || 20;
          const resp = await fetch("https://www.figma.com/api/versions/" + key + "?page_size=" + limit, { credentials: "include" });
          const data = await resp.json();
          return (data.meta?.versions || []).map(v => ({ id: v.id, label: v.label, description: v.description, user: v.user?.handle, created: v.created_at }));
        }
        case "me": {
          return { user: typeof window !== "undefined" && window.INITIAL_OPTIONS?.user_data };
        }

        // === Component properties ===
        case "add-component-property": {
          const comp = await figma.getNodeByIdAsync(args.componentId);
          if (!comp || (comp.type !== "COMPONENT" && comp.type !== "COMPONENT_SET")) return { error: "Component not found" };
          comp.addComponentProperty(args.name, args.type || "BOOLEAN", args.defaultValue);
          return { id: comp.id, name: comp.name };
        }
        case "edit-component-property": {
          const comp = await figma.getNodeByIdAsync(args.componentId);
          if (!comp) return { error: "Component not found" };
          const defs = comp.componentPropertyDefinitions;
          const propKey = Object.keys(defs).find(k => k === args.name || k.startsWith(args.name + "#"));
          if (!propKey) return { error: "Property not found: " + args.name };
          const updates = {};
          if (args.defaultValue !== undefined) updates.defaultValue = args.defaultValue;
          if (args.preferredValues) updates.preferredValues = args.preferredValues;
          comp.editComponentProperty(propKey, updates);
          return { id: comp.id, name: comp.name };
        }
        case "delete-component-property": {
          const comp = await figma.getNodeByIdAsync(args.componentId);
          if (!comp) return { error: "Component not found" };
          const defs = comp.componentPropertyDefinitions;
          const propKey = Object.keys(defs).find(k => k === args.name || k.startsWith(args.name + "#"));
          if (!propKey) return { error: "Property not found: " + args.name };
          comp.deleteComponentProperty(propKey);
          return { id: comp.id, name: comp.name };
        }

        // === Path/Vector ===
        case "path-get": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "VECTOR") return { error: "Vector node not found" };
          return { paths: node.vectorPaths };
        }
        case "path-set": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "VECTOR") return { error: "Vector node not found" };
          node.vectorPaths = [{ windingRule: args.windingRule || "NONZERO", data: args.path }];
          return { updated: true };
        }
        case "screenshot": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : figma.currentPage;
          if (!node) return { error: "Node not found" };
          const bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: args.scale || 2 } });
          // Convert to base64
          return { base64: figma.base64Encode(bytes), format: "PNG" };
        }

        // === Page operations ===
        case "set.page": {
          const page = figma.root.children.find(p => p.name === args.name || p.id === args.id);
          if (!page) return { error: "Page not found: " + (args.name || args.id) };
          figma.currentPage = page;
          return { id: page.id, name: page.name };
        }

        // === Select ===
        case "select": {
          const nodes = [];
          for (const id of (args.ids || [])) {
            const n = await figma.getNodeByIdAsync(id);
            if (n) nodes.push(n);
          }
          figma.currentPage.selection = nodes;
          return { selected: nodes.length };
        }
        case "find": {
          const results = figma.currentPage.findAll(n => {
            if (args.name && !n.name.toLowerCase().includes(args.name.toLowerCase())) return false;
            if (args.type && n.type !== args.type) return false;
            return true;
          });
          return results.slice(0, args.limit || 50).map(n => ({
            id: n.id, name: n.name, type: n.type,
            x: Math.round(n.x), y: Math.round(n.y),
            width: Math.round(n.width), height: Math.round(n.height),
          }));
        }
        case "zoom-to": {
          const node = args.id ? await figma.getNodeByIdAsync(args.id) : null;
          if (node) {
            figma.viewport.scrollAndZoomIntoView([node]);
          }
          return { zoomed: true };
        }

        // === Comments (via internal fetch, no token needed) ===
        case "comments.list": {
          const key = figma.fileKey;
          const resp = await fetch("https://www.figma.com/api/file/" + key + "/comments", { credentials: "include" });
          const data = await resp.json();
          return (data.meta || []).map(c => ({ id: c.id, user: c.user?.handle, message: c.message, created: c.created_at }));
        }
        case "comments.add": {
          const key = figma.fileKey;
          const body = {
            file_key: key,
            message_meta: [{ t: args.message }],
            attachments: [],
            client_meta: { x: args.x || 100, y: args.y || 100, node_id: args.nodeId || "0:1", node_offset: { x: args.x || 100, y: args.y || 100 } },
          };
          const resp = await fetch("https://www.figma.com/api/file/" + key + "/comments", {
            method: "POST", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          const data = await resp.json();
          return { id: data.meta?.id, message: args.message };
        }

        // === Eval (escape hatch) ===
        case "eval": {
          const fn = new Function(args.code);
          return await fn();
        }

        // === Batch — execute multiple commands in one transaction ===
        case "batch": {
          const cmds = args.commands || [];
          const refMap = {};
          const results = [];
          function resolveRefs(a) {
            if (!a) return a;
            const resolved = {};
            for (const [k, v] of Object.entries(a)) {
              if (typeof v === "string" && v.startsWith("$") && refMap[v]) resolved[k] = refMap[v];
              else resolved[k] = v;
            }
            return resolved;
          }
          for (const cmd of cmds) {
            const resolvedArgs = resolveRefs(cmd.args);
            // Resolve parentId from ref
            if (resolvedArgs && resolvedArgs.parentId && resolvedArgs.parentId.startsWith("$") && refMap[resolvedArgs.parentId]) {
              resolvedArgs.parentId = refMap[resolvedArgs.parentId];
            }
            const r = await window.__figmaRpc(cmd.command, resolvedArgs);
            if (cmd.ref && r && r.id) refMap[cmd.ref] = r.id;
            results.push({ ref: cmd.ref || null, result: r });
          }
          return results;
        }

        // === Render: create-from-tree ===
        case "create-from-tree": {
          const SHORTHAND = {
            w: "width", h: "height", bg: "fill", rounded: "cornerRadius",
            p: "padding", gap: "spacing", size: "fontSize", font: "fontFamily",
            weight: "fontWeight", flex: "direction",
          };
          const DIR_MAP = { row: "HORIZONTAL", column: "VERTICAL", col: "VERTICAL", h: "HORIZONTAL", v: "VERTICAL" };

          async function applyProps(node, props, type) {
            if (!props) return;
            // Width/height
            if (props.width !== undefined && props.width !== "fill") node.resize(props.width, node.height || 100);
            if (props.height !== undefined && props.height !== "fill") node.resize(node.width || 100, props.height);
            if (props.width === "fill" && node.layoutAlign !== undefined) node.layoutAlign = "STRETCH";
            if (props.height === "fill" && node.layoutGrow !== undefined) node.layoutGrow = 1;
            // Fill/bg
            if (props.fill || props.bg) {
              const hex = String(props.fill || props.bg).replace("#", "");
              const r = parseInt(hex.substring(0, 2), 16) / 255;
              const g = parseInt(hex.substring(2, 4), 16) / 255;
              const b = parseInt(hex.substring(4, 6), 16) / 255;
              if (type === "text") {
                node.fills = [{ type: "SOLID", color: { r, g, b } }];
              } else {
                node.fills = [{ type: "SOLID", color: { r, g, b } }];
              }
            }
            // Corner radius
            if (props.cornerRadius !== undefined) node.cornerRadius = props.cornerRadius;
            if (props.rounded !== undefined) node.cornerRadius = props.rounded;
            if (props.radius !== undefined) node.cornerRadius = props.radius;
            // Stroke
            if (props.stroke) {
              const hex = String(props.stroke).replace("#", "");
              const r = parseInt(hex.substring(0, 2), 16) / 255;
              const g = parseInt(hex.substring(2, 4), 16) / 255;
              const b = parseInt(hex.substring(4, 6), 16) / 255;
              node.strokes = [{ type: "SOLID", color: { r, g, b } }];
              node.strokeWeight = props.strokeWeight || 1;
            }
            // Opacity
            if (props.opacity !== undefined) node.opacity = props.opacity;
            // Name
            if (props.name) node.name = props.name;
            // Rotation
            if (props.rotate !== undefined) node.rotation = props.rotate;
            // Clip
            if (props.overflow === "hidden" && node.clipsContent !== undefined) node.clipsContent = true;
          }

          async function applyLayout(frame, props) {
            if (!props) return;
            const dir = props.direction || props.flex;
            if (dir) {
              frame.layoutMode = DIR_MAP[dir] || "VERTICAL";
              frame.primaryAxisSizingMode = "AUTO";
              frame.counterAxisSizingMode = "AUTO";
            }
            if (props.spacing !== undefined || props.gap !== undefined) {
              frame.itemSpacing = props.spacing || props.gap || 0;
            }
            // Padding
            const pad = props.padding || props.p;
            if (pad !== undefined) {
              const v = typeof pad === "number" ? pad : 0;
              frame.paddingTop = frame.paddingBottom = frame.paddingLeft = frame.paddingRight = v;
            }
            if (props.pt !== undefined) frame.paddingTop = props.pt;
            if (props.pr !== undefined) frame.paddingRight = props.pr;
            if (props.pb !== undefined) frame.paddingBottom = props.pb;
            if (props.pl !== undefined) frame.paddingLeft = props.pl;
            if (props.px !== undefined) { frame.paddingLeft = props.px; frame.paddingRight = props.px; }
            if (props.py !== undefined) { frame.paddingTop = props.py; frame.paddingBottom = props.py; }
            // Alignment
            if (props.justify) {
              const map = { start: "MIN", center: "CENTER", end: "MAX", between: "SPACE_BETWEEN" };
              frame.primaryAxisAlignItems = map[props.justify] || "MIN";
            }
            if (props.items) {
              const map = { start: "MIN", center: "CENTER", end: "MAX" };
              frame.counterAxisAlignItems = map[props.items] || "MIN";
            }
            // Wrap
            if (props.wrap) frame.layoutWrap = "WRAP";
            // Min/max
            if (props.minW !== undefined) frame.minWidth = props.minW;
            if (props.maxW !== undefined) frame.maxWidth = props.maxW;
            if (props.minH !== undefined) frame.minHeight = props.minH;
            if (props.maxH !== undefined) frame.maxHeight = props.maxH;
          }

          async function buildNode(tree, parent) {
            if (!tree) return null;
            // Resolve shorthand prop names
            const props = {};
            if (tree.props) {
              for (const [k, v] of Object.entries(tree.props)) {
                props[SHORTHAND[k] || k] = v;
              }
            }
            const type = (tree.type || "frame").toLowerCase();
            let node;

            if (type === "text") {
              node = figma.createText();
              const family = props.fontFamily || props.font || "Inter";
              const style = props.fontStyle || "Regular";
              await figma.loadFontAsync({ family, style });
              const textContent = (tree.children || [])
                .filter(c => typeof c === "string" || typeof c === "number")
                .join("");
              node.characters = textContent || props.text || "";
              if (props.fontSize || props.size) node.fontSize = props.fontSize || props.size;
              if (props.fontWeight || props.weight) {
                const weightMap = { 100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
                const style = weightMap[props.fontWeight || props.weight] || String(props.fontWeight || props.weight);
                try { await figma.loadFontAsync({ family, style }); node.fontName = { family, style }; } catch {}
              }
              if (props.letterSpacing !== undefined) node.letterSpacing = { value: props.letterSpacing, unit: "PIXELS" };
              if (props.lineHeight !== undefined) node.lineHeight = { value: props.lineHeight, unit: "PIXELS" };
              if (props.textAlign) {
                const map = { left: "LEFT", center: "CENTER", right: "RIGHT", justify: "JUSTIFIED" };
                node.textAlignHorizontal = map[props.textAlign] || "LEFT";
              }
              await applyProps(node, props, "text");
            } else if (type === "rect" || type === "rectangle") {
              node = figma.createRectangle();
              const w = props.width || 100, h = props.height || 100;
              node.resize(w, h);
              await applyProps(node, props, "rect");
            } else if (type === "ellipse") {
              node = figma.createEllipse();
              const w = props.width || 100, h = props.height || 100;
              node.resize(w, h);
              await applyProps(node, props, "ellipse");
            } else if (type === "line") {
              node = figma.createLine();
              if (props.width) node.resize(props.width, 0);
              node.strokeWeight = props.strokeWeight || 1;
              if (props.stroke || props.fill || props.bg) {
                const hex = String(props.stroke || props.fill || props.bg).replace("#", "");
                const r = parseInt(hex.substring(0, 2), 16) / 255;
                const g = parseInt(hex.substring(2, 4), 16) / 255;
                const b = parseInt(hex.substring(4, 6), 16) / 255;
                node.strokes = [{ type: "SOLID", color: { r, g, b } }];
              }
              await applyProps(node, props, "line");
            } else {
              // frame, hstack, vstack, view
              node = figma.createFrame();
              const w = props.width || (type === "frame" && !props.direction && !props.flex ? 100 : undefined);
              const h = props.height || (type === "frame" && !props.direction && !props.flex ? 100 : undefined);
              if (w && h) node.resize(w, h);
              // Default layout based on type name
              if (type === "hstack") { props.direction = props.direction || "row"; }
              if (type === "vstack") { props.direction = props.direction || "column"; }
              if (type === "frame" && (props.direction || props.flex || props.gap !== undefined)) {
                // Has layout props, auto-layout frame
              }
              await applyLayout(node, props);
              await applyProps(node, props, "frame");
              // Build children
              const children = (tree.children || []).filter(c => typeof c === "object" && c !== null);
              for (const child of children) {
                await buildNode(child, node);
              }
            }

            if (props.name) node.name = props.name;
            if (parent) parent.appendChild(node);
            return node;
          }

          const tree = args.tree;
          if (!tree) return { __error: "No tree provided" };
          const root = await buildNode(tree, null);
          // Position
          if (args.x !== undefined) root.x = args.x;
          if (args.y !== undefined) root.y = args.y;
          // Append to parent or current page
          if (args.parentId) {
            const parent = await figma.getNodeByIdAsync(args.parentId);
            if (parent && "appendChild" in parent) parent.appendChild(root);
          } else {
            figma.currentPage.appendChild(root);
          }
          return { id: root.id, type: root.type, name: root.name };
        }

        // === Connectors (FigJam only) ===
        case "connector-create": {
          if (typeof figma.createConnector !== "function") return { error: "Connectors only work in FigJam files" };
          const conn = figma.createConnector();
          if (args.name) conn.name = args.name;
          const startNode = args.startId ? await figma.getNodeByIdAsync(args.startId) : null;
          const endNode = args.endId ? await figma.getNodeByIdAsync(args.endId) : null;
          if (startNode) conn.connectorStart = { endpointNodeId: startNode.id, magnet: args.startMagnet || "AUTO" };
          if (endNode) conn.connectorEnd = { endpointNodeId: endNode.id, magnet: args.endMagnet || "AUTO" };
          if (args.lineType) conn.connectorLineType = args.lineType;
          if (args.strokeWeight) conn.strokeWeight = args.strokeWeight;
          if (args.color) conn.strokes = [{ type: "SOLID", color: hexToRgb(args.color) }];
          if (args.cornerRadius && conn.cornerRadius !== undefined) conn.cornerRadius = args.cornerRadius;
          figma.currentPage.appendChild(conn);
          return { id: conn.id, name: conn.name, type: "CONNECTOR" };
        }
        case "connector-list": {
          const conns = figma.currentPage.findAll(n => n.type === "CONNECTOR");
          return conns.map(c => ({
            id: c.id, name: c.name,
            start: c.connectorStart, end: c.connectorEnd,
            strokeWeight: c.strokeWeight,
          }));
        }
        case "connector-get": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "CONNECTOR") return { error: "Connector not found" };
          return { id: node.id, name: node.name, start: node.connectorStart, end: node.connectorEnd, strokeWeight: node.strokeWeight, strokes: node.strokes };
        }
        case "connector-set": {
          const node = await figma.getNodeByIdAsync(args.id);
          if (!node || node.type !== "CONNECTOR") return { error: "Connector not found" };
          if (args.color) node.strokes = [{ type: "SOLID", color: hexToRgb(args.color) }];
          if (args.strokeWeight) node.strokeWeight = args.strokeWeight;
          if (args.lineType) node.connectorLineType = args.lineType;
          if (args.startId) { const sn = await figma.getNodeByIdAsync(args.startId); if (sn) node.connectorStart = { endpointNodeId: sn.id, magnet: args.startMagnet || "AUTO" }; }
          if (args.endId) { const en = await figma.getNodeByIdAsync(args.endId); if (en) node.connectorEnd = { endpointNodeId: en.id, magnet: args.endMagnet || "AUTO" }; }
          return { id: node.id, name: node.name };
        }

        default:
          return { error: "Unknown command: " + command };
      }
    } catch (e) {
      return { __error: e.message || String(e) };
    }
  };

  // Helper: hex color → RGB {r, g, b} (0-1 range)
  window.__figmaHexToRgb = function(hex) {
    hex = String(hex).replace("#", "");
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    const result = {
      r: parseInt(hex.substring(0, 2), 16) / 255,
      g: parseInt(hex.substring(2, 4), 16) / 255,
      b: parseInt(hex.substring(4, 6), 16) / 255,
    };
    if (hex.length === 8) result.a = parseInt(hex.substring(6, 8), 16) / 255;
    return result;
  };
  // Make hexToRgb available inside the RPC
  var hexToRgb = window.__figmaHexToRgb;
}
true;
`;

module.exports = { RPC_VERSION, RPC_CODE };
