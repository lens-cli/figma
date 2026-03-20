function createPluginBridgeTransport(state, deps = {}) {
  const http = deps.http || require("http");
  const fs = deps.fs || require("fs");
  const net = deps.net || require("net");
  const crypto = deps.crypto || require("crypto");
  const isWindows = deps.isWindows || (() => false);

  function wsAcceptKey(clientKey) {
    return crypto
      .createHash("sha1")
      .update(clientKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
      .digest("base64");
  }

  function parseWsFrame(buf) {
    if (buf.length < 2) return null;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let payloadLen = buf[1] & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (buf.length < 4) return null;
      payloadLen = buf.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (buf.length < 10) return null;
      payloadLen = buf.readUInt32BE(6);
      offset = 10;
    }

    const dataOffset = masked ? offset + 4 : offset;
    const totalLen = dataOffset + payloadLen;
    if (buf.length < totalLen) return null;

    let payload;
    if (masked) {
      const mask = buf.slice(offset, offset + 4);
      payload = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = buf[dataOffset + i] ^ mask[i % 4];
      }
    } else {
      payload = buf.slice(dataOffset, dataOffset + payloadLen);
    }

    return { opcode, payload, consumed: totalLen };
  }

  function buildWsFrame(data) {
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf-8");
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81;
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len, 6);
    }
    return Buffer.concat([header, payload]);
  }

  function pluginSendRaw(data) {
    if (!state.pluginClient || state.pluginClient.destroyed) return false;
    state.pluginClient.write(buildWsFrame(JSON.stringify(data)));
    return true;
  }

  function handlePluginMessage(msg) {
    if (msg.type === "PLUGIN_CONNECTED") {
      state.pluginConnected = true;
      return;
    }
    if (msg.type === "RPC_RESPONSE") {
      const pending = state.pluginPending.get(msg.id);
      if (!pending) return;
      state.pluginPending.delete(msg.id);
      clearTimeout(pending.timer);
      if (msg.error) pending.reject(new Error(msg.error));
      else pending.resolve(msg.result);
      return;
    }
  }

  function pluginCommand(command, args, timeout = 30000) {
    if (!state.pluginConnected || !state.pluginClient || state.pluginClient.destroyed) {
      return Promise.reject(new Error("Plugin not connected. Open 'Lens Bridge' plugin in Figma."));
    }
    const id = ++state.pluginRpcId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        state.pluginPending.delete(id);
        reject(new Error(`Plugin RPC timeout: ${command}`));
      }, timeout);
      state.pluginPending.set(id, { resolve, reject, timer });
      pluginSendRaw({ type: "RPC_REQUEST", id, command, args: args || {} });
    });
  }

  function isPluginServerRunning() {
    if (isWindows()) return false;
    try {
      return fs.statSync(state.pluginIpcSock).isSocket();
    } catch {
      return false;
    }
  }

  function pluginServerSend(command, args, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const client = net.createConnection(state.pluginIpcSock);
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
              else reject(new Error(resp.error || "Plugin server error"));
            }
          } catch {}
        }
      });

      client.on("error", (err) => {
        reject(new Error(`Plugin server connection failed: ${err.message}`));
      });

      const timer = setTimeout(() => {
        client.destroy();
        reject(new Error(`Plugin server request timed out (${timeout / 1000}s)`));
      }, timeout);

      client.on("close", () => clearTimeout(timer));
    });
  }

  function startPluginWsServer() {
    if (state.pluginWsServer) return Promise.resolve(state.pluginWsServer);

    return new Promise((resolve, reject) => {
      const server = http.createServer();
      server.on("upgrade", (req, socket) => {
        if (req.headers.upgrade?.toLowerCase() !== "websocket") {
          socket.destroy();
          return;
        }
        const clientKey = req.headers["sec-websocket-key"];
        if (!clientKey) {
          socket.destroy();
          return;
        }

        if (state.pluginClient && !state.pluginClient.destroyed) {
          socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
          socket.destroy();
          return;
        }

        socket.write(
          "HTTP/1.1 101 Switching Protocols\r\n" +
          "Upgrade: websocket\r\n" +
          "Connection: Upgrade\r\n" +
          "Sec-WebSocket-Accept: " + wsAcceptKey(clientKey) + "\r\n\r\n"
        );

        state.pluginClient = socket;
        let rxBuf = Buffer.alloc(0);

        socket.on("data", (chunk) => {
          rxBuf = Buffer.concat([rxBuf, chunk]);
          while (true) {
            const frame = parseWsFrame(rxBuf);
            if (!frame) break;
            rxBuf = rxBuf.slice(frame.consumed);
            if (frame.opcode === 8) {
              socket.destroy();
              return;
            }
            if (frame.opcode === 9) {
              const pong = Buffer.alloc(2);
              pong[0] = 0x8a;
              pong[1] = 0;
              socket.write(pong);
              continue;
            }
            if (frame.opcode !== 1) continue;
            try {
              handlePluginMessage(JSON.parse(frame.payload.toString("utf-8")));
            } catch {}
          }
        });

        socket.on("close", () => {
          state.pluginClient = null;
          state.pluginConnected = false;
          state.transport = null;
          for (const [, p] of state.pluginPending) {
            clearTimeout(p.timer);
            p.reject(new Error("Plugin disconnected"));
          }
          state.pluginPending.clear();
        });

        socket.on("error", () => {});
      });

      server.listen(state.pluginWsPort, state.pluginWsHost, () => {
        state.pluginWsServer = server;

        state.cleanupEndpoint(state.pluginIpcSock);
        state.pluginIpcServer = net.createServer((ipcClient) => {
          let buffer = "";
          ipcClient.on("data", (data) => {
            buffer += data.toString();
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              if (!line.trim()) continue;
              try {
                const req = JSON.parse(line);
                if (!state.pluginConnected) {
                  ipcClient.write(JSON.stringify({ id: req.id, ok: false, error: "Plugin not connected" }) + "\n");
                  return;
                }
                const heavyCommands = ["tree", "get-fonts", "list-fonts", "components", "lint-tree"];
                const ipcTimeout = heavyCommands.includes(req.command) ? 120000 : 30000;
                pluginCommand(req.command, req.args || {}, ipcTimeout)
                  .then((result) => {
                    ipcClient.write(JSON.stringify({ id: req.id, ok: true, result }) + "\n");
                  })
                  .catch((err) => {
                    ipcClient.write(JSON.stringify({ id: req.id, ok: false, error: err.message }) + "\n");
                  });
              } catch {}
            }
          });
          ipcClient.on("error", () => {});
        });
        state.pluginIpcServer.listen(state.pluginIpcSock);

        resolve(server);
      });
      server.on("error", (e) => {
        if (e.code === "EADDRINUSE") {
          state.pluginWsServer = true;
          resolve(true);
        } else {
          reject(e);
        }
      });
    });
  }

  return {
    pluginCommand,
    isPluginServerRunning,
    pluginServerSend,
    startPluginWsServer,
  };
}

module.exports = { createPluginBridgeTransport };
