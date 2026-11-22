#!/usr/bin/env node
const { runFigmaCommand } = require("./figma-command.cjs");

function parseGlobalFlags(argv) {
  return { args: [...argv] };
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

  const args = parsed.args.length > 0 ? parsed.args : ["help"];
  if (HELP_FLAGS.has(args[0])) {
    await runFigmaCommand(["help"]);
    return;
  }
  await runFigmaCommand(args);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { main, parseGlobalFlags };
