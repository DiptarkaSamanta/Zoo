# WILD ARENA — Animal Battle Royale

## 1. Project Description

**WILD ARENA** is a fast-paced, single-player, top-down Animal Battle Royale game playable directly in the browser. Drop onto a tropical island against 19 intelligent AI opponents, choose from 53 original max-level animal fighters—each equipped with a multi-weapon loadout (Bow, Spear, Shotgun, Bomb), Passive, Active (`Q`), and Primal Instinct—conceal yourself in dense jungle bushes, cross wooden bridges, and outlast the shrinking storm circle to become the final survivor.

All 53 characters are unlocked and permanently at maximum power from the very first match—no upgrades, loot boxes, or progression grind required.

## 2. Technologies Used

- **HTML5 & HTML5 Canvas API** — 60 FPS delta-time 2D top-down rendering, procedural animated animal sprites, dynamic shadows, projectiles, explosions, and storm effects.
- **TypeScript & React** — Modular game architecture, character select, responsive HUD, minimap, pause/end modals, and touch controls.
- **Tailwind CSS** — Clean UI styling and responsive layouts.
- **Web Audio API** — Synthesized tropical background music and distinct weapon, ability, hit, explosion, and victory/defeat sound effects with zero external audio file dependencies.
- **Web Storage (`localStorage`)** — Local persistence of volume, graphics quality, camera sensitivity, and tutorial state.
- **Vite** — Fast static bundling configured with relative paths (`base: './'`) for offline and GitHub Pages hosting.

## 3. How to Run Locally

1. **Install Node.js** (LTS 18+ recommended) from [nodejs.org](https://nodejs.org/).
2. Open a terminal in the project folder and install dependencies:
   ```bash
   npm install
   ```
3. Start the local development server:
   ```bash
   npm run dev
   ```
4. Open Google Chrome on Windows 10 or Windows 11 and navigate to `http://localhost:3000`.
5. To build a standalone static version for production:
   ```bash
   npm run build
   ```
   The compiled static site will be generated inside the `dist/` folder and can be served by any static host.

## 4. How to Upload to GitHub

1. Create a new public repository on [github.com](https://github.com) (for example, `wild-arena`).
2. Initialize Git and push your project files from the project root:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Wild Arena Battle Royale"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/wild-arena.git
   git push -u origin main
   ```
3. To publish the prebuilt static bundle directly, run `npm run build` and deploy the `dist/` folder (for example via GitHub Actions or `gh-pages`).

## 5. How to Enable GitHub Pages

Option A — **Deploy from `dist/` via GitHub Actions (Recommended)**:
1. Open your repository on GitHub and click **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Create `.github/workflows/deploy.yml` in your repository that runs `npm ci && npm run build` and uploads the `dist/` directory using `actions/upload-pages-artifact` and `actions/deploy-pages`.

Option B — **Manual `gh-pages` branch**:
1. Run `npm run build`.
2. Push the contents of `dist/` to a `gh-pages` branch.
3. In **Settings → Pages**, select **Deploy from a branch** → `gh-pages` → `/ (root)` and click **Save**.
4. Wait 1–2 minutes and open `https://YOUR_USERNAME.github.io/wild-arena/`.

## 6. How to Update the Game

1. Edit any gameplay module inside `src/game/` (e.g., `characters.ts`, `weapons.ts`, `abilities.ts`, `map.ts`, `botAI.ts`) or UI component inside `src/components/`.
2. Test locally with `npm run dev` and verify TypeScript compilation with `npm run build`.
3. Commit and push your changes to GitHub:
   ```bash
   git add .
   git commit -m "Update Wild Arena gameplay balance"
   git push
   ```
   GitHub Pages will automatically rebuild and serve the updated game.

## 7. How to Troubleshoot Common Errors

- **Blank page after GitHub Pages deployment**:
  Ensure `vite.config.ts` keeps `base: './'` and that you are deploying the built `dist/` folder (not the raw TypeScript `src/` folder).
- **No sound or music on launch**:
  Modern browsers block audio until the first user click or keypress. Click **PLAY** or any menu button to initialize the Web Audio API context, and check **Settings** to confirm Master, Music, and SFX sliders are above `0%`.
- **Keyboard movement stops responding**:
  Click directly inside the game canvas if focus shifted to a browser toolbar, or press `ESC` to check whether the match was auto-paused after switching browser tabs.
- **Low frame rate on battery-saving laptops**:
  Open **Settings** from the Main Menu and switch **Graphics Quality** from `high` to `medium` or `low`.
