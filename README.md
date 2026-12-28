# Lens Figma

Free and open-source Figma automation for agents over CDP or the companion plugin, without API tokens.

Lens Figma is a standalone command-line tool. It doesn't require Lens CLI, the Chrome extension, or a Figma API token. It connects to the Figma instance already running on your machine and exposes the Plugin API to any agent harness that can run shell commands.

## Why Lens Figma

Figma's own MCP server has read-call limits based on plan and seat: 20 per month for Starter, View, and Collab seats; 200–600 per day for Dev seats; and 5,000–10,000 per day for Full seats, depending on the plan. Figma's newer write-to-canvas tool is currently in beta and slated to become paid, with usage-based pricing planned.

On the other hand, REST-based alternatives need a personal access token that inherits Figma's REST rate limits.

Lens Figma takes a different route. It runs on your machine against the Plugin API in the Figma file you already have open:

- **No MCP server or per-call MCP quota.** Drive it directly from any agent that can run shell commands: Claude Code, Codex, Gemini CLI, or your own loop.
- **No Figma API token.** No personal access token, no REST API authentication, and no REST API rate limits.
- **Read and write.** Inspect nodes and variables, create frames, components, and text, edit styles and layout, manage comments and connectors, export SVG/PNG/JSX, lint and diff.
- **Your open file.** Connect over CDP to Figma Desktop or use the companion plugin in Figma. Both expose the full Plugin API.

Figma's MCP server is evolving quickly. Check the [Figma MCP FAQ](https://help.figma.com/hc/en-us/articles/39252411778583-Figma-MCP-server-FAQs) and [tool reference](https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/) for current capabilities and limits, and [REST API rate limits](https://developers.figma.com/docs/rest-api/rate-limits/) for token-based workflows.

## Install

```bash
npm install -g @lens-cli/figma
lens-figma status
```

Lens Figma needs Node 20 or newer and nothing else. Image comparison runs in-process, so there are no external binaries to install.

## Transports

Lens Figma needs a live connection to a running Figma editor to use its Plugin API. There are two ways to connect — CDP to Figma Desktop, or a local bridge to the companion plugin running inside Figma. Lens Figma detects **CDP first**, then a connected **plugin**.

| Transport | Needs | Access |
|---|---|---|
| **CDP** | Figma Desktop launched with `--remote-debugging-port=9222` | Full Plugin API |
| **Plugin** | Figma Desktop with the companion plugin loaded as a development plugin | Full Plugin API |

Force one with `--cdp` or `--plugin`.

### CDP

Launch Figma Desktop with remote debugging enabled:

```bash
open -a "Figma" --args --remote-debugging-port=9222
lens-figma status
```

Then open a design file in Figma.

### Plugin

Start the bridge server:

```bash
lens-figma plugin-server
```

In the Figma desktop app, choose **Plugins → Development → Import plugin from manifest** and select `src/figma-plugin/manifest.json` from this package (for a global install, find the package with `npm root -g` and use `<global-root>/@lens-cli/figma/src/figma-plugin/manifest.json`). The companion plugin is **not published to the Figma Community yet**. Figma only lets you load unpacked development plugins in the desktop app, so you import it from the manifest there. Publishing it to the Figma Community so it can be installed in the browser editor is planned.

Run the plugin from the Figma **Plugins** menu, then check it:

```bash
lens-figma plugin-status
```

### Output

Commands print human-readable output by default. Pass `--json` for raw JSON, and use `--cdp` / `--plugin` when you need to force a transport.

## Reading and inspecting

```bash
lens-figma status                  # connection and active transport
lens-figma tree [depth]            # page structure
lens-figma pages                   # pages in the file
lens-figma selection               # current selection
lens-figma inspect [node-id]       # properties of a node or the selection
lens-figma components              # components on the page
lens-figma all-components [name]   # components across pages
lens-figma styles                  # paint, text, and effect styles
lens-figma variables               # variables and collections
lens-figma fonts                   # available fonts
lens-figma find "Header" --type=FRAME
lens-figma query "type:FRAME"
lens-figma snapshot [node-id]      # ARIA-like tree
lens-figma screenshot [node-id]    # save a PNG to a temp file, print its path
```

