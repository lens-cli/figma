const { resolveSocketPath } = require("@lens-cli/lens/client");
const {
  cleanupEndpoint,
  getFigmaDaemonEndpoint,
  getFigmaLogPath,
  getFigmaPidPath,
  getFigmaPluginEndpoint,
} = require("../runtime-paths.cjs");

function createTransportState(overrides = {}) {
  return {
    socketPath: overrides.socketPath || resolveSocketPath(),
    globalOpts: overrides.globalOpts || {},
    transport: overrides.transport || null,
    isDaemonWorker: overrides.isDaemonWorker || false,

    figmaDaemonSock: overrides.figmaDaemonSock || getFigmaDaemonEndpoint(),
    figmaDaemonPid: overrides.figmaDaemonPid || getFigmaPidPath(),
    figmaDaemonLog: overrides.figmaDaemonLog || getFigmaLogPath(),
    pluginIpcSock: overrides.pluginIpcSock || getFigmaPluginEndpoint(),
    pluginWsPort: overrides.pluginWsPort || Number(process.env.LENS_FIGMA_PLUGIN_PORT) || 18412,
    pluginWsHost: overrides.pluginWsHost || process.env.LENS_FIGMA_PLUGIN_HOST || "127.0.0.1",
    cdpPort: overrides.cdpPort || 9222,

    cdpWs: null,
    cdpTarget: null,
    cdpMsgId: 0,
    cdpPending: new Map(),
    rpcInjected: false,

    pluginWsServer: null,
    pluginIpcServer: null,
    pluginClient: null,
    pluginConnected: false,
    pluginPending: new Map(),
    pluginRpcId: 0,

    cleanupEndpoint,
  };
}

module.exports = { createTransportState };
