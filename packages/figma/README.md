# @lens-cli/figma

Figma automation for agents, over three transports and no API tokens.

```bash
npm install -g @lens-cli/figma
lens-figma status
```

## Transports

| Transport | Needs | Access |
|---|---|---|
| CDP | Figma Desktop launched with `--remote-debugging-port=9222` | Full Plugin API |
| Plugin | Figma in a browser with the companion plugin loaded | Full Plugin API |
| Browser | The `lens` CLI, its Chrome extension, figma.com open | UI automation |

The transport is detected automatically: CDP first, then a connected plugin, then browser UI automation. Force one with `--cdp`, `--plugin` or `--browser`.

### CDP

```bash
open -a "Figma" --args --remote-debugging-port=9222
lens-figma status
```

### Plugin

```bash
lens-figma plugin-server
# In Figma: Plugins → Development → Import plugin from manifest
# Pick node_modules/@lens-cli/figma/src/figma-plugin/manifest.json
```

### Browser

Browser mode drives the Figma UI in Chrome through the `lens` CLI, so it needs the Lens extension attached and a connected host. It covers 34 operations — reads, shape creation, fills, strokes, text, rename, move, resize, grouping, components, comments and zoom. Anything that needs the Plugin API, such as variables or batch, requires CDP or the plugin.

## Commands

`lens-figma help` lists everything.

```bash
lens-figma tree                      # layer hierarchy
lens-figma selection                 # selected nodes
lens-figma inspect                   # properties of the selection
lens-figma components                # components in the file
lens-figma create.rect               # rectangle
lens-figma create.frame 400 300      # frame
lens-figma create.text "Hello"       # text node
lens-figma set.fill "#FF0000"        # fill colour
lens-figma rename "Button"           # rename selection
lens-figma screenshot --out=shot.png # capture the current view
```

Read commands accept `--json`. Global flags: `--profile <name>`, `--tab-id <n>`, `--window-id <n>`.

## Daemon

The daemon keeps a CDP connection warm across commands.

```bash
lens-figma daemon start
lens-figma daemon status
lens-figma daemon logs --lines=50
lens-figma daemon stop
```

## Requirements

Node 20 or newer.

`diff.pixels` shells out to ImageMagick (`compare`), so install it if you use that command. Everything else runs without external binaries.

## Notes on the browser transport

The `lens` dependency is only used when the transport falls back to UI automation. With CDP or the plugin, no browser extension is involved.
