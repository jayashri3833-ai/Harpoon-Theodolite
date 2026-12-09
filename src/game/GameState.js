/**
 * Top-level finite states for Harpoon Theodolite.
 */
export const GameStates = Object.freeze({
  LOADING: 'LOADING',
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  FINAL_VICTORY: 'FINAL_VICTORY',
  GAME_OVER: 'GAME_OVER',
  SETTINGS: 'SETTINGS',
  TUTORIAL: 'TUTORIAL',
  CREDITS: 'CREDITS',
});

export const VALID_TRANSITIONS = Object.freeze({
  [GameStates.LOADING]: new Set([GameStates.MENU, GameStates.PLAYING]),
  [GameStates.MENU]: new Set([
    GameStates.LOADING,
    GameStates.LEVEL_SELECT,
    GameStates.PLAYING,
    GameStates.TUTORIAL,
    GameStates.SETTINGS,
    GameStates.CREDITS,
  ]),
  [GameStates.LEVEL_SELECT]: new Set([
    GameStates.MENU,
    GameStates.PLAYING,
    GameStates.LOADING,
  ]),
  [GameStates.PLAYING]: new Set([
    GameStates.PAUSED,
    GameStates.VICTORY,
    GameStates.FINAL_VICTORY,
    GameStates.GAME_OVER,
    GameStates.TUTORIAL,
    GameStates.MENU,
    GameStates.LEVEL_SELECT,
  ]),
  [GameStates.PAUSED]: new Set([
    GameStates.PLAYING,
    GameStates.TUTORIAL,
    GameStates.SETTINGS,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.VICTORY]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.FINAL_VICTORY]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.CREDITS,
    GameStates.MENU,
  ]),
  [GameStates.GAME_OVER]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.SETTINGS]: new Set([
    GameStates.MENU,
    GameStates.PAUSED,
    GameStates.PLAYING,
  ]),
  [GameStates.TUTORIAL]: new Set([
    GameStates.MENU,
    GameStates.PLAYING,
    GameStates.PAUSED,
  ]),
  [GameStates.CREDITS]: new Set([
    GameStates.MENU,
    GameStates.FINAL_VICTORY,
  ]),
});

const VALID_STATE_VALUES = new Set(Object.values(GameStates));

/**
 * Manages active game state transitions with strict validation and subscriber notifications.
 */
export class GameState {
  constructor(initialState = GameStates.LOADING) {
    this.current = VALID_STATE_VALUES.has(initialState)
      ? initialState
      : GameStates.LOADING;
    this.previous = null;
    this.listeners = new Set();
  }

  isValid(state) {
    return VALID_STATE_VALUES.has(state);
  }

  canTransition(nextState) {
    if (!this.isValid(nextState)) {
      return false;
    }
    if (this.current === nextState) {
      return false;
    }
    const allowed = VALID_TRANSITIONS[this.current];
    return !allowed || allowed.has(nextState);
  }

  set(nextState, { force = false } = {}) {
    if (!this.isValid(nextState)) {
      console.warn(`[GameState] Ignored invalid state: ${String(nextState)}`);
      return false;
    }
    if (this.current === nextState) {
      return false;
    }
    if (!force && !this.canTransition(nextState)) {
      console.warn(
        `[GameState] Blocked disallowed transition: ${this.current} -> ${nextState}`
      );
      return false;
    }

    this.previous = this.current;
    this.current = nextState;
    for (const listener of this.listeners) {
      try {
        listener(this.current, this.previous);
      } catch (err) {
        console.error('[GameState] Listener error:', err);
      }
    }
    return true;
  }

  is(state) {
    return this.current === state;
  }

  onChange(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
