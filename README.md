# Echo Shift

A five-level Phaser puzzle game. Record up to five seconds of movement and replay it as an echo that holds a pressure plate while you move through the gate.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Install and run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Open **Settings** from the title or pause menu to choose QWERTY (WASD), AZERTY (ZQSD), or custom movement keys and rebind all actions. Arrow keys always remain available for movement. Settings save separately from level progress. Touchscreens have an on-screen D-pad and record/replay buttons.

## Production build

```bash
npm run build
npm run preview
```

The static production site is written to `dist/`. Deploy the contents of that directory to any static host. Vite uses the `/echo-shift/` base path for this repository's GitHub Pages project site.

## GitHub Pages

This project is configured for `https://vicvaneeckhout5-hub.github.io/echo-shift/`. Push to `main` to build and deploy automatically with `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** if it is not already selected.

Completed levels are saved in browser local storage. Clearing site data or using a different browser/device resets progress.
