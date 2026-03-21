function createDaemonWorker(state, deps = {}) {
  const fs = deps.fs || require("fs");
  const net = deps.net || require("net");
  const processRef = deps.processRef || process;
  const daemonLog = deps.daemonLog;
  const cdpCommand = deps.cdpCommand;
  const closeCDP = deps.closeCDP;

  async function runDaemonWorker() {
    daemonLog("Starting daemon worker...");
    state.cleanupEndpoint(state.figmaDaemonSock);

    try {
      const status = await cdpCommand("status");
      daemonLog(`Connected to Figma: ${status.fileName || "unknown file"}`);
    } catch (err) {
      daemonLog(`Failed to connect to Figma: ${err.message}`);
      processRef.exit(1);
      return;
    }

    const server = net.createServer((socket) => {
      let buffer = "";

      socket.on("data", async (data) => {
        buffer += data.toString();
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const req = JSON.parse(line);
            const resp = { id: req.id, ok: true };
            try {
              resp.result = await cdpCommand(req.command, req.args || {});
            } catch (e) {
              resp.ok = false;
              resp.error = e.message || String(e);
            }
            socket.write(JSON.stringify(resp) + "\n");
          } catch {
            socket.write(JSON.stringify({ id: "error", ok: false, error: "Invalid JSON" }) + "\n");
          }
        }
      });

      socket.on("error", () => {});
    });

    server.listen(state.figmaDaemonSock, () => {
      fs.writeFileSync(state.figmaDaemonPid, String(processRef.pid));
      daemonLog(`Daemon listening on ${state.figmaDaemonSock} (PID ${processRef.pid})`);
    });

    server.on("error", (err) => {
      daemonLog(`Server error: ${err.message}`);
      processRef.exit(1);
    });

    const shutdown = () => {
      daemonLog("Shutting down...");
      closeCDP();
      state.cleanupEndpoint(state.figmaDaemonSock);
      try {
        fs.unlinkSync(state.figmaDaemonPid);
      } catch {}
      processRef.exit(0);
    };
    processRef.on("SIGINT", shutdown);
    processRef.on("SIGTERM", shutdown);
  }

  return { runDaemonWorker };
}

module.exports = { createDaemonWorker };
