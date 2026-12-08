import { Game } from './game/Game.js';

/**
 * Application entry point for Harpoon Theodolite.
 * Boots the game controller once the DOM is ready.
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!canvas || !uiRoot) {
    throw new Error('Required DOM containers (#game-canvas, #ui-root) were not found.');
  }

  const game = new Game({ canvas, uiRoot });
  game.init();
  game.start();

  // Expose instance for debugging during development.
  window.__HARPOON_THEODOLITE__ = game;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
