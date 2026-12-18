import { QUEUE_SIZE, VISIBLE_HEIGHT } from "@yourtetris/game-logic";
import { LIMITS, NICKNAME_PATTERN } from "@yourtetris/game-logic/protocol";
import { createSession } from "../game/session.js";
import { createHistory } from "../history.js";
import { createGestures } from "../input/gestures.js";
import { createKeyboard } from "../input/keyboard.js";
import { isOffensive } from "../profanity.js";
import { loadSettings, saveSettings } from "../settings.js";
import { createSubmissions } from "../submissions.js";
import { createBoardView, drawPreview } from "./board.js";
import { formatNumber, h } from "./dom.js";
import { createEffects } from "./effects.js";
import { icon } from "./icons.js";
import { errorMessage } from "./messages.js";
import { createRankingPanel } from "./ranking-panel.js";
import { openRanking } from "./ranking.js";
import { keyName, openSettings } from "./settings.js";
import { createSound } from "./sound.js";

// Evita que las teclas o toques del final de la partida envíen el formulario.
const FORM_GUARD_MS = 600;
const TOAST_MS = 6000;

const isMissing = (error) => error?.reason === "SCOREBOARD_NOT_FOUND";

/**
 * Pantalla de juego de un scoreboard.
 * @param {HTMLElement} root
 * @param {object} context
 * @param {import("../api/index.js").ApiClient} context.api
 * @param {ReturnType<import("../storage.js").createStore>} context.store
 * @param {string} context.scoreboardId
 */
