import { describe, expect, test } from "vitest";
import { replay } from "@yourtetris/game-logic";
import { createClock } from "../src/game/clock.js";
import { createSession } from "../src/game/session.js";
import { createKeyboard } from "../src/input/keyboard.js";
import { DEFAULT_SETTINGS } from "../src/settings.js";

const GAME = { gameId: "partida", seed: 2026, expiresAt: 2_000_000_000 };
const FRAME = 1000 / 60;

const setup = (requestGame = async () => GAME) => {
  const phases = [];
  const keyboard = createKeyboard(DEFAULT_SETTINGS);
  const session = createSession({
    requestGame,
    inputs: [keyboard],
    onChange: (phase) => phases.push(phase),
    now: () => 1_765_700_000_000,
  });
  let time = 0;
  const frames = (count) => {
    for (let i = 0; i < count; i++) session.frame((time += FRAME));
  };
  const wait = (ms) => (time += ms);
  return { session, keyboard, phases, frames, wait };
};
const started = async () => {
  const context = setup();
  await context.session.prepare();
  await context.session.start();
  context.frames(1); // El primer cuadro solo marca la hora inicial.
  return context;
};

describe("RNF-06: reloj", () => {
  test.each([30, 60, 120])("WEB-14: 60 ticks por segundo a %i Hz", (hz) => {
    const clock = createClock();
    clock.frame(0);
    let ticks = 0;
    for (let i = 1; i <= hz; i++) ticks += clock.frame((i * 1000) / hz);
    expect(ticks).toBe(60);
  });

  test("WEB-14: una pestaña congelada no avanza el juego de golpe", () => {
    const clock = createClock();
    clock.frame(0);
    expect(clock.frame(60_000)).toBe(15);
  });
});

describe("RF-02: semilla", () => {
  test("WEB-16: con la semilla lista, empieza al instante", async () => {
    const { session, phases } = setup();
    await session.prepare();
    expect(phases).toEqual(["loading", "ready"]);
    session.start();
    expect(session.phase).toBe("playing");
  });

  test("WEB-16: si la semilla tarda, espera y empieza al recibirla", async () => {
    let respond;
    const { session, phases } = setup(
      () => new Promise((resolve) => (respond = resolve)),
    );
    const ready = session.prepare();
    session.start();
    expect(session.phase).toBe("waiting");
    respond(GAME);
    await ready;
    expect(phases).toEqual(["loading", "waiting", "playing"]);
  });

  test("WEB-16: si falla, se puede intentar de nuevo", async () => {
    let calls = 0;
    const { session } = setup(async () => {
      if (++calls === 1) throw new Error("sin red");
      return GAME;
    });
    await session.prepare();
    expect([session.phase, session.error.message]).toEqual([
      "error",
      "sin red",
    ]);
    await session.start();
    expect(session.phase).toBe("playing");
  });

  test("WEB-16: una semilla caducada se pide otra vez", async () => {
    const games = [
      { ...GAME, expiresAt: 1 },
      { ...GAME, gameId: "nueva" },
    ];
    const { session } = setup(async () => games.shift());
    await session.prepare();
    await session.start();
    expect(session.phase).toBe("playing");
    expect(games).toEqual([]);
  });
});

describe("RF-05: pausa", () => {
  test("WEB-13: en pausa la simulación no avanza", async () => {
    const { session, frames, wait } = await started();
    frames(30);
    session.pause();
    expect(session.state.tick).toBe(30);
    frames(100);
    wait(60_000);
    expect(session.state.tick).toBe(30);
    session.resume();
    frames(1);
    expect(session.state.tick).toBe(30);
    frames(10);
    expect(session.state.tick).toBe(40);
  });

  test("WEB-13: el soft drop se apaga al reanudar", async () => {
    const { session, keyboard, frames } = await started();
    keyboard.press("ArrowDown");
    frames(2);
    expect(session.state.softDrop).toBe(true);
    session.pause();
    session.resume();
    expect(session.state.softDrop).toBe(false);
  });
});

describe("RF-07: fin de partida", () => {
  test("WEB-21: solo hay algo que entregar al llegar al game over", async () => {
    const { session, keyboard, frames } = await started();
    expect(session.result()).toBeNull();
    session.pause();
    expect(session.result()).toBeNull();
    session.resume();
    frames(1);
    while (session.phase === "playing") {
      keyboard.press("Space");
      keyboard.release("Space");
      frames(1);
    }
    expect(session.phase).toBe("over");
    const { gameId, log, ticks } = session.result();
    expect(gameId).toBe("partida");
    expect(replay(GAME.seed, log, ticks)).toMatchObject({
      ok: true,
      gameOver: true,
      score: session.state.score,
    });
  });

  test("WEB-21: pedir otra partida descarta la anterior", async () => {
    const { session, frames } = await started();
    frames(20);
    await session.prepare();
    expect(session.result()).toBeNull();
    expect(session.state.tick).toBe(0);
  });

  test("WEB-23: el segundo hold no llega al log", async () => {
    const { session, keyboard, frames } = await started();
    for (let i = 0; i < 2; i++) {
      keyboard.press("KeyC");
      keyboard.release("KeyC");
      frames(1);
    }
    while (session.phase === "playing") {
      keyboard.press("Space");
      keyboard.release("Space");
      frames(1);
    }
    const { log, ticks } = session.result();
    expect(log.filter(([, action]) => action === "hold")).toEqual([
      [0, "hold"],
    ]);
    expect(replay(GAME.seed, log, ticks).ok).toBe(true);
  });
});
