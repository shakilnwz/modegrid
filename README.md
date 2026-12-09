# ModeGrid

Minimal macOS-inspired responsive device simulator for developers (Chrome Manifest V3).

Click the **ModeGrid** toolbar icon on any `localhost` or live URL to immediately preview the active tab side-by-side across phones, tablets, laptops, and desktop viewports — click it again to toggle cleanly back to the raw page.

## Features

- **One-Click Multi-Device Toggle**: Clicking the extension icon transforms the current tab into the Multi-device layout (`Phone + Laptop` by default) and toggles back to the original page on a second click.
- **Single & Multi Modes + Presets**: Switch effortlessly between `Multi` and `Single` modes or curated presets (*Phone + Laptop*, *Responsive Trio*, *Mobile Pair*, *Single Phone*).
- **Curated Device Catalog + Custom Sizes**: Built-in phone, tablet, laptop, and desktop viewports, inline `W × H` editing, device rotation, and persistent custom viewport creation (`⌘K`).
- **Auto-Fit & Custom Zoom**: Responsive `ResizeObserver` fit-to-stage scaling alongside `-` / `+` stepping and direct custom zoom percentage input (`25%`–`150%`).
- **Hardware Frames or Frameless**: Toggle understated Apple-inspired device bezels (Dynamic Island, classic phone, tablet, MacBook, Studio Display) or clean `1px` frameless viewports.
- **Adaptive Light / Dark / System UI**: Translucent frosted glass chrome on a subtle dot-grid canvas with `tabular-nums` monospace measurements.
- **Tab-Scoped Framing Bypass**: Uses Manifest V3 `declarativeNetRequest.updateSessionRules` strictly scoped to active ModeGrid workbench tabs (`sub_frame` only) so local dev servers and sites with `X-Frame-Options` / `CSP frame-ancestors` render cleanly without relaxing normal browsing security.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+M` | Toggle ModeGrid on active tab |
| `⌘L` / `Ctrl+L` | Focus URL bar |
| `⌘K` / `Ctrl+K` | Open Spotlight device picker |
| `⌘0` / `Ctrl+0` | Fit all devices to stage |
| `⌘+` / `⌘-` (`Ctrl+` / `Ctrl-`) | Zoom in / out |
| `Esc` | Close active popover |

## Install from Release

1. Download `modegrid-v<version>.zip` from [GitHub Releases](https://github.com/shakilnwz/modegrid/releases).
2. Unzip the archive into a folder (for example, `modegrid/`).
3. Open `chrome://extensions` in Chrome and enable **Developer mode**.
4. Click **Load unpacked** and select the unzipped folder containing `manifest.json`.

## Development

```bash
pnpm install
pnpm dev       # Preview workbench UI in browser
pnpm typecheck # TypeScript check
pnpm test      # Run Vitest unit tests
pnpm build     # Build extension bundle into dist/
pnpm package   # Build and create release/modegrid-v<version>.zip + .sha256
```

## Planned Improvements (v2+)

- Synced cross-origin scroll & navigation across active devices
- DPR-accurate PNG screenshot export per device
- Mobile User-Agent & Client Hints toggle in Single mode
- Drag-to-reorder devices, trackpad pan/pinch, and custom saved presets
- Optional compact quick-launch preset popover

## License

[MIT](LICENSE)
