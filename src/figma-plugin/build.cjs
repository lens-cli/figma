#!/usr/bin/env node
/**
 * Build script: consumes the shared Figma RPC contract and generates code.js
 * for the companion Figma plugin. Applies necessary adaptations:
 *   - window.__figmaRpc(...) → handleRpc(...)
 *   - window.INITIAL_OPTIONS → figma.currentUser
 *   - window.__figmaHexToRgb → local hexToRgb function
 *   - fetch() calls → delegateToUI() for comments/versions
 *   - Wraps in plugin sandbox boilerplate
 *
 * Usage: node build.cjs [output-path]
 */

const fs = require("fs");
const path = require("path");
const { RPC_CODE, RPC_VERSION } = require("../figma/rpc-contract.cjs");

const outputPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, "code.js");
let rpcBody = RPC_CODE;
const rpcVersion = String(RPC_VERSION);

// Strip the outer wrapper — we just want the switch body
// Remove: if (typeof window.__figmaRpc ... ) { ... window.__figmaRpc = async function(command, args) { try { switch (command) {
const switchStart = rpcBody.indexOf("switch (command) {");
if (switchStart === -1) { console.error("Could not find switch statement"); process.exit(1); }

// The contract wraps the switch in its own try/catch, so the switch closes on the
// first "} catch" after it. Ending at the hexToRgb definition instead swallowed that
// catch and produced a duplicate catch clause in the generated plugin.
const switchEndMarker = "\n      }\n    } catch (e) {";
const switchEnd = rpcBody.indexOf(switchEndMarker, switchStart);
if (switchEnd === -1) { console.error("Could not find the end of the switch statement"); process.exit(1); }
const switchBody = rpcBody.substring(switchStart, switchEnd + "\n      }".length);

// Also extract hexToRgb function body
const hexToRgbStart = rpcBody.indexOf("window.__figmaHexToRgb = function(hex)");
let hexToRgbEnd = rpcBody.indexOf("\n  var hexToRgb = window.__figmaHexToRgb;");
if (hexToRgbEnd === -1) hexToRgbEnd = rpcBody.indexOf("var hexToRgb = window.__figmaHexToRgb;");
const hexToRgbSection = rpcBody.substring(hexToRgbStart, hexToRgbEnd);

// Now apply transformations to the switch body
let switchCode = switchBody;

// 0. Unescape template literal escapes (\\n → \n, \\[ → \[, etc.)
// RPC_CODE is inside a backtick template literal, so \\ in source becomes \ at runtime
// But we extracted raw source text, so we need to unescape
switchCode = switchCode.replace(/\\\\n/g, "\\n");
switchCode = switchCode.replace(/\\\\t/g, "\\t");
switchCode = switchCode.replace(/\\\\r/g, "\\r");
// Fix regex patterns: \\[ → \[, \\w → \w, \\s → \s, \\d → \d, \\] → \]
// Use RegExp constructor here because the equivalent regex literal is brittle under newer Node parsers.
switchCode = switchCode.replace(new RegExp("\\\\\\\\\\\\([\\[\\]wWsSdD.*+?(){}|^$])", "g"), "\\\\$1");

