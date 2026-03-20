const fs = require("fs");
const os = require("os");
const path = require("path");

function isWindows(platform = process.platform) {
  return platform === "win32";
}

function getTmpDir() {
  return os.tmpdir();
}

function getRuntimeDir(platform = process.platform) {
  const override = process.env.LENS_RUNTIME_DIR;
  if (override) return override;
  return path.join(getTmpDir(), "lens");
}

function getFigmaDaemonEndpoint(platform = process.platform) {
  if (process.env.LENS_FIGMA_SOCK) return process.env.LENS_FIGMA_SOCK;
  return isWindows(platform)
    ? "\\\\.\\pipe\\lens-figma.sock"
    : path.join(getTmpDir(), "lens-figma.sock");
}

function getFigmaPluginEndpoint(platform = process.platform) {
  if (process.env.LENS_FIGMA_PLUGIN_SOCK) return process.env.LENS_FIGMA_PLUGIN_SOCK;
  return isWindows(platform)
    ? "\\\\.\\pipe\\lens-figma-plugin.sock"
    : path.join(getTmpDir(), "lens-figma-plugin.sock");
}

function getFigmaPidPath(platform = process.platform) {
  if (process.env.LENS_FIGMA_PID) return process.env.LENS_FIGMA_PID;
  return isWindows(platform)
    ? path.join(getRuntimeDir(platform), "lens-figma.pid")
    : path.join(getTmpDir(), "lens-figma.pid");
}

function getFigmaLogPath(platform = process.platform) {
  if (process.env.LENS_FIGMA_LOG) return process.env.LENS_FIGMA_LOG;
  return isWindows(platform)
    ? path.join(getRuntimeDir(platform), "lens-figma.log")
    : path.join(getTmpDir(), "lens-figma.log");
}

function cleanupEndpoint(endpoint, platform = process.platform) {
  if (isWindows(platform) || !endpoint) return;
  try {
    fs.unlinkSync(endpoint);
  } catch {}
}

module.exports = {
  cleanupEndpoint,
  getFigmaDaemonEndpoint,
  getFigmaLogPath,
  getFigmaPidPath,
  getFigmaPluginEndpoint,
  getRuntimeDir,
  getTmpDir,
  isWindows,
};
