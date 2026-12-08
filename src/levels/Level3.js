export const Level3 = {
  id: 'level-3',
  name: 'Optical Viaduct',
  subtitle: 'Time your grapple swings between pulsed laser viaducts.',
  worldWidth: 1900,
  worldHeight: 720,
  weather: 'storm',
  spawn: { x: 110, y: 500 },
  goal: { x: 1740, y: 360, width: 56, height: 80 },
  platforms: [
    { x: 40, y: 560, width: 280, height: 48 },
    { x: 520, y: 520, width: 240, height: 48 },
    { x: 1040, y: 480, width: 240, height: 48 },
    { x: 1580, y: 440, width: 260, height: 48 },
  ],
  anchors: [
    { x: 410, y: 280 },
    { x: 900, y: 240 },
    { x: 1440, y: 220 },
  ],
  crystals: [
    { x: 410, y: 390 },
    { x: 900, y: 350 },
    { x: 1440, y: 330 },
  ],
  viaducts: [
    { x: 880, y: 300, width: 20, height: 220, period: 3.0, dutyCycle: 0.45, phase: 0 },
  ],
  hazards: [],
};
