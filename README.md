# Lens Figma

Figma automation for agents, in one package.

```bash
npm install -g @lens-cli/figma
```

| Package | What it is |
|---|---|
| [`@lens-cli/figma`](packages/figma) | `lens-figma`: CDP and companion-plugin transports over Figma's Plugin API. |

## Transports

- **CDP** connects to Figma Desktop on port 9222 and gets the full Plugin API.
- **Plugin** bridges to Figma in a browser through the companion plugin, with the same access.
The package is independent of the Lens CLI and Chrome extension.

## Development

```bash
npm test
bash scripts/consumer-proof.sh
```

The consumer proof packs this package, installs it into a throwaway consumer with an isolated HOME, and exercises the installed bin without installing Lens CLI.