## Creating and editing

```bash
lens-figma create.rect --x=0 --y=0 --w=120 --h=48 --name="Card" --fill="#111111"
lens-figma create.frame --w=400 --h=300 --name="Panel"
lens-figma create.text "Hello" --name="Title"
lens-figma create.ellipse --w=64 --h=64
lens-figma create.component "Button" --x=0 --y=0 --w=120 --h=48
lens-figma import.svg ./logo.svg --name="Logo"

lens-figma set.fill <id> "#FF0000"
lens-figma set.stroke <id> "#FFFFFF" --weight=2
lens-figma set.text <id> "Updated label"
lens-figma set.font <id> --fontFamily="Inter" --fontStyle="SemiBold" --fontSize=16
lens-figma set.layout <id> V --itemSpacing=8 --padding=16
lens-figma rename <id> "Button"
lens-figma move <id> 20 0
lens-figma resize <id> 200 48
lens-figma clone <id>
lens-figma delete <id>
```

`lens-figma help` lists every command, including components, variables and collections, comments, path operations, auto layout, boolean operations, and batch commands.

## Export, codegen, and checks

```bash
lens-figma export <id> --format=SVG --scale=2
lens-figma export.svg <id>
lens-figma export.jsx <id> --out=node.jsx
lens-figma render --file=design.jsx --parent=<id>
lens-figma export.stories --out=stories

lens-figma analyze.colors
lens-figma analyze.typography
lens-figma analyze.spacing
lens-figma lint.run --preset=accessibility
lens-figma diff.pixels <id1> <id2> --out=diff.png
lens-figma diff.code <id1> <id2>
```

`lint.run` includes `recommended`, `strict`, `accessibility`, and `design-system` presets. `diff.pixels` compares PNGs in-process.

## Daemon and batch

The CDP daemon keeps a connection warm across commands:

```bash
lens-figma daemon start
lens-figma daemon status
lens-figma daemon logs --lines=50
lens-figma daemon stop
```

Run several commands in one call with `lens-figma batch` (inline JSON or `--file=cmds.json`).

## Limits

- **Figma Desktop has to be running.** CDP needs Figma Desktop started with `--remote-debugging-port=9222`; the plugin transport needs Figma Desktop with the companion plugin running in the open file.
- **Not on the Figma Community yet.** The companion plugin ships inside this package and is loaded from its manifest as a development plugin in Figma Desktop. Publishing it to the Figma Community so it can be installed directly in the browser editor is planned.
- **Edits are live.** Commands operate on the currently open file and selection. There is no undo wrapper beyond Figma's own history and the `diff.apply --dry-run` preview.
- **Node IDs matter.** Use IDs like `1:23`; many commands fall back to the current selection when an ID is optional.
- **Transport differences are explicit.** If a command is unavailable on the connected transport, it reports which transports it supports; pass `--cdp` or `--plugin`.

## Troubleshooting

- `lens-figma status` reports the active transport and connection. If it is disconnected, start Figma with remote debugging (CDP) or run `lens-figma plugin-server` and run the plugin (Plugin).
- For the plugin transport, `lens-figma plugin-status` tells you whether the plugin has connected to the local server.
- If the CDP daemon gets stuck, try `lens-figma daemon logs` and then `lens-figma daemon stop`.
- `LENS_FIGMA_PLUGIN_PORT` and `LENS_FIGMA_PLUGIN_HOST` change the plugin server bind address (default `127.0.0.1:18412`).

## Agent skill

`SKILL.md` ships in this package with the agent-facing workflow. To install it as a skill for Claude Code (or another harness that reads skill directories):

```bash
cp "$(npm root -g)/@lens-cli/figma/SKILL.md" ~/.claude/skills/lens-figma.md
```

## Development

```bash
npm install
npm test
bash scripts/consumer-proof.sh
```

The consumer proof packs this package, installs it into a throwaway consumer with an isolated HOME, and exercises the installed bin without installing Lens CLI.
