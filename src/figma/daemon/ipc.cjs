function createDaemonIPC(state, deps = {}) {
  const net = deps.net || require("net");

  function daemonSend(command, args) {
    return new Promise((resolve, reject) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const client = net.createConnection(state.figmaDaemonSock);
      let buffer = "";

      client.on("connect", () => {
        client.write(JSON.stringify({ id, command, args }) + "\n");
      });

      client.on("data", (data) => {
        buffer += data.toString();
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const resp = JSON.parse(line);
            if (resp.id === id) {
              client.end();
              if (resp.ok) resolve(resp.result);
              else reject(new Error(resp.error || "Daemon error"));
            }
          } catch {}
        }
      });

      client.on("error", (err) => {
        reject(new Error(`Daemon connection failed: ${err.message}`));
      });

      const timer = setTimeout(() => {
        client.destroy();
        reject(new Error("Daemon request timed out (30s)"));
      }, 30000);

      client.on("close", () => clearTimeout(timer));
    });
  }

  return { daemonSend };
}

module.exports = { createDaemonIPC };
