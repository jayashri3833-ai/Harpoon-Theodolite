# Harpoon Theodolite

A 2D precision surveying, grappling-winch, and optical-beam platformer built with HTML5 Canvas and zero-dependency native ES Modules.

## Environment & Architecture

- **Runtime**: Modern Browser ES Modules (`<script type="module">`)
- **Dev Server**: Python 3.12 (`server.py` with strict JS/CSS MIME types & no-cache dev headers)
- **Bundler**: None required (compatible with Vite or any static HTTP server)

## Running Locally

Start the development server:

```bash
python server.py --port 5173
```

Then open `http://127.0.0.1:5173/` in a modern browser.

## Project Structure

```
harpoon-theodolite/
├── index.html
├── package.json
├── README.md
├── server.py
├── src/
│   ├── main.js
│   ├── game/       # Core loop, state machine, physics, collisions, camera, save, input
│   ├── entities/   # Player, Theodolite, Winch, Tether, Anchor, Platform, LaserViaduct, Crystal, Hazards
│   ├── levels/     # Level1 .. Level6 definitions
│   ├── ui/         # Menu, HUD, Level Select, Pause, Victory, Game Over, Settings, Tutorial
│   ├── effects/    # Particles, Weather, Web Audio synthesizer
│   └── styles/     # Stylesheet
└── assets/
    ├── images/
    ├── audio/
    └── fonts/
```
