const { RPC_VERSION, RPC_CODE } = require("../rpc-contract.cjs");

function createCDPTransport(state, deps = {}) {
  const http = deps.http || require("http");
  const createWebSocket = deps.createWebSocket || ((url) => new WebSocket(url));
  const pluginCommand = deps.pluginCommand;
  const pluginServerSend = deps.pluginServerSend;
  const isPluginServerRunning = deps.isPluginServerRunning;
  const daemonSend = deps.daemonSend;
  const isDaemonRunning = deps.isDaemonRunning;

  function getCDPTarget() {
    if (state.cdpTarget) return Promise.resolve(state.cdpTarget);

    return new Promise((resolve, reject) => {
      const req = http.get(`http://localhost:${state.cdpPort}/json`, (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => {
          try {
            const targets = JSON.parse(body);
            const figma = targets.find(
              (t) =>
                t.type === "page" &&
                (t.url.includes("figma.com/design/") || t.url.includes("figma.com/file/"))
            ) || targets.find((t) => t.type === "page" && t.url.includes("figma.com/board/"));
            if (!figma) {
              reject(new Error("No Figma file open in Figma Desktop."));
              return;
            }
            state.cdpTarget = figma;
            resolve(figma);
          } catch {
            reject(new Error("Failed to parse CDP targets"));
          }
        });
      });
      req.on("error", () => {
        reject(new Error("CDP not available on port 9222. Figma Desktop not running with --remote-debugging-port=9222"));
      });
      req.setTimeout(3000, () => {
        req.destroy();
        reject(new Error("CDP connection timeout"));
      });
    });
  }

  function getCDPWebSocket() {
    return new Promise(async (resolve, reject) => {
      if (state.cdpWs && state.cdpWs.readyState === 1) {
        resolve(state.cdpWs);
        return;
      }

      try {
        const target = await getCDPTarget();
        const ws = createWebSocket(target.webSocketDebuggerUrl);

        ws.addEventListener("open", () => {
          state.cdpWs = ws;
          ws.addEventListener("message", (event) => {
            try {
              const msg = JSON.parse(event.data);
              if (typeof msg.id !== "number") return;
              const pending = state.cdpPending.get(msg.id);
              if (!pending) return;
              state.cdpPending.delete(msg.id);
              clearTimeout(pending.timer);

              if (msg.result?.exceptionDetails) {
                const err = msg.result.exceptionDetails;
                pending.reject(new Error(err.exception?.description || err.text || "CDP error"));
              } else {
                pending.resolve(msg.result?.result?.value);
              }
            } catch {}
          });
          resolve(ws);
        });

        ws.addEventListener("error", () => reject(new Error("CDP WebSocket connection failed")));
        ws.addEventListener("close", () => {
          for (const [id, p] of state.cdpPending) {
            clearTimeout(p.timer);
            p.reject(new Error("CDP WebSocket closed"));
            state.cdpPending.delete(id);
          }
          if (state.cdpWs === ws) {
            state.cdpWs = null;
            state.rpcInjected = false;
          }
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  async function cdpEval(code, timeout = 30000) {
    const ws = await getCDPWebSocket();
    const id = ++state.cdpMsgId;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        state.cdpPending.delete(id);
        reject(new Error("CDP eval timeout"));
      }, timeout);

      state.cdpPending.set(id, { resolve, reject, timer });

      ws.send(JSON.stringify({
        id,
        method: "Runtime.evaluate",
        params: {
          expression: code,
          awaitPromise: true,
          returnByValue: true,
        },
      }));
    });
  }

  async function ensureRpcInjected() {
    if (state.rpcInjected) {
      const check = await cdpEval(`typeof window.__figmaRpc === "function" && window.__figmaRpcVersion === ${RPC_VERSION}`);
      if (check) return;
    }
    await cdpEval(RPC_CODE);
    const ok = await cdpEval('typeof window.__figmaRpc === "function"');
    if (!ok) throw new Error("Failed to inject RPC into Figma");
    state.rpcInjected = true;
  }

  async function cdpCommand(command, args, timeout = 30000) {
    if (!state.isDaemonWorker && isDaemonRunning()) {
      return daemonSend(command, args || {});
    }
    if (state.pluginConnected && state.transport === "plugin") {
      return pluginCommand(command, args || {}, timeout);
    }
    if (state.transport === "plugin" && isPluginServerRunning()) {
      return pluginServerSend(command, args || {}, timeout);
    }
    await ensureRpcInjected();
    const code = `window.__figmaRpc(${JSON.stringify(command)}, ${JSON.stringify(args || {})})`;
    const result = await cdpEval(code, timeout);
    if (result && typeof result === "object" && result.__error) {
      throw new Error(result.__error);
    }
    return result;
  }

  async function isCDPAvailable() {
    try {
      await getCDPTarget();
      return true;
    } catch {
      return false;
    }
  }

  function closeCDP() {
    if (state.cdpWs) {
      state.cdpWs.close();
      state.cdpWs = null;
    }
    state.cdpTarget = null;
    state.rpcInjected = false;
  }

  return {
    getCDPTarget,
    getCDPWebSocket,
    cdpEval,
    ensureRpcInjected,
    cdpCommand,
    isCDPAvailable,
    closeCDP,
  };
}

module.exports = { createCDPTransport };
