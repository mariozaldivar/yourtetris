import {
  TICKS_PER_SECOND,
  VISIBLE_HEIGHT,
  createGame,
  filterLegal,
  pieceCells,
  step,
} from "../src/index.js";
import { buildFixture, snapshot } from "./snapshot.js";

const DAS_TICKS = 10;
const ARR_TICKS = 2;
const TICK_MS = 1000 / TICKS_PER_SECOND;
const PRESS = {
  ArrowUp: "cw",
  KeyX: "cw",
  KeyZ: "ccw",
  KeyC: "hold",
  ShiftLeft: "hold",
  ShiftRight: "hold",
  Space: "hardDrop",
  ArrowDown: "softDropOn",
};
const SIDES = { ArrowLeft: "left", ArrowRight: "right" };

const $ = (id) => document.getElementById(id);

// `game` es lo que se muestra: grabación en curso o reproducción de un fixture.
let game = null;
let state = null;
let running = false;
let recording = false;
let pending = [];
let held = null;

function draw() {
  const { rows, ...info } = snapshot(state);
  const grid = Array.from({ length: VISIBLE_HEIGHT + 2 }, (_, y) => [
    ...(rows[y] ?? ".........."),
  ]);
  for (const [x, y] of state.piece ? pieceCells(state.piece) : []) {
    if (grid[y]) grid[y][x] = "@";
  }
  const board = grid.map((row) => row.join(" ")).reverse();
  board.splice(2, 0, "- ".repeat(10).trim());
  $("view").textContent = `${board.join("\n")}\n\n${JSON.stringify(info)}`;
  $("tick").value = state.tick;
}

function advance(actions) {
  if (recording) {
    for (const action of actions) game.log.push([state.tick, action]);
  }
  state = step(state, actions);
  if (!state.gameOver) return;
  running = false;
  if (recording) {
    recording = false;
    game.ticks = state.tick;
    $("tick").max = game.ticks;
    $("download").disabled = false;
  }
}

function loggedActions() {
  return game.log.filter(([t]) => t === state.tick).map(([, a]) => a);
}

function playerActions() {
  const actions = pending;
  pending = [];
  if (held) {
    held.ticks++;
    const repeat = held.ticks - DAS_TICKS;
    if (repeat >= 0 && repeat % ARR_TICKS === 0) actions.push(held.action);
  }
  return filterLegal(state, actions);
}

function goTo(tick) {
  running = false;
  state = createGame(game.seed);
  while (state.tick < tick && !state.gameOver) advance(loggedActions());
  draw();
}

let last = performance.now();
let elapsed = 0;
function frame(now) {
  elapsed = Math.min(elapsed + now - last, 250);
  last = now;
  while (elapsed >= TICK_MS) {
    elapsed -= TICK_MS;
    if (running) advance(recording ? playerActions() : loggedActions());
  }
  if (state) draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener("keydown", (event) => {
  if (!recording || !state || state.gameOver) return;
  if (event.code === "Escape") running = !running;
  const side = SIDES[event.code];
  const action = side ?? PRESS[event.code];
  if (!action) return;
  event.preventDefault();
  if (event.repeat || !running) return;
  pending.push(action);
  if (side) held = { code: event.code, action, ticks: 0 };
});

addEventListener("keyup", (event) => {
  if (held?.code === event.code) held = null;
  if (recording && event.code === "ArrowDown") pending.push("softDropOff");
});

$("record").onclick = (event) => {
  event.target.blur();
  game = { origin: "manual", seed: $("seed").valueAsNumber >>> 0, log: [] };
  state = createGame(game.seed);
  pending = [];
  held = null;
  recording = running = true;
  $("download").disabled = true;
};

$("download").onclick = () => {
  const body = JSON.stringify(buildFixture(game));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body]));
  link.download = `manual-${game.seed}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
};

async function load() {
  const response = await fetch(`/fixtures/games/${$("games").value}`);
  game = await response.json();
  recording = false;
  $("tick").max = game.ticks;
  goTo(0);
}

$("games").onchange = load;
$("play").onclick = async () => {
  if (recording || !game) await load();
  if (state.gameOver) goTo(0);
  running = !running;
};
$("tick").oninput = (event) => !recording && game && goTo(+event.target.value);
$("back").onclick = () => !recording && game && goTo(state.tick - 1);
$("forward").onclick = () => !recording && game && goTo(state.tick + 1);

$("seed").value = crypto.getRandomValues(new Uint32Array(1))[0];
for (const name of await (await fetch("/games")).json()) {
  $("games").add(new Option(name));
}
