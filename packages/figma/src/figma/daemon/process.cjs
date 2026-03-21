function createDaemonProcessController(state, deps = {}) {
  const spawn = deps.spawn || require("child_process").spawn;
  const isDaemonRunning = deps.isDaemonRunning;
  const filename = deps.filename;
  const processRef = deps.processRef || process;

  function startDaemonProcess() {
    const child = spawn(processRef.execPath, [filename, "daemon", "--worker"], {
      detached: true,
      stdio: "ignore",
      env: { ...processRef.env, LENS_SOCKET: state.socketPath },
    });
    child.unref();
    return new Promise((resolve) => {
      let checks = 0;
      const iv = setInterval(() => {
        checks++;
        if (isDaemonRunning()) {
          clearInterval(iv);
          resolve(true);
        } else if (checks > 20) {
          clearInterval(iv);
          resolve(false);
        }
      }, 100);
    });
  }

  return { startDaemonProcess };
}

module.exports = { createDaemonProcessController };