// 1. Replace window.__figmaRpc calls with handleRpc (for batch command)
switchCode = switchCode.replace(/await window\.__figmaRpc\(/g, "await handleRpc(");
switchCode = switchCode.replace(/window\.__figmaRpc\(/g, "handleRpc(");

// 2. Replace window.INITIAL_OPTIONS with figma.currentUser
switchCode = switchCode.replace(
  /return \{ user: typeof window !== "undefined" && window\.INITIAL_OPTIONS\?\.user_data \};/g,
  "return { user: figma.currentUser };"
);

// 3. Replace hexToRgb references
switchCode = switchCode.replace(/window\.__figmaHexToRgb/g, "hexToRgb");

// 4. Replace fetch-based comments/versions with delegateToUI
// These case bodies used to end in `return { ... };`, which let a lazy rewrite regex stop
// on its own case. They now end in `.map(...)`, so the tails ran forward and deleted the
// following case. Cut each case at its own closing brace instead.
function replaceCase(source, command, body) {
  const start = source.indexOf(`case "${command}": {`);
  if (start === -1) { console.error("Could not find case: " + command); process.exit(1); }
  const caseEnd = source.indexOf("\n        }", start);
  if (caseEnd === -1) { console.error("Could not find end of case: " + command); process.exit(1); }
  return source.slice(0, start) + body + source.slice(caseEnd + "\n        }".length);
}

switchCode = replaceCase(switchCode, "comments.list", `case "comments.list": {
          return await delegateToUI("comments.list", { fileKey: figma.fileKey });
        }`);

switchCode = replaceCase(switchCode, "comments.add", `case "comments.add": {
          return await delegateToUI("comments.add", { fileKey: figma.fileKey, message: args.message, position: args.position });
        }`);

switchCode = replaceCase(switchCode, "comments.delete", `case "comments.delete": {
          return await delegateToUI("comments.delete", { fileKey: figma.fileKey, commentId: args.commentId });
        }`);

switchCode = replaceCase(switchCode, "comments.resolve", `case "comments.resolve": {
          return await delegateToUI("comments.resolve", { fileKey: figma.fileKey, commentId: args.commentId });
        }`);

switchCode = replaceCase(switchCode, "versions", `case "versions": {
          return await delegateToUI("versions", { fileKey: figma.fileKey, limit: args.limit });
        }`);

// 5. Replace createImageAsync(url) with delegateToUI for image fetch
// The plugin sandbox has no network access, and ui.html already serves "fetch-image".
// The contract orders scaleMode before imageHash, so match either order.
switchCode = switchCode.replace(
  /const image = await figma\.createImageAsync\(args\.url\);\s*\n\s*node\.fills = \[\{ type: "IMAGE",[^}]*imageHash: image\.hash[^}]*\}\];/,
  `var imgData = await delegateToUI("fetch-image", { url: args.url });
          var imgBytes = Uint8Array.from(atob(imgData.base64), function(c) { return c.charCodeAt(0); });
          var image = figma.createImage(imgBytes);
          node.fills = [{ type: "IMAGE", scaleMode: args.scaleMode || "FILL", imageHash: image.hash }];`
);

// Build the final code.js
const output = `// Lens CLI Bridge — Figma Plugin Sandbox
// RPC handler — keep in sync with RPC_CODE in figma.cjs (RPC_VERSION=${rpcVersion})
// Generated by: node native/figma-plugin/build.js

figma.showUI(__html__, { visible: false, width: 0, height: 0 });

// Hex to RGB conversion
function hexToRgb(hex) {
  hex = String(hex).replace("#", "");
  if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
  return {
    r: parseInt(hex.substring(0, 2), 16) / 255,
    g: parseInt(hex.substring(2, 4), 16) / 255,
    b: parseInt(hex.substring(4, 6), 16) / 255,
  };
}

// Delegation to UI iframe for fetch-dependent operations (comments, versions, images)
var _delegationId = 0;
var _delegationPending = new Map();

function delegateToUI(command, args) {
  return new Promise(function(resolve, reject) {
    var id = ++_delegationId;
    var timer = setTimeout(function() {
      _delegationPending.delete(id);
      reject(new Error("UI delegation timeout: " + command));
    }, 15000);
    _delegationPending.set(id, { resolve: resolve, reject: reject, timer: timer });
    figma.ui.postMessage({ type: "DELEGATE", id: id, command: command, args: args });
  });
}

// Main RPC handler — same logic as RPC_CODE in figma.cjs
async function handleRpc(command, args) {
  try {
    ${switchCode}
  } catch (e) {
    return { __error: e.message || String(e) };
  }
}

// Message handler: receives RPC requests from UI (which gets them from CLI WebSocket)
figma.ui.onmessage = async function(msg) {
  if (msg.type === "RPC_REQUEST") {
    var id = msg.id;
    try {
      var result = await handleRpc(msg.command, msg.args || {});
      figma.ui.postMessage({ type: "RPC_RESPONSE", id: id, result: result });
    } catch (e) {
      figma.ui.postMessage({ type: "RPC_RESPONSE", id: id, error: e.message || String(e) });
    }
    return;
  }

  if (msg.type === "DELEGATE_RESPONSE") {
    var pending = _delegationPending.get(msg.id);
    if (pending) {
      _delegationPending.delete(msg.id);
      clearTimeout(pending.timer);
      if (msg.error) pending.reject(new Error(msg.error));
      else pending.resolve(msg.result);
    }
    return;
  }

  if (msg.type === "PLUGIN_CLOSE") {
    figma.closePlugin();
    return;
  }
};
`;

fs.writeFileSync(outputPath, output);
console.log("Generated code.js (" + output.split("\\n").length + " lines) from RPC_VERSION=" + rpcVersion);
