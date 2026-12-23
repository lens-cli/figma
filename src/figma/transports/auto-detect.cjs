function createAutoDetectTransport(state, deps = {}) {
  const isCDPAvailable = deps.isCDPAvailable;
  const isPluginServerRunning = deps.isPluginServerRunning;

  async function getTransport() {
    if (state.transport) return state.transport;

    if (await isCDPAvailable()) {
      state.transport = "cdp";
      return state.transport;
    }

    if (state.pluginConnected || isPluginServerRunning()) {
      state.transport = "plugin";
      return state.transport;
    }

    throw new Error("No Figma transport is available. Start Figma Desktop with CDP or connect the companion plugin.");
  }

  return { getTransport };
}

module.exports = { createAutoDetectTransport };
