# Harpoon Theodolite

**A Skybound Physics Adventure** — a 2D fantasy-steampunk surveying, winch-tether platforming, and optical-bridge puzzle game built with HTML5 Canvas, Web Audio API synthesis, and zero-dependency native ES Modules.

## Prerequisites & Dependency Installation

Harpoon Theodolite uses **zero external npm runtime or build dependencies** — only a modern browser and **Python 3.12+** (or Python 3.8+) are required. No `npm install` step is needed.

- Recommended Python version: Python 3.10+ (uses standard library only)
- Recommended Browsers: Microsoft Edge, Google Chrome, Firefox, or Safari with ES Modules, Canvas 2D, `localStorage`, and Web Audio API enabled

## Starting the Development Server

Run the development server from the project root:

```bash
python server.py --port 5173
```

Then open **`http://127.0.0.1:5173/`** in your browser.

*(Optional npm script wrappers in `package.json`: `npm run dev` / `npm run start` invoke `python server.py --port 5173`.)*

## Building for Production

Bundle all ES Modules (`src/main.js` dependency tree), compact CSS (`src/styles/main.css`), static assets (`assets/`), and production `index.html` into `dist/`:

```bash
python build.py
```

Preview the compiled `dist/` build locally on port `4173`:

```bash
python server.py --dir dist --port 4173
```

Then open **`http://127.0.0.1:4173/`** in your browser.

## Controls

| Action | Input |
| --- | --- |
| Move Left / Right | `A` / `D` or `Left` / `Right Arrow` |
| Jump | `Space`, `W`, or `Up Arrow` (when grounded) |
| Aim Theodolite Telescope | `Mouse Move` or `Q` / `E` (`[` / `]`) |
| Launch & Hold Winch Tether | Hold `Left Mouse Button` or `F` |
| Activate Optical Emitter (`C1`) | `Left Click` or `F` while aimed at entry crystal |
| Pair Laser Viaduct Anchors | `Right Click`, `G`, or `B` on first anchor, then second |
| Rotate Reflective Crystal (`+15°`) | `Right Click`, `G`, or `B` aimed at a crystal |
| Reel Tether Cable In / Out | `W` / `S` or `Up` / `Down Arrow` while attached |
| Toggle Mute Audio | `M` |
| Open Field Manual / Help | `H` |
| Restart Current Level | `R` |
| Pause / Resume | `Esc` or `P` |

## How to Play & Core Mechanics

1. **Theodolite Surveying**: Aim the rotating brass sighting telescope (`angle = atan2(targetY - originY, targetX - originX)`) using mouse or keyboard. Lock onto sky anchors along your projected trajectory before firing.
2. **Winch-Tether Physics**: Hold Left Click or `F` to launch the grappling harpoon and swing across chasms. Cable tension follows `T = k * max(0, currentLength - restLength)`. Watch the tension bar and audible warnings — sustained overload snaps the line (`noSnap` disables snapping in Level 1).
3. **Anchors & Straight Laser Viaducts**:
   - **Fixed** (`brass`), **Moving** (`oscillating pulley`), **Temporary** (`copper` timed decay/respawn), **Crystal** (`cyan` optical bridge hubs), and **Reinforced** (`1.65×` tension limit).
   - Pair two valid anchors (`Right Click` or `G`/`B`) separated by `<= 520m` with an unobstructed sightline to ignite a walkable glowing blue **Laser Viaduct** bridge.
4. **Atmospheric Hazards**: Progressive and returning **Fog** lowers target visibility (reaching critical fog visibility in Level 2 triggers a game-over timer), while **Directional Wind** & periodic **Storm Gusts** deflect harpoon trajectories until compensated upwind.
5. **Crystal Resonance Optics**: Reflect beams across rotated crystals (`R = I - 2(I · N)N`) into the receptor Core to awaken dormant sky bridges.
6. **Scoring & 1–3 Stars**: Earn `1★` for objective completion, `2★` for beating the level's target time, and `3★` for meeting both the target time and efficiency threshold (tether count, zero snaps, and optional crystal pickups).

