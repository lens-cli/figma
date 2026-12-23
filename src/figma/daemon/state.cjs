function createDaemonStateHelpers(state, deps = {}) {
  const fs = deps.fs || require("fs");
  const processRef = deps.processRef || process;

  function daemonLog(msg) {
    const ts = new Date().toISOString();
    try {
      fs.appendFileSync(state.figmaDaemonLog, `[${ts}] ${msg}\n`);
    } catch {}
  }

  function isDaemonRunning() {
    if (!fs.existsSync(state.figmaDaemonPid)) return false;
    const pid = parseInt(fs.readFileSync(state.figmaDaemonPid, "utf-8"));
    try {
      processRef.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  function getDaemonInfo() {
    if (!isDaemonRunning()) return null;
    return {
      pid: parseInt(fs.readFileSync(state.figmaDaemonPid, "utf-8")),
      socket: state.figmaDaemonSock,
      log: state.figmaDaemonLog,
    };
  }

  function stopDaemon() {
    if (!fs.existsSync(state.figmaDaemonPid)) return false;
    const pid = parseInt(fs.readFileSync(state.figmaDaemonPid, "utf-8"));
    try {
      processRef.kill(pid, "SIGTERM");
    } catch {}
    state.cleanupEndpoint(state.figmaDaemonSock);
    try {
      fs.unlinkSync(state.figmaDaemonPid);
    } catch {}
    return true;
  }

  return {
    daemonLog,
    isDaemonRunning,
    getDaemonInfo,
    stopDaemon,
  };
}

module.exports = { createDaemonStateHelpers };
