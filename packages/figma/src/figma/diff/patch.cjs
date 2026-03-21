function createPatchHelpers(deps = {}) {
  const cdpCommand = deps.cdpCommand;

  function parsePatch(patchStr) {
    const entries = [];
    const chunks = patchStr.split(/\n(?=--- )/);
    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      const lines = chunk.split("\n");
      const fromLine = lines.find((l) => l.startsWith("--- "));
      const toLine = lines.find((l) => l.startsWith("+++ "));
      if (!fromLine || !toLine) continue;

      const fromPath = fromLine.replace("--- ", "");
      const toPath = toLine.replace("+++ ", "");
      const isCreate = fromPath === "/dev/null";
      const isDelete = toPath === "/dev/null";
      const idMatch = (isCreate ? toPath : fromPath).match(/#([\d:]+)/);
      const nodeId = idMatch ? idMatch[1] : null;
      const changes = {};
      for (const l of lines) {
        if (l.startsWith("+") && !l.startsWith("+++")) {
          const [key, ...valParts] = l.substring(1).split(": ");
          changes[key] = valParts.join(": ");
        }
      }
      entries.push({ fromPath, toPath, nodeId, isCreate, isDelete, changes });
    }
    return entries;
  }

  async function applyPatchEntry(entry) {
    if (entry.isDelete && entry.nodeId) {
      await cdpCommand("delete", { id: entry.nodeId });
      return "deleted";
    }
    if (entry.isCreate) return "skipped (create not yet supported)";
    if (!entry.nodeId) return "skipped (no node ID)";

    const c = entry.changes;
    if (c.fill) await cdpCommand("set-fill", { id: entry.nodeId, color: c.fill });
    if (c.stroke) await cdpCommand("set-stroke", { id: entry.nodeId, color: c.stroke });
    if (c.opacity) await cdpCommand("set-opacity", { id: entry.nodeId, opacity: parseFloat(c.opacity) });
    if (c.radius) await cdpCommand("set-radius", { id: entry.nodeId, radius: parseInt(c.radius) });
    if (c.size) {
      const [w, h] = c.size.split(" ").map(Number);
      await cdpCommand("resize", { id: entry.nodeId, width: w, height: h });
    }
    if (c.pos) {
      const [x, y] = c.pos.split(" ").map(Number);
      await cdpCommand("move", { id: entry.nodeId, x, y });
    }
    if (c.text) {
      try { await cdpCommand("set-text", { id: entry.nodeId, text: JSON.parse(c.text) }); } catch {}
    }
    return "applied";
  }

  return {
    parsePatch,
    applyPatchEntry,
  };
}

module.exports = { createPatchHelpers };
