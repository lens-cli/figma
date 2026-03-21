function createDiffCore(deps = {}) {
  const rgbToHex = deps.rgbToHex;

  function serializeNode(node) {
    if (!node) return "";
    const lines = [];
    lines.push(`type: ${node.type}`);
    if (node.name) lines.push(`name: ${node.name}`);
    if (node.width || node.height) lines.push(`size: ${Math.round(node.width || 0)} ${Math.round(node.height || 0)}`);
    if (node.x || node.y) lines.push(`pos: ${Math.round(node.x || 0)} ${Math.round(node.y || 0)}`);
    if (node.fills && Array.isArray(node.fills) && node.fills.length > 0) {
      const f = node.fills[0];
      if (f.type === "SOLID" && f.color) lines.push(`fill: ${rgbToHex(f.color.r, f.color.g, f.color.b)}`);
    }
    if (node.strokes && Array.isArray(node.strokes) && node.strokes.length > 0) {
      const s = node.strokes[0];
      if (s.type === "SOLID" && s.color) lines.push(`stroke: ${rgbToHex(s.color.r, s.color.g, s.color.b)}`);
      if (node.strokeWeight) lines.push(`strokeWeight: ${node.strokeWeight}`);
    }
    if (node.opacity !== undefined && node.opacity < 1) lines.push(`opacity: ${node.opacity}`);
    if (node.cornerRadius && node.cornerRadius > 0) lines.push(`radius: ${Math.round(node.cornerRadius)}`);
    if (node.blendMode && node.blendMode !== "NORMAL" && node.blendMode !== "PASS_THROUGH") lines.push(`blendMode: ${node.blendMode}`);
    if (node.rotation && node.rotation !== 0) lines.push(`rotation: ${Math.round(node.rotation)}`);
    if (node.clipsContent) lines.push(`clipsContent: true`);
    if (node.layoutMode) lines.push(`layoutMode: ${node.layoutMode}`);
    if (node.itemSpacing) lines.push(`spacing: ${node.itemSpacing}`);
    if (node.characters) lines.push(`text: ${JSON.stringify(node.characters)}`);
    if (node.fontSize) lines.push(`fontSize: ${node.fontSize}`);
    if (node.fontName) lines.push(`font: ${node.fontName.family} ${node.fontName.style}`);
    if (node.effects && Array.isArray(node.effects) && node.effects.length > 0) {
      for (const e of node.effects) {
        if (e.type && e.visible !== false) {
          const parts = [`effect: ${e.type}`];
          if (e.radius !== undefined) parts.push(`r=${e.radius}`);
          if (e.color) parts.push(`c=${rgbToHex(e.color.r, e.color.g, e.color.b)}`);
          if (e.color && e.color.a !== undefined) parts.push(`o=${e.color.a}`);
          if (e.offset) parts.push(`x=${e.offset.x} y=${e.offset.y}`);
          if (e.spread !== undefined) parts.push(`s=${e.spread}`);
          lines.push(parts.join(" "));
        }
      }
    }
    return lines.join("\n");
  }

  function flattenTree(node, parentPath = "") {
    const map = new Map();
    if (!node) return map;
    const nodePath = parentPath ? `${parentPath}/${node.name || node.type}` : `/${node.name || node.type}`;
    map.set(nodePath, { id: node.id, serialized: serializeNode(node) });
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        const childMap = flattenTree(child, nodePath);
        for (const [k, v] of childMap) map.set(k, v);
      }
    }
    return map;
  }

  function myersDiff(oldLines, newLines) {
    const N = oldLines.length, M = newLines.length;
    const MAX = N + M;
    if (MAX === 0) return [];

    const V = new Array(2 * MAX + 1).fill(0);
    const trace = [];

    for (let d = 0; d <= MAX; d++) {
      trace.push([...V]);
      for (let k = -d; k <= d; k += 2) {
        let x;
        if (k === -d || (k !== d && V[k - 1 + MAX] < V[k + 1 + MAX])) {
          x = V[k + 1 + MAX];
        } else {
          x = V[k - 1 + MAX] + 1;
        }
        let y = x - k;
        while (x < N && y < M && oldLines[x] === newLines[y]) { x++; y++; }
        V[k + MAX] = x;
        if (x >= N && y >= M) return backtrack(trace, oldLines, newLines, MAX);
      }
    }
    return [];
  }

  function backtrack(trace, oldLines, newLines, MAX) {
    const edits = [];
    let x = oldLines.length, y = newLines.length;

    for (let d = trace.length - 1; d >= 0; d--) {
      const V = trace[d];
      const k = x - y;
      let prevK;
      if (k === -d || (k !== d && V[k - 1 + MAX] < V[k + 1 + MAX])) prevK = k + 1;
      else prevK = k - 1;
      const prevX = V[prevK + MAX];
      const prevY = prevX - prevK;

      while (x > prevX && y > prevY) {
        x--; y--;
        edits.unshift({ type: " ", line: oldLines[x] });
      }

      if (d > 0) {
        if (x === prevX) {
          y--;
          edits.unshift({ type: "+", line: newLines[y] });
        } else {
          x--;
          edits.unshift({ type: "-", line: oldLines[x] });
        }
      }
    }
    return edits;
  }

  function formatUnifiedDiff(fromLabel, toLabel, edits) {
    if (edits.length === 0) return "";
    let oldCount = 0, newCount = 0;
    for (const e of edits) {
      if (e.type === " " || e.type === "-") oldCount++;
      if (e.type === " " || e.type === "+") newCount++;
    }

    const lines = [];
    lines.push(`--- ${fromLabel}`);
    lines.push(`+++ ${toLabel}`);
    lines.push(`@@ -1,${oldCount} +1,${newCount} @@`);
    for (const e of edits) lines.push(`${e.type}${e.line}`);
    return lines.join("\n");
  }

  function createTreeDiff(fromMap, toMap, fromLabel, toLabel) {
    const allPaths = new Set([...fromMap.keys(), ...toMap.keys()]);
    const patches = [];

    for (const p of [...allPaths].sort()) {
      const from = fromMap.get(p);
      const to = toMap.get(p);

      if (!from && to) {
        const lines = to.serialized.split("\n");
        patches.push(`--- /dev/null\n+++ ${p} #${to.id}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => "+" + l).join("\n")}`);
      } else if (from && !to) {
        const lines = from.serialized.split("\n");
        patches.push(`--- ${p} #${from.id}\n+++ /dev/null\n@@ -1,${lines.length} +0,0 @@\n${lines.map((l) => "-" + l).join("\n")}`);
      } else if (from && to && from.serialized !== to.serialized) {
        const edits = myersDiff(from.serialized.split("\n"), to.serialized.split("\n"));
        if (edits.length > 0) patches.push(formatUnifiedDiff(`${p} #${from.id}`, `${p} #${to.id}`, edits));
      }
    }

    return patches.join("\n\n");
  }

  return {
    serializeNode,
    flattenTree,
    myersDiff,
    formatUnifiedDiff,
    createTreeDiff,
  };
}

module.exports = { createDiffCore };
