# @lens-cli/figma

Figma automation for agents over CDP or the companion plugin, without API tokens.

```bash
npm install -g @lens-cli/figma
lens-figma status
```

## Transports

| Transport | Needs | Access |
|---|---|---|
| CDP | Figma Desktop launched with `--remote-debugging-port=9222` | Full Plugin API |
| Plugin | Figma in a browser with the companion plugin loaded | Full Plugin API |
The transport is detected automatically: CDP first, then a connected plugin. Force one with `--cdp` or `--plugin`.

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

Read commands accept `--json`.

## Daemon

The daemon keeps a CDP connection warm across commands.

```bash
lens-figma daemon start
lens-figma daemon status
lens-figma daemon logs --lines=50
lens-figma daemon stop
```

## Requirements

Node 20 or newer, and nothing else. Image comparison runs in-process, so no external binaries are needed.

## Development

```bash
npm test
bash scripts/consumer-proof.sh
```

The consumer proof packs this package, installs it into a throwaway consumer with an isolated HOME, and exercises the installed bin without installing Lens CLI.
