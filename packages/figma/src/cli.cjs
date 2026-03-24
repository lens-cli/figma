#!/usr/bin/env node
const { resolveSocketPath } = require("@lens-cli/lens/client");
const { runFigmaCommand } = require("./figma-command.cjs");

const NUMERIC_FLAGS = new Set(["--tab-id", "--window-id"]);

function parseGlobalFlags(argv) {
  const args = [...argv];
  const globalOpts = {};
  let profile = null;

  const take = (flag) => {
    const index = args.indexOf(flag);
    if (index === -1) return null;
    if (index === args.length - 1) {
      throw new Error(`${flag} needs a value`);
    }
    const value = args[index + 1];
    args.splice(index, 2);
    return value;
  };

  const profileValue = take("--profile");
  if (profileValue) profile = profileValue;

  for (const flag of NUMERIC_FLAGS) {
    const value = take(flag);
    if (value === null) continue;
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) {
      throw new Error(`${flag} must be a number`);
    }
    globalOpts[flag === "--tab-id" ? "tabId" : "windowId"] = parsed;
  }

  return { args, profile, globalOpts };
}

const HELP_FLAGS = new Set(["--help", "-h", "help"]);

async function main(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseGlobalFlags(argv);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }

  let socketPath;
  try {
    socketPath = resolveSocketPath({ profile: parsed.profile });
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }

  const args = parsed.args.length > 0 ? parsed.args : ["help"];
  if (HELP_FLAGS.has(args[0])) {
    await runFigmaCommand(["help"], socketPath, parsed.globalOpts);
    return;
  }
  await runFigmaCommand(args, socketPath, parsed.globalOpts);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { main, parseGlobalFlags };
