const { sendTool: defaultSendTool } = require("@lens-cli/lens/client");

function createBrowserTransport(state, deps = {}) {
  const sendTool = deps.sendTool || defaultSendTool;

  function sendLensCommand(toolName, toolArgs = {}, timeout = 10000) {
    return sendTool(toolName, toolArgs, {
      socketPath: state.socketPath,
      timeout,
      tabId: state.globalOpts?.tabId,
      windowId: state.globalOpts?.windowId,
    });
  }

  function extractContent(resp) {
    if (!resp) return null;
    if (resp.result?.content?.[0]?.text) return resp.result.content[0].text;
    if (resp.result?.text) return resp.result.text;
    if (resp.result?.accessibilityTree) return resp.result.accessibilityTree;
    if (resp.result?.layoutContent) return resp.result.layoutContent;
    if (typeof resp.result === "string") return resp.result;
    return resp.result;
  }

  return {
    sendLensCommand,
    extractContent,
  };
}

module.exports = { createBrowserTransport };
