/**
 * Top-level finite states for Harpoon Theodolite.
 */
export const GameStates = Object.freeze({
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  GAME_OVER: 'GAME_OVER',
  SETTINGS: 'SETTINGS',
  TUTORIAL: 'TUTORIAL',
  CREDITS: 'CREDITS',
});

/**
 * Manages active game state transitions and notifies subscribers.
 */
export class GameState {
  constructor(initialState = GameStates.MENU) {
    this.current = initialState;
    this.previous = null;
    this.listeners = new Set();
  }

  set(nextState) {
    if (this.current === nextState) {
      return;
    }
    this.previous = this.current;
    this.current = nextState;
    for (const listener of this.listeners) {
      listener(this.current, this.previous);
    }
  }

  is(state) {
    return this.current === state;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
