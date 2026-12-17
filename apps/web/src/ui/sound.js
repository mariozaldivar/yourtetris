const KEY = "yt.sound";
const VOLUME = 0.5;

// Pentatónica mayor de do: cualquier combinación de estas notas suena bien.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
const HALF_STEP = 2 ** (1 / 12);
const MAX_COMBO_STEPS = 12;

/**
 * Efectos de sonido sintetizados con Web Audio: no hay archivos que descargar. El
 * navegador solo permite sonar tras un toque o una tecla, que llaman a `unlock`.
 * @param {ReturnType<import("../storage.js").createStore>} store
 */
export function createSound(store) {
  let enabled = store.get(KEY, true) !== false;
  let context = null;
  let output = null;
  let noise = null;

  const create = () => {
    if (!globalThis.AudioContext) return;
    context = new AudioContext({ latencyHint: "interactive" });
    // El compresor evita que varios sonidos juntos saturen.
    output = new GainNode(context, { gain: VOLUME });
    output
      .connect(new DynamicsCompressorNode(context))
      .connect(context.destination);
    const length = Math.round(context.sampleRate * 0.2);
    noise = new AudioBuffer({ length, sampleRate: context.sampleRate });
    const samples = noise.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  };

  const ready = () => enabled && context?.state === "running";

  // Volumen que sube al instante y se apaga solo al cabo de `duration`.
  const envelope = (at, duration, volume) => {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(output);
    return gain;
  };

  const tone = (
    frequency,
    { to = frequency, duration = 0.1, volume = 0.2, delay = 0, type } = {},
  ) => {
    const at = context.currentTime + delay;
    const oscillator = new OscillatorNode(context, {
      type: type ?? "triangle",
      frequency,
    });
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
    oscillator.connect(envelope(at, duration, volume));
    oscillator.start(at);
    oscillator.stop(at + duration);
  };

  const thump = (volume, cutoff) => {
    const at = context.currentTime;
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const filter = new BiquadFilterNode(context, {
      type: "lowpass",
      frequency: cutoff,
    });
    source.connect(filter).connect(envelope(at, 0.12, volume));
    source.start(at);
  };

  const arpeggio = (notes, step, options) =>
    notes.forEach((note, i) => tone(note, { ...options, delay: i * step }));

  const effects = {
    start: () => arpeggio([SCALE[0], SCALE[3], SCALE[5]], 0.07),
    move: () => tone(330, { duration: 0.035, volume: 0.07 }),
    rotate: () => tone(440, { to: 560, duration: 0.06, volume: 0.1 }),
    hold: () => tone(620, { to: 410, duration: 0.11, volume: 0.13 }),
    pause: () => arpeggio([SCALE[3], SCALE[0]], 0.08, { volume: 0.13 }),
    levelUp: () =>
      arpeggio([SCALE[0], SCALE[2], SCALE[3], SCALE[5], SCALE[7]], 0.06, {
        duration: 0.16,
        volume: 0.14,
        type: "square",
      }),
    gameOver: () =>
      arpeggio([523.25, 440, 349.23, 261.63], 0.15, {
        duration: 0.34,
        volume: 0.2,
      }),
    sent: () =>
      arpeggio([SCALE[2], SCALE[3], SCALE[5], SCALE[7]], 0.09, {
        duration: 0.26,
      }),
  };

  // Más líneas, más notas; cada combo sube medio tono.
  const clear = (lines, tspin, combo) => {
    const pitch = HALF_STEP ** Math.min(combo - 1, MAX_COMBO_STEPS);
    const big = lines === 4 || tspin !== "none";
    const notes = (big ? SCALE.slice(0, 4 + lines) : SCALE.slice(0, 1 + lines))
      .filter((_, i) => !big || i % 2 === 0 || lines === 4)
      .map((note) => note * pitch);
    arpeggio(notes, 0.05, { duration: 0.2, volume: 0.2 });
    if (!big) return;
    for (const note of [SCALE[0], SCALE[2], SCALE[3], SCALE[5]]) {
      tone(note * pitch, {
        delay: notes.length * 0.05,
        duration: 0.6,
        volume: 0.11,
      });
    }
  };

  return {
    /** Si los efectos están activados. */
    get enabled() {
      return enabled;
    },

    /** @param {boolean} next Se recuerda en este navegador. */
    setEnabled(next) {
      enabled = next;
      store.set(KEY, next);
      if (enabled) this.unlock();
    },

    /**
     * Habilita el audio. Hay que llamarlo dentro de un toque o una tecla.
     * @returns {Promise<void>} Termina cuando ya puede sonar.
     */
    async unlock() {
      if (!enabled) return;
      if (!context) create();
      // iOS también lo suspende al cambiar de aplicación.
      if (context && context.state !== "running") {
        await context.resume().catch(() => {});
      }
    },

    /** @param {keyof typeof effects} name */
    play(name) {
      if (ready()) effects[name]();
    },

    /**
     * Suena al fijar una pieza.
     * @param {import("@yourtetris/game-logic").LockResult} lock
     * @param {boolean} dropped Si fue con caída directa.
     */
    lock({ rows, tspin, combo }, dropped) {
      if (!ready()) return;
      thump(dropped ? 0.5 : 0.22, dropped ? 900 : 500);
      if (dropped) tone(150, { to: 55, duration: 0.12, volume: 0.4 });
      if (rows.length > 0) clear(rows.length, tspin, combo);
    },
  };
}