## Six-Level Overview

| Level | Name | Difficulty | Focus & Mechanics |
| --- | --- | --- | --- |
| **1** | **First Flight** | Easy | Guided tutorial across calm cloud docks; angle aiming, tether latching, laser viaduct pairing, and crossing (`noSnap` enabled). |
| **2** | **The Fog Challenge** | Normal | Multi-node viaduct puzzle (`3` required bridges) under progressive drifting fog and active cable tension snapping. |
| **3** | **Stormwind Crossing** | Medium-Hard | Directional wind deflection, telegraphed storm gusts, upwind trajectory compensation, pulsed hazard beam, and moving platforms. |
| **4** | **Crystal Resonance** | Hard | Multi-step optical reflection puzzle (`C1 → C2 → C3 → CORE`) activating dormant crystal bridge platforms. |
| **5** | **The Vanishing Dock** | Very Hard | Timed disappearing platforms, expiring temporary anchors, limited tether charges (`9`), mid-stage checkpoint recharge, and ordered Stage 1 → Stage 2 viaducts. |
| **6** | **The Sky Whale Finale** | Expert | Combines ordered viaduct stages (`1–3`), optical reflection relay (`C1 → C2 → CORE`), storm wind, moving platforms, temporary anchors, returning fog, and the Final Victory central beacon sequence. |

## Progression, Saving & Resetting Progress

- **How to Unlock Levels**: Level 1 is unlocked initially. Completing each level saves your completion, best time, best stars, and score to `localStorage` (`harpoon_theodolite_save_v1`, schema v2) and unlocks the next sequential level (`Level 1 → Level 2 → ... → Level 6`). Completed levels remain replayable anytime from **Level Selection**. Completing Level 6 triggers the **Final Victory** screen and marks campaign completion.
- **How to Reset Saved Progress**:
  1. Open **Settings** (under **Save Data**) or **Level Selection**.
  2. Click **Reset Progress**.
  3. Click **Confirm Reset** / **Confirm Reset All Progress**.  
     This resets unlocked levels back to Level 1 and clears best stars, times, and scores while preserving your audio and display preferences.

## Known Limitations

- **Audio Autoplay Policy**: Browsers keep Web Audio suspended until the first pointer click or key press; background music and SFX unlock automatically upon interaction.
- **Storage Scope**: Progression and preferences are stored locally in browser `localStorage` (`harpoon_theodolite_save_v1`) and do not sync across different browsers or cleared site data.
- **Mobile Controls**: Mobile and tablet browsers scale cleanly with responsive layouts and touch pointer aiming, while continuous lateral movement (`A`/`D`) and cable reeling (`W`/`S`) currently target keyboard input on desktop and laptop browsers.
- **Fullscreen Availability**: Fullscreen toggle visibility/availability follows the browser's `document.fullscreenEnabled` capability.

## Project Structure

```
harpoon-theodolite/
├── index.html
├── package.json
├── README.md
├── server.py           # Local dev & dist static server (Python stdlib)
├── build.py            # Production bundler -> dist/
├── src/
│   ├── main.js
│   ├── game/           # Game, GameLoop, GameState, Input, Physics, Collision, Camera, LevelManager, SaveManager
│   ├── entities/       # Player, Theodolite, Winch, Tether, Anchor, Platform, LaserViaduct, Crystal, ReflectiveCrystal, Hazards
│   ├── levels/         # Level1 .. Level6 data configurations
│   ├── ui/             # LoadingScreen, MainMenu, HUD, LevelSelect, PauseMenu, VictoryScreen, FinalVictoryScreen, GameOverScreen, Settings, Tutorial, Credits
│   ├── effects/        # Particles, Weather, SkyBackdrop, Theme, AudioManager
│   └── styles/         # main.css
└── assets/
    ├── images/
    ├── audio/
    └── fonts/
```
