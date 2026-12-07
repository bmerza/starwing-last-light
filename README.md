# STARWING // Last Light

A polished, playable Star Fox-inspired rail shooter that runs in the browser with vanilla Three.js. No game engine, no art pipeline, no runtime CDN — the whole campaign is a static folder you can open directly.

![Main menu](screenshots/01-main-menu.png)

## Highlights

- **5 playable missions** across distinct sectors (Corneria, Asteroid Belt, Titan Station, Solar Flare, Andromeda Core)
- **5 boss fights**, one per sector
- **Complete gameplay loop**: menu → briefing → launch → combat → results/victory, with pause/resume
- **Procedural visuals and audio**: ships, environments, VFX, and sound effects are generated at runtime
- **Fully offline / asset-free**: local vendored Three.js, no external runtime dependencies
- **Persistence**: best score and completion saved in `localStorage`
- **Lightweight build**: ~1.4 MB standalone bundle

## Gameplay

- Mouse: aim and steer
- Keyboard: offset movement and pace (boost/brake)
- Combat: twin lasers, lock-on missiles, barrel roll evade/deflect, combo scoring
- HUD: shield, missiles, combo chain, velocity, mission progress

![Mission 1 gameplay](screenshots/02-gameplay-mission-1.png)

![Mission 5 gameplay](screenshots/03-gameplay-mission-5.png)

## Quick Start

### Option A — Open directly (recommended for this build)

1. Open `index.html` in a modern desktop browser (double-click works).
2. The loading screen should transition to the main menu.

If you see a navigation/loading error, make sure `build/game.bundle.js` exists and do a hard reload (`Cmd+Shift+R` / `Ctrl+Shift+R`).

### Option B — Run a local static server

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

### Dev shortcut

Launch a mission directly:

- `index.html?autostart=1` … `index.html?autostart=5`

## Project Structure

```text
.
├── index.html                      # Game entry point (loads standalone bundle)
├── style.css                       # UI/HUD styling
├── build/
│   └── game.bundle.js              # Generated standalone classic-script bundle
├── build-standalone.py             # Rebuilds the bundle from src/ + vendored Three.js
├── src/
│   ├── game.js                     # Main loop, state machine, input, combat, bosses
│   ├── factories.js                # Procedural ships, environments, effects
│   ├── data.js                     # Mission definitions and tuning
│   └── audio.js                    # Synthesized WebAudio sound engine
├── vendor/
│   └── three.module.js             # Local Three.js (r0.169.0)
├── screenshots/                    # In-game screenshots
└── STARWING-Technical-Pitch.pptx   # 5-slide technical pitch deck
```

## Development Notes

The modular ES-module sources in `src/` are the source of truth. Because browsers block ES modules on `file://`, the game is shipped with a generated classic-script bundle for direct opening.

After editing files in `src/` (or the vendored Three.js), regenerate the bundle:

```bash
python3 build-standalone.py
```

## Technical Pitch Deck

The repository includes a 5-slide technical pitch deck:

- [`STARWING-Technical-Pitch.pptx`](./STARWING-Technical-Pitch.pptx)

Deck outline:
1. Title / positioning
2. Product pitch
3. Architecture
4. Gameplay systems
5. Validation and roadmap

## Validation

The build was exercised end-to-end during development:
- All 5 missions and 5 bosses playable
- Menu/briefing/launch/pause/results/victory flow
- Mouse, keyboard, and pointer fire controls
- localStorage persistence (best score/completion)
- No-console-error baseline in headless browser run

## Tech

- Vanilla JavaScript
- Three.js (vendored, WebGL renderer)
- Web Audio API (procedural SFX)
- HTML/CSS HUD overlay

## License

This project is licensed under the GNU General Public License v3.0. See [`LICENSE`](./LICENSE) for details.
