const FIGMA_CONNECTOR_COMMANDS = new Set(["connector.create", "connector.list", "connector.get", "connector.set"]);

function canHandleFigmaConnectorCommand(sub) {
  return FIGMA_CONNECTOR_COMMANDS.has(sub);
}

async function runFigmaConnectorCommand(ctx) {
  const {
    sub,
    cleanRest,
    runtime: { cdpCommand },
  } = ctx;

  switch (sub) {
    case "connector.create": {
      const startArg = cleanRest.find((a) => a.startsWith("--start="))?.split("=")[1];
      const endArg = cleanRest.find((a) => a.startsWith("--end="))?.split("=")[1];
      if (!startArg || !endArg) {
        console.error("Usage: lens-figma connector.create --start=<id>[:magnet] --end=<id>[:magnet]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const [startId, startMagnet] = startArg.split(":");
      const [endId, endMagnet] = endArg.split(":");
      const name = cleanRest.find((a) => a.startsWith("--name="))?.split("=")[1];
      return cdpCommand("connector-create", {
        startId,
        endId,
        name,
        startMagnet: startMagnet?.toUpperCase(),
        endMagnet: endMagnet?.toUpperCase(),
      });
    }
    case "connector.list":
      return cdpCommand("connector-list");
    case "connector.get": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma connector.get <connector-id>");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      return cdpCommand("connector-get", { id });
    }
    case "connector.set": {
      const id = cleanRest.find((a) => /^\d+:\d+$/.test(a));
      if (!id) {
        console.error("Usage: lens-figma connector.set <connector-id> [--start=id:magnet] [--end=id:magnet] [--name=...]");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
        process.stderr.write("Run: lens-figma help (list all commands)\n");
      process.exit(1);
      }
      const setOpts = {};
      const startArg = cleanRest.find((a) => a.startsWith("--start="))?.split("=")[1];
      const endArg = cleanRest.find((a) => a.startsWith("--end="))?.split("=")[1];
      if (startArg) {
        const [startId, startMagnet] = startArg.split(":");
        setOpts.startId = startId;
        if (startMagnet) setOpts.startMagnet = startMagnet.toUpperCase();
      }
      if (endArg) {
        const [endId, endMagnet] = endArg.split(":");
        setOpts.endId = endId;
        if (endMagnet) setOpts.endMagnet = endMagnet.toUpperCase();
      }
      const name = cleanRest.find((a) => a.startsWith("--name="))?.split("=")[1];
      if (name) setOpts.name = name;
      return cdpCommand("connector-set", { id, ...setOpts });
    }
    default:
      return undefined;
  }
}

module.exports = {
  FIGMA_CONNECTOR_COMMANDS,
  canHandleFigmaConnectorCommand,
  runFigmaConnectorCommand,
};
