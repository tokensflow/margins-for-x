# Margins: Art for X · 画边

English | [简体中文](README.zh-CN.md)

Public-domain masterpieces in the empty margins of X.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-settings-night.jpg">
  <img src="docs/screenshot-settings.jpg" alt="Van Gogh's Wheat Field with Cypresses on both sides of the X timeline, with the settings panel open; in dark mode, Van der Neer's Moonlit Landscape with Bridge behind X's dark theme">
</picture>

Margins is a Chrome extension (Manifest V3, no build step) that fills the blank space on both sides of the X timeline with a Chinese or European painting, the way some new-tab extensions show a masterpiece on every new tab. The same painting continues behind the timeline on the home feed and on post pages. The timeline itself is not touched. It also adds an optional **Refresh posts** button at the bottom of the home feed.

Current version: **2.0.1**. The interface is in Simplified Chinese for now.

| | Chinese landscape | European painting |
| --- | --- | --- |
| Day | ![Wang Hui's landscape after Juran and Yan Wengui around the X timeline](docs/screenshot-chinese.jpg) | ![Van Gogh's Wheat Field with Cypresses around the X timeline](docs/screenshot-van-gogh.jpg) |
| Night | ![Summer Mountains, attributed to Qu Ding, around X's dark timeline](docs/screenshot-night-qu-ding.jpg) | ![Friedrich's Two Men Contemplating the Moon around X's dark timeline](docs/screenshot-night-friedrich.jpg) |

The timeline posts, accounts, and avatar in these screenshots are mock content.

## Features

- **22 bundled paintings**: 12 Chinese (Wang Hui, Ni Zan, Dong Qichang, Guo Xi, Wang Meng and others) and 10 European (Van Gogh, Monet, Bruegel, Rembrandt, Turner, Friedrich and others), all public domain from The Metropolitan Museum of Art and the National Gallery of Art.
- **Day and night**: follows X's theme by default. In dark mode only the 9 dark-toned works are used, so the margins do not glare. You can also force day or night.
- **Gallery**: thumbnails grouped by region; click to switch, or step with previous / next. Both sides always change together.
- **Shuffle**: pick a random work that is never the current one. Optional auto-shuffle every 5 minutes, which waits while you are reading, typing, scrolling, or the tab is hidden.
- **Two ways to open settings**: the image button at the bottom right of X, or the extension icon in the Chrome toolbar. Changes apply to every open X tab at once.
- **Native refresh**: the Refresh posts button clicks X's own "Show new posts" control, or falls back to X's home link. It never reloads the page. It can be turned off.
- **Fully local**: images ship with the extension. No museum requests, telemetry, remote scripts, or servers.

## Install

1. Download this repository as a ZIP and unzip it, or run:

   ```sh
   git clone https://github.com/tokensflow/margins-for-x.git
   ```

2. Open `chrome://extensions/` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.
5. Open [x.com/home](https://x.com/home). Reload any X tab that was already open.
6. Optional: pin the extension from the puzzle-piece menu to open settings from the toolbar.

No `npm install`, bundler, or X API key is needed. Keep the folder where it is; Chrome loads the extension from it. After pulling an update, click **Reload** on the extension card and reload X.

## Where it shows

The art appears on `/home` and on post detail pages (`/<user>/status/<id>`, `/i/web/status/<id>`, including photo and video routes). Moving between them keeps the same painting. The refresh button only appears on the home feed. When the right margin is narrower than 250 px, the settings button hides so it never covers posts.

## Permissions and data

- The content script only runs on `https://x.com/*`.
- The only permission is `storage`, used to share preferences between the page panel, the toolbar popup, and open tabs. Preferences (selected work, light/dark mode, auto-shuffle, button toggles, and whether X is dark) stay in `chrome.storage.local`.
- No cookies, history, tabs, or background permissions. No analytics.

## Limitations

Margins depends on X's current page structure. An X redesign may require selector updates. The "Show new posts" detection matches Simplified Chinese and English. Tested in desktop Chrome only; it needs Manifest V3, the Navigation API, `requestIdleCallback`, and CSS `color-mix()`.

Only the image being shown is decoded, thumbnails load the first time the panel opens, and auto-shuffle runs in idle time. That keeps the extra work small, but not zero.

## Development

With Node.js 20 or later:

```sh
npm run check
npm test
```

The tests use a lightweight mock DOM with no dependencies. They cover refresh target selection, route changes, lazy loading, synchronized sides, the gallery, day/night pools, preference migration, page/popup sync, and auto-shuffle guards. They are not a substitute for checking in real Chrome.

```text
manifest.json       entry point, permissions, resources
refresh.js/.css     native refresh button
artworks.js         artwork list and selection rules (page and popup)
settings-ui.js/.css settings panel (page and popup)
art.js/.css         margins, page settings button, shuffle and auto-shuffle
popup.html/.js/.css toolbar popup
art/                22 bundled images; art/thumbs/ has gallery thumbnails
ARTWORKS.txt        sources and museum accession numbers
docs/               README screenshots
icons/              Lucide icon, toolbar PNGs, and license
tests/              dependency-free regression tests
```

### Adding a painting

Use a public-domain image. Add a compressed copy to `art/`, make a 160 × 120 thumbnail with the same file name, register it in the `artworks` array in `artworks.js` (file, region, title, year, layout), and add its source to `ARTWORKS.txt`:

```sh
magick art/new-work.jpg -resize '160x120^' -gravity center -extent 160x120 -strip -quality 75 art/thumbs/new-work.jpg
```

Pull requests with new works are welcome, especially ones that read well behind X's dark themes.

## License

Code is released under the [MIT License](LICENSE). The paintings are public domain; see [ARTWORKS.txt](ARTWORKS.txt) for sources. The Lucide icon is under the [ISC License](icons/LICENSE-lucide.txt).

Margins is an independent project and is not affiliated with X Corp. or with either museum.
