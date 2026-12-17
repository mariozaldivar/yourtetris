import { createGame, filterLegal, step } from "@yourtetris/game-logic";
import { createClock } from "./clock.js";

/** @typedef {"loading"|"ready"|"waiting"|"playing"|"paused"|"over"|"error"} Phase */

/**
 * Lleva una partida desde que se pide la semilla hasta el game over.
 *
 * - `loading`: pidiendo la semilla. `waiting`: el jugador ya quiso empezar.
 * - `error`: no se pudo pedir la semilla; `start()` lo intenta de nuevo.
 * @param {object} options
 * @param {() => Promise<{ gameId: string, seed: number, expiresAt: number }>} options.requestGame
 * @param {{ tick: () => string[], reset: () => void }[]} options.inputs Capas de input.
 * @param {(phase: Phase) => void} options.onChange
 * @param {(lock: import("@yourtetris/game-logic").LockResult, before: import("@yourtetris/game-logic").GameState) => void} [options.onLock]
 *   Se fijó una pieza. Recibe el resultado y el estado del tick anterior.
 * @param {(actions: string[], before: import("@yourtetris/game-logic").GameState) => void} [options.onActions]
 *   El jugador actuó en este tick. Recibe las acciones y el estado del tick anterior.
 * @param {() => number} [options.now] Hora en ms.
 */
export function createSession({
  requestGame,
  inputs,
  onChange,
  onLock = () => {},
  onActions = () => {},
  now = Date.now,
}) {
  let phase = null;
  let game = null;
  let state = null;
  let log = [];
  let error = null;
  let clock = createClock();
  let lastRequest = 0;

  const enter = (next) => {
    phase = next;
    onChange(phase);
  };

  const begin = () => {
    inputs.forEach((input) => input.reset());
    clock = createClock();
    enter("playing");
  };

  const prepare = async () => {
    const request = ++lastRequest;
    game = null;
    state = null;
    log = [];
    error = null;
    enter("loading");
    try {
      const response = await requestGame();
      // Otra petición posterior reemplazó a esta.
      if (request !== lastRequest) return;
      game = response;
      state = createGame(game.seed);
      if (phase === "waiting") begin();
      else enter("ready");
    } catch (reason) {
      if (request !== lastRequest) return;
      error = reason;
      enter("error");
    }
  };

  const advance = (actions) => {
    const before = state;
    for (const action of actions) log.push([state.tick, action]);
    state = step(state, actions);
    if (actions.length > 0) onActions(actions, before);
    if (state.lastLock !== before.lastLock) onLock(state.lastLock, before);
  };

  const tick = () =>
    advance(
      filterLegal(
        state,
        inputs.flatMap((input) => input.tick()),
      ),
    );

  return {
    get phase() {
      return phase;
    },
    get state() {
      return state;
    },
    get error() {
      return error;
    },
    /** Semilla de la partida, o `null` si aún no llega. */
    get seed() {
      return game?.seed ?? null;
    },

    /** Pide una partida nueva y descarta la actual. */
    prepare,

    /** Empieza a jugar, o espera a que llegue la semilla. */
    async start() {
      if (phase === "loading") enter("waiting");
      else if (phase === "error" || phase === "ready") {
        const expired = game && game.expiresAt * 1000 <= now();
        if (phase === "ready" && !expired) {
          begin();
          return;
        }
        const request = prepare();
        enter("waiting");
        await request;
      }
    },

    pause() {
      if (phase !== "playing") return;
      clock.stop();
      enter("paused");
    },

    resume() {
      if (phase !== "paused") return;
      inputs.forEach((input) => input.reset());
      // El jugador pudo soltar la tecla o el dedo durante la pausa.
      if (state.softDrop) advance(["softDropOff"]);
      enter(state.gameOver ? "over" : "playing");
    },

    /**
     * Avanza la partida hasta la hora de este cuadro.
     * @param {number} time Hora del cuadro en ms.
     */
    frame(time) {
      if (phase !== "playing") return;
      for (let due = clock.frame(time); due > 0 && !state.gameOver; due--) {
        tick();
      }
      if (state.gameOver) enter("over");
    },

    /**
     * Datos de la entrega. Solo existen al terminar la partida.
     * @returns {{ gameId: string, ticks: number, log: [number, string][] } | null}
     */
    result() {
      if (phase !== "over") return null;
      return { gameId: game.gameId, ticks: state.tick, log };
    },
  };
}
