const FIGMA_LIFECYCLE_COMMANDS = new Set(["daemon", "plugin-server", "plugin-status"]);
const TERMINAL = { __terminal: true };

function canHandleFigmaLifecycleCommand(sub) {
  return FIGMA_LIFECYCLE_COMMANDS.has(sub);
}

function writeHint(message) {
  process.stderr.write(`${message}\n`);
}

function writeUsageError(message, hint) {
  console.error(message);
  writeHint(hint);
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
          writeHint("Next: lens-figma status (then lens-figma tree 2)");
          return TERMINAL;
        }
        console.log("Starting Figma daemon...");
        const started = await startDaemonProcess();
        if (started) {
          const info = getDaemonInfo();
          console.log(`Daemon started (PID ${info.pid})\nSocket: ${state.figmaDaemonSock}`);
          writeHint("Next: lens-figma status (then lens-figma tree 2)");
        } else {
          console.error(`Failed to start daemon. Check logs: ${state.figmaDaemonLog}`);
          writeHint("Next: lens-figma daemon logs (then retry lens-figma daemon start)");
          process.exit(1);
        }
        return TERMINAL;
      }
      case "stop":
        if (stopDaemon()) console.log("Daemon stopped.");
        else console.log("No daemon running.");
        writeHint("Restart with: lens-figma daemon start");
        return TERMINAL;
      case "status":
        if (isDaemonRunning()) {
          const info = getDaemonInfo();
          console.log(`Daemon running (PID ${info.pid})\nSocket: ${info.socket}\nLog: ${info.log}`);
          writeHint("Next: lens-figma tree 2 (or lens-figma status)");
        } else {
          console.log("Daemon not running.");
          writeHint("Next: lens-figma daemon start (or lens-figma plugin-server)");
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
        writeHint("Next: lens-figma daemon status");
        return TERMINAL;
      }
      default:
        writeUsageError(
          "Usage: lens-figma daemon <start|stop|status|logs>",
          "Next: lens-figma daemon status (or lens-figma help)"
        );
        process.exit(1);
    }
  }

  if (sub === "plugin-server") {
    if (cleanRest.length > 0) {
      writeUsageError("Usage: lens-figma plugin-server", "Run: lens-figma help (list all commands)");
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
      writeHint("Next: lens-figma plugin-status (or lens-figma daemon start)");
    } catch (error) {
      console.error(`Failed to start plugin server: ${error.message}`);
      writeHint("Next: lens-figma plugin-status (or check that port 3847 is free and retry)");
      process.exit(1);
    }
    return TERMINAL;
  }

  if (sub === "plugin-status") {
    if (cleanRest.length > 0) {
      writeUsageError("Usage: lens-figma plugin-status", "Run: lens-figma help (list all commands)");
      process.exit(1);
    }
    if (state.pluginConnected) {
      console.log(`Plugin connected via ws://${state.pluginWsHost}:${state.pluginWsPort}`);
      writeHint("Next: lens-figma tree 2 (or lens-figma status)");
      return TERMINAL;
    }
    if (isPluginServerRunning()) {
      try {
        const result = await pluginServerSend("status", {}, 5000);
        console.log(`Plugin server running. Connected: ${result.connected ? "yes" : "no"}`);
        if (result.fileName) console.log(`File: ${result.fileName}`);
        writeHint(result.connected
          ? "Next: lens-figma tree 2 (or lens-figma status)"
          : "Next: open Figma → Plugins → Development → Lens Bridge (or check: lens-figma plugin-server)");
      } catch (error) {
        if (
          typeof state.cleanupEndpoint === "function" &&
          /Plugin server connection failed|ENOENT|ECONNREFUSED/.test(error.message || "")
        ) {
          state.cleanupEndpoint(state.pluginIpcSock);
          console.log("Plugin not connected.");
          console.log("Start server: lens-figma plugin-server");
          console.log("Then open 'Lens Bridge' plugin in Figma.");
          writeHint("Next: lens-figma plugin-server (then Figma → Plugins → Development → Lens Bridge)");
          return TERMINAL;
        }
        console.log(`Plugin server running but: ${error.message}`);
        writeHint("Next: lens-figma plugin-server (or retry lens-figma plugin-status)");
      }
      return TERMINAL;
    }
    console.log("Plugin not connected.");
    console.log("Start server: lens-figma plugin-server");
    console.log("Then open 'Lens Bridge' plugin in Figma.");
    writeHint("Next: lens-figma plugin-server (then Figma → Plugins → Development → Lens Bridge)");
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
