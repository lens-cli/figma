const FIGMA_LIFECYCLE_COMMANDS = new Set(["daemon", "plugin-server", "plugin-status"]);
const TERMINAL = { __terminal: true };

function canHandleFigmaLifecycleCommand(sub) {
  return FIGMA_LIFECYCLE_COMMANDS.has(sub);
}

async function runFigmaLifecycleCommand(ctx) {
  const {
    sub,
    cleanRest,
    lifecycle: {
      state,
      fs,
      isDaemonRunning,
      getDaemonInfo,
      startDaemonProcess,
      stopDaemon,
      startPluginWsServer,
      isPluginServerRunning,
      pluginServerSend,
    },
  } = ctx;

  if (sub === "daemon") {
    const action = cleanRest[0];
    switch (action) {
      case "start": {
        if (isDaemonRunning()) {
          const info = getDaemonInfo();
          console.log(`Daemon already running (PID ${info.pid})`);
          return TERMINAL;
        }
        console.log("Starting Figma daemon...");
        const started = await startDaemonProcess();
        if (started) {
          const info = getDaemonInfo();
          console.log(`Daemon started (PID ${info.pid})\nSocket: ${state.figmaDaemonSock}`);
        } else {
          console.error(`Failed to start daemon. Check logs: ${state.figmaDaemonLog}`);
          process.stderr.write("Next: lens-figma daemon logs (then retry lens-figma daemon start)\n");
          process.exit(1);
        }
        return TERMINAL;
      }
      case "stop":
        if (stopDaemon()) console.log("Daemon stopped.");
        else console.log("No daemon running.");
        return TERMINAL;
      case "status":
        if (isDaemonRunning()) {
          const info = getDaemonInfo();
          console.log(`Daemon running (PID ${info.pid})\nSocket: ${info.socket}\nLog: ${info.log}`);
        } else {
          console.log("Daemon not running.");
        }
        return TERMINAL;
      case "logs": {
        const lines = cleanRest.find((a) => a.startsWith("--lines="))?.split("=")[1] || "50";
        try {
          const log = fs.readFileSync(state.figmaDaemonLog, "utf-8");
          console.log(log.trim().split("\n").slice(-parseInt(lines)).join("\n"));
        } catch {
          console.log("No daemon logs found.");
        }
        return TERMINAL;
      }
      default:
        console.error("Usage: lens-figma daemon <start|stop|status|logs>");
        process.stderr.write("Run: lens-figma help (all commands)\n");
        process.exit(1);
    }
  }

  if (sub === "plugin-server") {
    if (cleanRest.length > 0) {
      console.error("Usage: lens-figma plugin-server");
      process.stderr.write("Run: lens-figma help (all commands)\n");
      process.exit(1);
    }
    try {
      await startPluginWsServer();
      console.log(`Lens Bridge Plugin Server started at ws://${state.pluginWsHost}:${state.pluginWsPort}`);
      console.log("Waiting for plugin connection...");
      console.log("Open Figma → Plugins → Development → Lens Bridge");
      await new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          if (state.pluginConnected) {
            console.log("Plugin connected! Ready for commands.");
            clearInterval(checkInterval);
          }
        }, 500);
        process.on("SIGINT", () => {
          console.log("\nStopping plugin server...");
          if (state.pluginClient) state.pluginClient.destroy();
          if (state.pluginWsServer && state.pluginWsServer.close) state.pluginWsServer.close();
          if (state.pluginIpcServer) {
            state.pluginIpcServer.close();
            state.cleanupEndpoint(state.pluginIpcSock);
          }
          resolve();
        });
      });
    } catch (error) {
      console.error(`Failed to start plugin server: ${error.message}`);
      process.stderr.write("Next: lens-figma plugin-status (or check that port 3847 is free and retry)\n");
      process.exit(1);
    }
    return TERMINAL;
  }

  if (sub === "plugin-status") {
    if (cleanRest.length > 0) {
      console.error("Usage: lens-figma plugin-status");
      process.stderr.write("Run: lens-figma help (all commands)\n");
      process.exit(1);
    }
    if (state.pluginConnected) {
      console.log(`Plugin connected via ws://${state.pluginWsHost}:${state.pluginWsPort}`);
      return TERMINAL;
    }
    if (isPluginServerRunning()) {
      try {
        const result = await pluginServerSend("status", {}, 5000);
        console.log(`Plugin server running. Connected: ${result.connected ? "yes" : "no"}`);
        if (result.fileName) console.log(`File: ${result.fileName}`);
      } catch (error) {
        if (
          typeof state.cleanupEndpoint === "function" &&
          /Plugin server connection failed|ENOENT|ECONNREFUSED/.test(error.message || "")
        ) {
          state.cleanupEndpoint(state.pluginIpcSock);
          console.log("Plugin not connected.");
          console.log("Start server: lens-figma plugin-server");
          console.log("Then open 'Lens Bridge' plugin in Figma.");
          return TERMINAL;
        }
        console.log(`Plugin server running but: ${error.message}`);
      }
      return TERMINAL;
    }
    console.log("Plugin not connected.");
    console.log("Start server: lens-figma plugin-server");
    console.log("Then open 'Lens Bridge' plugin in Figma.");
    return TERMINAL;
  }

  return undefined;
}

module.exports = {
  FIGMA_LIFECYCLE_COMMANDS,
  FIGMA_LIFECYCLE_TERMINAL: TERMINAL,
  canHandleFigmaLifecycleCommand,
  runFigmaLifecycleCommand,
};
