"use strict";

function firstNodeId(result, rest) {
  if (Array.isArray(result) && result.length > 0) {
    const first = result[0];
    if (typeof first === "string") return first;
    if (first && typeof first === "object") return first.id || first.nodeId || "<node-id>";
  }
  if (result && typeof result === "object") {
    if (result.id) return result.id;
    if (result.nodeId) return result.nodeId;
    if (result.node && result.node.id) return result.node.id;
  }
  return (rest || []).find((a) => /^\d+:\d+$/.test(a)) || "<node-id>";
}

function isEmptyResult(result) {
  if (Array.isArray(result)) return result.length === 0;
  if (result && typeof result === "object") {
    for (const key of ["items", "nodes", "components", "styles", "variables", "pages", "comments", "results"]) {
      if (Array.isArray(result[key])) return result[key].length === 0;
    }
    if (typeof result.count === "number") return result.count === 0;
  }
  return false;
}

function successHint(sub, rest, result) {
  const id = firstNodeId(result, rest);
  const empty = isEmptyResult(result);

  switch (sub) {
    case "status":
      return "Next: lens-figma tree 2 (see page structure) or lens-figma pages. If not connected, open Figma Desktop or run lens-figma plugin-server and open Lens Bridge in Figma.";
    case "tree":
      return "Next: lens-figma inspect " + id + " (pick an id from the tree above) or lens-figma find <name>";
    case "selection": {
      const selected = Array.isArray(result) ? result : result && result.id ? [result] : [];
      const first = selected[0];
      const firstId = typeof first === "string" ? first : first && first.id;
      return firstId
        ? "Next: lens-figma inspect " + firstId + " (or screenshot " + firstId + ")"
        : "Nothing selected. Select a node in Figma, or search: lens-figma find <name>";
    }
    case "inspect":
      return "Next: lens-figma screenshot " + id + " (verify visually) or modify: lens-figma set.fill " + id + " #hex";
    case "components":
      return empty
        ? "No components on this page. Try: lens-figma all-components (or list pages: lens-figma pages)"
        : "Next: lens-figma inspect " + id + " (or create.instance <component-id>)";
    case "all-components":
      return empty
        ? "No components in this file. Create one: lens-figma component.create <node-id>"
        : "Next: lens-figma inspect " + id + " (or create.instance <component-id>)";
    case "styles":
      return empty
        ? "No styles found. Try: lens-figma variables (or fonts: lens-figma fonts)"
        : "Next: lens-figma variables (or bind a style with lens-figma set.fill <node-id> #hex)";
    case "variables":
      return empty
        ? "No variables on this page. Try: lens-figma collection.list"
        : "Next: lens-figma bindings " + id + " (or variable.get <var-id>)";
    case "pages":
      return "Next: lens-figma set.page <name> (or lens-figma tree 2)";
    case "fonts":
      return "Next: lens-figma fonts.used (or set.font <node-id>)";
    case "find":
    case "query":
    case "find-page":
    case "find-at":
      return empty
        ? "No matches. Try a broader search: lens-figma tree 4 (or drop --type)"
        : "Next: lens-figma inspect " + id + " (or children " + id + ")";
    case "screenshot":
      return "Next: lens-figma inspect " + id + " (or export.jsx " + id + ")";
    case "snapshot":
      return "Next: lens-figma inspect " + id + " (or eval <code> for computed values)";
    case "ancestors":
    case "children":
    case "bindings":
    case "bounds":
    case "viewport":
    case "page.bounds":
    case "fonts.used":
      return "Next: lens-figma inspect " + id + " (or tree 2 for the full structure)";
    case "export":
    case "export.svg":
    case "export.selection":
      return "Exported. Next: open the file or lens-figma screenshot " + id + " to check the result";
    case "analyze.colors":
    case "analyze.typography":
    case "analyze.spacing":
    case "analyze.clusters":
      return "Next: lens-figma lint.run (or inspect " + id + ")";
    case "lint":
    case "lint.run":
      return "Next: lens-figma inspect <node-id> on flagged nodes (or screenshot " + id + " to verify)";
    case "lint.rules":
      return "Next: lens-figma lint.run [node-id] [--preset=recommended]";
    case "comments":
    case "comments.list":
      return empty
        ? 'No comments yet. Add one: lens-figma comment.add "<message>"'
        : "Next: lens-figma comment.resolve <comment-id> (or comment.add)";
    case "comment.add":
    case "comments.add":
      return "Next: lens-figma comments (list) or comment.delete <comment-id>";
    case "comment.delete":
    case "comment.resolve":
      return "Next: lens-figma comments (list remaining)";
    case "versions":
      return "Next: lens-figma inspect " + id + " (or export " + id + ")";
    case "me":
      return "Next: lens-figma status (connection) or lens-figma tree 2";
    case "diff.preview":
    case "diff.patch":
    case "diff.apply":
    case "diff.pixels":
    case "diff.code":
      return "Next: inspect both nodes with lens-figma inspect <node-id> (or screenshot <node-id>)";
    case "path.get":
    case "path.set":
    case "path.move":
    case "path.scale":
    case "path.flip":
      return "Next: lens-figma inspect " + id + " (or screenshot " + id + ")";
    case "render":
    case "batch":
    case "import.svg":
    case "combine-variants":
      return "Next: lens-figma tree 2 (or inspect " + id + ")";
    case "connector.create":
    case "connector.set":
    case "connector.get":
    case "connector.list":
      return "Next: lens-figma connector.list (or inspect " + id + ")";
    case "daemon": {
      const action = (rest || [])[0];
      if (action === "start") return "Next: lens-figma status (then lens-figma tree 2)";
      if (action === "stop") return "Restart with: lens-figma daemon start";
      if (action === "logs") return "Next: lens-figma daemon status";
      return "Next: lens-figma status (or lens-figma tree 2)";
    }
    case "plugin-status": {
      const text = JSON.stringify(result || "");
      if (/not running|not connected|false/i.test(text)) {
        return "Next: lens-figma plugin-server (then Figma → Plugins → Development → Lens Bridge)";
      }
      return "Next: lens-figma tree 2 (or lens-figma status)";
    }
    default:
      break;
  }

  if (/^create\./.test(sub) || sub === "style.create-paint" || sub === "style.create-text" || sub === "style.create-effect") {
    return "Next: lens-figma inspect " + id + " (or screenshot " + id + " to verify the new node)";
  }
  if (/^set\./.test(sub) || sub === "variable.create" || sub === "variable.set" || sub === "variable.delete" || sub === "variable.bind"
    || sub === "collection.create" || sub === "collection.delete" || sub === "rename" || sub === "move" || sub === "resize"
    || sub === "delete" || sub === "clone" || sub === "duplicate" || sub === "group" || sub === "ungroup" || sub === "flatten"
    || sub === "component.create" || sub === "component.detach" || sub === "component.add-prop" || sub === "component.edit-prop"
    || sub === "component.delete-prop" || sub === "autolayout" || sub === "replace" || sub === "boolean" || sub === "arrange" || sub === "select") {
    return "Verify visually: lens-figma screenshot " + id + " (or inspect " + id + ")";
  }
  if (sub === "variable.get" || sub === "variable.find" || sub === "collection.list" || sub === "collection.get") {
    return empty
      ? "Nothing found. Try: lens-figma collection.list (or lens-figma variables)"
      : "Next: lens-figma variable.bind <node-id> --field <field> --variableId <var-id>";
  }
  return "Next: lens-figma status (connection) or lens-figma help (all commands)";
}

function errorHint(sub, rest, message) {
  const text = String(message || "");
  if (/connect|ECONNREFUSED|not running|not available|transport|CDP|plugin server|debug|socket|timeout/i.test(text)) {
    return "Recovery: check the connection with lens-figma status; open Figma Desktop or run lens-figma plugin-server, then retry.";
  }
  if (/not found|no node|no path data/i.test(text)) {
    return "Recovery: find the node id with lens-figma tree 3 or lens-figma find <name>, then retry.";
  }
  if (/requires|must provide|missing|invalid argument|unknown command/i.test(text)) {
    return "Run lens-figma help for command syntax and required arguments.";
  }
  return "Run lens-figma status to check the connection, or lens-figma help for usage.";
}

module.exports = { successHint, errorHint };
