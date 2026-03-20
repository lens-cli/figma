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

    state.transport = "browser";
    return state.transport;
  }

  return { getTransport };
}

module.exports = { createAutoDetectTransport };
