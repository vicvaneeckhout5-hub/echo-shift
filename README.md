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

Open the local URL printed by Vite. Controls: WASD or arrow keys to move, hold **R** to record (up to five seconds), **E** to replay, **Backspace** to restart a level, and **Escape** for the title screen. Touchscreens have an on-screen D-pad and record/replay buttons.

## Production build

```bash
npm run build
npm run preview
```

The static production site is written to `dist/`. Deploy the contents of that directory to any static host (for example GitHub Pages, Netlify, or Cloudflare Pages). The relative Vite base path supports hosting from a project subdirectory.

## GitHub Pages

This project is configured for `https://vicvaneeckhout5-hub.github.io/echo-shift/`. Push to `main` to build and deploy automatically with `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions** if it is not already selected.

Completed levels are saved in browser local storage. Clearing site data or using a different browser/device resets progress.