export function mountPlay(root, { api, store, scoreboardId }) {
  const history = createHistory(store);
  const sound = createSound(store);
  let settings = loadSettings(store);
  let keyboard = createKeyboard(settings);
  // Partida entregada que se muestra, mientras la siguiente se prepara detrás.
  let delivery = null;

  const title = h("h1", null, "YourTetris");
  const tool = (label, name, onclick, props) =>
    h(
      "button",
      {
        type: "button",
        class: "tool",
        "aria-label": label,
        title: label,
        onclick,
        ...props,
      },
      icon(name),
    );
  const pauseButton = tool("Pausa", "pause", () => session.pause(), {
    disabled: true,
  });
  const soundButton = tool("Sonido", "soundOn", () => {
    sound.setEnabled(!sound.enabled);
    renderSound();
  });
  const renderSound = () => {
    soundButton.setAttribute("aria-pressed", sound.enabled);
    soundButton.title = sound.enabled ? "Quitar sonido" : "Activar sonido";
    soundButton.replaceChildren(icon(sound.enabled ? "soundOn" : "soundOff"));
  };
  renderSound();
  const controlsButton = tool("Controles", "controls", () => {
    session.pause();
    openSettings(settings, (next) => {
      settings = next;
      keyboard = createKeyboard(settings);
      saveSettings(store, settings);
    });
  });
  const top100Button = h(
    "button",
    {
      type: "button",
      onclick: () => {
        session.pause();
        openRanking({ api, history, scoreboardId });
      },
    },
    "Top 100",
  );
  const score = h("dd", { "data-testid": "score" }, "0");
  const level = h("dd", { "data-testid": "level" }, "1");
  const lines = h("dd", { "data-testid": "lines" }, "0");
  const holdCanvas = h("canvas");
  const queueCanvases = Array.from({ length: QUEUE_SIZE }, () => h("canvas"));
  const canvas = h("canvas", { class: "board", "data-testid": "board" });
  const overlay = h("div", { class: "overlay" });
  const well = h("div", { class: "well" }, canvas);
  const stage = h("div", { class: "stage" }, well, overlay);
  const ranking = createRankingPanel({
    title,
    action: top100Button,
    ownGames: () =>
      new Set(history.results(scoreboardId).map(({ gameId }) => gameId)),
  });
  const toast = h("p", { class: "toast", role: "status", hidden: true });

  const game = h(
    "div",
    { class: "game" },
    h(
      "div",
      { class: "rail left" },
      h(
        "section",
        { class: "hold", "aria-label": "Pieza guardada" },
        h("h2", null, "Guardada"),
        holdCanvas,
      ),
      h(
        "dl",
        { class: "stats" },
        h("div", null, h("dt", null, "Puntos"), score),
        h("div", null, h("dt", null, "Nivel"), level),
        h("div", null, h("dt", null, "Líneas"), lines),
      ),
      h("div", { class: "tools" }, pauseButton, soundButton, controlsButton),
    ),
    stage,
    h(
      "section",
      { class: "rail right", "aria-label": "Piezas siguientes" },
      h("h2", null, "Siguientes"),
      h("div", { class: "previews" }, ...queueCanvases),
    ),
  );
  const screen = h("main", { class: "play" }, game, ranking.element, toast);
  root.replaceChildren(screen);

  const effects = createEffects(well);
  const board = createBoardView(canvas, stage, (size) => {
    effects.resize(size);
    // Los laterales miden lo mismo que el tablero, sin las filas de aparición.
    game.style.setProperty("--board", `${size.cell * VISIBLE_HEIGHT}px`);
  });
  const gestures = createGestures(board.cellWidth);

  const showToast = (message) => {
    toast.textContent = message;
    toast.hidden = false;
    setTimeout(() => (toast.hidden = true), TOAST_MS);
  };

  const submissions = createSubmissions({
    api,
    store,
    onOutcome: (submission, outcome) => {
      const { gameId, nickname } = submission;
      if (outcome.result) {
        history.addResult(submission.scoreboardId, {
          gameId,
          nickname,
          score: outcome.result.score,
          lines: outcome.result.lines,
          level: outcome.result.level,
          sentAt: Date.now(),
        });
        // El ranking de la API puede tardar unos segundos en incluirla.
        if (submission.scoreboardId === scoreboardId) {
          ranking.add({ gameId, nickname, score: outcome.result.score });
        }
      }
      if (delivery?.gameId === gameId) {
        delivery = { ...delivery, ...outcome };
        if (outcome.result) sound.play("sent");
        renderOverlay();
      } else if (outcome.result) {
        showToast(
          `Se envió tu partida pendiente: ${formatNumber(outcome.result.score)} puntos.`,
        );
      }
    },
  });

  const session = createSession({
    requestGame: () => api.startGame(scoreboardId),
    inputs: [
      { tick: () => keyboard.tick(), reset: () => keyboard.reset() },
      gestures,
    ],
    onChange: (phase) => {
      if (phase === "over") {
        effects.gameOver();
        sound.play("gameOver");
      } else if (phase !== "playing") effects.clear();
      if (phase === "paused") {
        sound.play("pause");
        loadRanking();
      }
      renderOverlay();
    },
    onLock: (lock, before) => {
      effects.lock(lock, before);
      sound.lock(lock, before.piece.y - lock.piece.y > 1);
      if (session.state.level > before.level) {
        effects.levelUp(session.state.level);
        sound.play("levelUp");
      }
    },
    onActions: (actions, before) => {
      const { piece } = session.state;
      if (actions.includes("hold")) sound.play("hold");
      else if (session.state.lastLock !== before.lastLock || !piece) return;
      else if (piece.state !== before.piece?.state) sound.play("rotate");
      else if (piece.x !== before.piece.x) sound.play("move");
    },
  });

  const play = () => {
    delivery = null;
    document.activeElement?.blur();
    sound.unlock().then(() => sound.play("start"));
    session.start();
  };

  const resume = () => {
    document.activeElement?.blur();
    sound.unlock();
    session.resume();
  };

  // Deja el foco en el botón principal, para seguir con el teclado.
  const primary = (label, onclick) =>
    h("button", { type: "button", class: "primary", onclick }, label);

  const startView = () => {
    const { keys } = settings;
    const key = (control) => keyName(keys[control][0] ?? "");
    return [
      h(
        "button",
        { type: "button", class: "start", onclick: play },
        h("span", { class: "touch-only" }, "Toca para jugar"),
        h("span", { class: "keyboard-only" }, "Pulsa cualquier tecla"),
      ),
      h(
        "p",
        { class: "hint touch-only" },
        "Toca para girar, desliza para mover, baja rápido para soltar y sube para guardar.",
      ),
      h(
        "section",
        { class: "mini" },
        // No es un encabezado: el nombre ya es el título del panel de puntajes.
        ranking.miniTitle,
        ranking.mini,
      ),
      h(
        "p",
        { class: "hint keyboard-only" },
        `${key("left")} ${key("right")} mover, ${key("cw")} girar, ${key("hardDrop")} soltar, ${key("hold")} guardar.`,
      ),
    ];
  };

  // Solo en `pnpm dev`: guarda la partida en fixtures/games/ (ver save-fixture.js).
  const saveFixtureButton = () => {
    const { seed } = session;
    const { ticks, log } = session.result();
    const button = h(
      "button",
      {
        type: "button",
        onclick: async () => {
          button.disabled = true;
          try {
            const response = await fetch("/__fixture", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ seed, ticks, log }),
            });
            const { name, error } = await response.json();
            if (!response.ok) throw new Error(error);
            button.textContent = `Guardada: ${name}`;
          } catch (error) {
            button.disabled = false;
            button.textContent = `No se guardó (${error.message}). Reintentar`;
          }
        },
      },
      "Guardar en fixtures",
    );
    return button;
  };

  const signForm = () => {
    const { score: points } = session.state;
    const message = h("p", { class: "field-error", role: "alert" });
    const submit = h(
      "button",
      { type: "submit", class: "primary", disabled: true },
      "Enviar",
    );
    const input = h("input", {
      id: "nickname",
      name: "nickname",
      maxlength: LIMITS.NICKNAME_MAX,
      autocomplete: "nickname",
      autocapitalize: "off",
      spellcheck: "false",
      enterkeyhint: "send",
    });
    input.value = history.nickname();
    setTimeout(() => {
      submit.disabled = false;
      // En táctil, enfocar abriría el teclado virtual sin que nadie lo pida.
      if (matchMedia("(pointer: fine)").matches && input.isConnected) {
        input.select();
      }
    }, FORM_GUARD_MS);
    return [
      h("h2", null, "Fin de la partida"),
      h("p", { class: "final-score" }, formatNumber(points)),
      h(
        "form",
        {
          novalidate: true,
          onsubmit: (event) => {
            event.preventDefault();
            if (submit.disabled) return;
            const nickname = input.value.normalize("NFC").trim();
            if (!NICKNAME_PATTERN.test(nickname)) {
              message.textContent =
                "Usa de 1 a 16 letras, números, espacios, guiones o guiones bajos.";
              input.focus();
              return;
            }
            if (isOffensive(nickname)) {
              message.textContent =
                "Ese nickname no está permitido. Elige otro.";
              input.focus();
              return;
            }
            send(nickname);
          },
        },
        h("label", { for: "nickname" }, "Firma con tu nickname"),
        input,
        message,
        submit,
      ),
      h(
        "button",
        { type: "button", onclick: () => session.prepare() },
        "Descartar partida",
      ),
      ...(import.meta.env.DEV ? [saveFixtureButton()] : []),
    ];
  };

  const send = (nickname) => {
    const { gameId, ticks, log } = session.result();
    history.rememberNickname(nickname);
    delivery = { gameId };
    submissions.submit({ gameId, scoreboardId, nickname, ticks, log });
    // Prepara la siguiente partida para volver a jugar con un solo toque.
    session.prepare();
  };

  const deliveryView = () => {
    const { result, error, pending } = delivery;
    const again = primary("Jugar de nuevo", play);
    if (result) {
      return [
        h("h2", null, `Lugar ${formatNumber(result.rank)}`),
        h(
          "p",
          { class: "final-score", "data-testid": "official-score" },
          formatNumber(result.score),
        ),
        h(
          "p",
          null,
          `${formatNumber(result.lines)} líneas, nivel ${result.level}`,
        ),
        again,
        h(
          "button",
          {
            type: "button",
            onclick: () => openRanking({ api, history, scoreboardId }),
          },
          "Ver ranking",
        ),
      ];
    }
    if (pending) {
      return [
        h("h2", null, "Partida guardada"),
        h(
          "p",
          null,
          "No se pudo enviar ahora. Se enviará sola cuando vuelva la conexión.",
        ),
        again,
      ];
    }
    if (error) {
      return [
        h("h2", null, "La partida no se registró"),
        h("p", null, errorMessage(error)),
        again,
      ];
    }
    return [h("h2", null, "Enviando…"), again];
  };

  const missingView = () => [
    h("h2", null, "Scoreboard no encontrado"),
    h("p", null, "Este scoreboard no existe o fue borrado."),
    h("a", { href: "/" }, "Ir al inicio"),
  ];

  const views = {
    loading: startView,
    ready: startView,
    waiting: () => [h("p", { role: "status" }, "Preparando la partida…")],
    playing: () => [],
    paused: () => [
      h("h2", null, "Pausa"),
      primary("Continuar", () => {
        resume();
      }),
      h(
        "button",
        { type: "button", onclick: () => session.prepare() },
        "Abandonar partida",
      ),
      h("p", { class: "stacked-only" }, "Los puntajes están más abajo ↓"),
    ],
    over: signForm,
    error: () => [
      h("h2", null, "No se pudo preparar la partida"),
      h("p", null, errorMessage(session.error)),
      primary("Intentar de nuevo", play),
    ],
  };

  function renderOverlay() {
    const { phase } = session;
    let view = views[phase];
    if (isMissing(session.error)) view = missingView;
    else if (delivery) view = deliveryView;
    overlay.replaceChildren(...view());
    overlay.hidden = phase === "playing";
    overlay.dataset.phase = delivery ? "delivered" : phase;
    screen.dataset.phase = overlay.dataset.phase;
    // Al jugar no se desplaza la página: el tablero vuelve a la vista.
    if (phase === "playing") screen.scrollTop = 0;
    const inGame = ["playing", "paused", "over"].includes(phase);
    ranking.showLive(inGame ? session.state.score : null);
    pauseButton.disabled = phase !== "playing";
    if (phase === "paused" || (delivery && view === deliveryView)) {
      overlay.querySelector(".primary")?.focus({ preventScroll: true });
    }
  }

  let drawnState = null;
  let drawnHidden = null;
  const frame = (time) => {
    session.frame(time);
    effects.frame(time);
    const { state, phase } = session;
    const hidden = phase === "paused";
    if (state !== drawnState || hidden !== drawnHidden) {
      board.draw(phase === "ready" ? null : state, hidden);
      if (state) {
        score.textContent = formatNumber(state.score);
        if (phase === "playing") ranking.showLive(state.score);
        level.textContent = state.level;
        lines.textContent = state.lines;
      }
      const shown = phase === "ready" || hidden ? null : state;
      if (
        shown?.queue !== drawnState?.queue ||
        shown?.hold !== drawnState?.hold ||
        shown?.holdUsed !== drawnState?.holdUsed ||
        hidden !== drawnHidden ||
        phase === "ready"
      ) {
        drawPreview(holdCanvas, shown?.hold ?? null, shown?.holdUsed);
        queueCanvases.forEach((preview, i) =>
          drawPreview(preview, shown?.queue[i] ?? null),
        );
      }
      drawnState = phase === "ready" ? null : state;
      drawnHidden = hidden;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const canStart = () =>
    ["loading", "ready"].includes(session.phase) && !delivery;

  window.addEventListener("keydown", (event) => {
    if (document.querySelector("dialog[open]")) return;
    const { phase } = session;
    const control = keyboard.controlFor(event.code);
    if (phase === "playing") {
      if (!control || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (control === "pause") session.pause();
      else if (!event.repeat) keyboard.press(event.code);
    } else if (phase === "paused" && control === "pause" && !event.repeat) {
      resume();
    } else if (
      canStart() &&
      !event.repeat &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !/^(Tab|Escape|F\d+)$/.test(event.code) &&
      !event.target.closest?.("button, a, input")
    ) {
      event.preventDefault();
      play();
    }
  });
  window.addEventListener("keyup", (event) => keyboard.release(event.code));

  const onTouch = (handler) => (event) => {
    if (event.pointerType === "mouse" || session.phase !== "playing") return;
    event.preventDefault();
    handler(event.pointerId, event.clientX, event.clientY, event.timeStamp);
  };
  // Los gestos valen en toda la pantalla de juego, no solo sobre el tablero.
  const startTouch = onTouch(gestures.down);
  game.addEventListener("pointerdown", (event) => {
    if (!event.target.closest("button")) startTouch(event);
  });
  // En `window`: el dedo puede salir del tablero sin terminar el gesto.
  window.addEventListener("pointermove", onTouch(gestures.move));
  window.addEventListener("pointerup", onTouch(gestures.up));
  window.addEventListener("pointercancel", onTouch(gestures.cancel));
  // Safari en iOS ignora `touch-action` para el zoom con dos dedos.
  document.addEventListener("gesturestart", (event) => event.preventDefault());
  game.addEventListener("contextmenu", (event) => event.preventDefault());

  window.addEventListener("blur", () => session.pause());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) session.pause();
  });
  window.addEventListener("online", () => submissions.retryAll());

  // Sin el nombre ni el ranking se puede jugar; `startGame` informa si no existe.
  function loadRanking() {
    api.getScoreboard(scoreboardId).then(
      ({ name, entries }) => {
        title.textContent = name;
        ranking.miniTitle.textContent = `Los mejores de ${name}`;
        document.title = `${name} · YourTetris`;
        ranking.update(entries);
      },
      () => ranking.fail(),
    );
  }

  session.prepare();
  submissions.retryAll();
  loadRanking();
}
