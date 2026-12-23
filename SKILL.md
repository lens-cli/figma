---
name: lens-figma
description: Use Lens Figma to read and edit Figma files from the shell. Works with the open Figma file over CDP or the companion plugin, without API tokens. Use it for inspecting nodes, creating and editing layers, components, variables, comments, exports, linting, and visual diffs.
---

# Lens Figma

Lens Figma is a CLI for agents that can run local shell commands. It drives Figma's Plugin API on the Figma instance already running on your machine — over CDP to Figma Desktop, or through the companion plugin in Figma. It needs Node 20 or newer and no Figma API token.

It is a separate tool from Lens Tab (browser automation). Install it on its own:

```bash
npm install -g @lens-cli/figma
lens-figma status
```

## Connect to Figma

Lens Figma auto-detects **CDP first**, then a connected **plugin**.

### CDP

Launch Figma Desktop with remote debugging enabled, then check the connection:

```bash
open -a "Figma" --args --remote-debugging-port=9222
lens-figma status
```

### Companion plugin

Start the local bridge server, then in Figma import the plugin from its manifest (`src/figma-plugin/manifest.json` in this package) under **Plugins → Development → Import plugin from manifest**, and run it from the Plugins menu:

```bash
lens-figma plugin-server
lens-figma plugin-status
```

The companion plugin is not on the Figma Community yet; loading it from the manifest as a development plugin is the current setup. Force a transport with `--cdp` or `--plugin`.

## Start with the open file

Look before changing anything. Node IDs look like `1:23`; when a command's ID is optional it falls back to the current selection, so passing the ID explicitly is more predictable in a loop.

```bash
lens-figma status                 # active transport and connection
lens-figma tree 2                 # page structure to depth 2
lens-figma selection              # current selection
lens-figma inspect 1:23           # properties of a node
lens-figma find "Header" --type=FRAME
lens-figma snapshot 1:23          # ARIA-like tree
```

Use `--json` for raw JSON when parsing output in scripts. Human-readable output is the default.

## Create and edit

```bash
lens-figma create.rect --x=0 --y=0 --w=120 --h=48 --name="Card" --fill="#111111"
lens-figma create.text "Hello" --name="Title"
lens-figma create.component "Button" --x=0 --y=0 --w=120 --h=48

lens-figma set.fill 1:23 "#FF0000"
lens-figma set.text 1:24 "Updated label"
lens-figma set.font 1:24 --fontFamily="Inter" --fontStyle="SemiBold" --fontSize=16
lens-figma set.layout 1:23 V --itemSpacing=8 --padding=16
lens-figma rename 1:23 "Button"
lens-figma resize 1:23 200 48
lens-figma move 1:23 20 0
lens-figma delete 1:23
```

Edits are live in the open file. Prefer a dry run or preview when applying patches (`diff.apply --dry-run`) and read the node back (`inspect`) after changing it.

## Components, variables, and comments

```bash
lens-figma component.create 1:23
lens-figma component.detach 1:24
lens-figma set.instance-props 1:25 --props='{"label":"Save"}'

lens-figma variables
lens-figma collection.list
lens-figma variable.bind 1:23 --field=fills --variableId=<id>

lens-figma comments
lens-figma comment.add "Looks good"
```

## Export, lint, and diff

```bash
lens-figma screenshot 1:23
lens-figma export 1:23 --format=SVG --scale=2
lens-figma export.jsx 1:23 --out=node.jsx
lens-figma analyze.colors
lens-figma analyze.typography
lens-figma lint.run --preset=accessibility
lens-figma diff.pixels 1:23 1:24 --out=diff.png
```

`diff.pixels` runs in-process — no ImageMagick or other external binary. `lens-figma help` lists the full command surface, including variables, comments, connectors, auto layout, boolean and path operations, and code generation.

## Daemon and batch

```bash
lens-figma daemon start
lens-figma daemon logs --lines=50
lens-figma daemon stop
```

The CDP daemon keeps the connection warm across commands. Use `lens-figma batch` to run several commands in one call.

## Limits and troubleshooting

- Figma must be running: Figma Desktop launched with remote debugging (CDP), or the companion plugin loaded and running in an open Figma file.
- If `lens-figma status` reports disconnected, check the transport setup above and run `lens-figma plugin-status` for the plugin transport.
- Commands report when the active transport does not support them; force `--cdp` or `--plugin` when needed.
- `LENS_FIGMA_PLUGIN_PORT` and `LENS_FIGMA_PLUGIN_HOST` change the plugin bridge bind address (default `127.0.0.1:18412`).
- No Figma API token, no REST API rate limits, and no MCP server or per-call MCP quota.
