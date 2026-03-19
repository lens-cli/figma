# lens-figma

Figma automation for agents, in one package.

```bash
npm install -g @lens-cli/figma
```

| Package | What it is |
|---|---|
| [`@lens-cli/figma`](packages/figma) | `lens-figma`: three transports — CDP, the companion plugin, and browser UI automation — over Figma's Plugin API. |

## Transports

- **CDP** connects to Figma Desktop on port 9222 and gets the full Plugin API.
- **Plugin** bridges to Figma in a browser through the companion plugin, with the same access.
- **Browser** falls back to UI automation through the `lens` CLI and its Chrome extension, covering 34 operations.

Only the browser transport depends on `@lens-cli/lens`; CDP and the plugin work without the extension installed.

## Development

```bash
npm test
bash scripts/consumer-proof.sh
```

The consumer proof packs both packages, installs them into a throwaway consumer with an isolated HOME, and exercises the installed bin.
