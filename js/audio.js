// Sounds, generated with the Web Audio API: no audio files to download.
// An "oscillator" makes a pure tone; a "gain" node is a volume knob we can
// turn over time, which is how we shape a note to ring out and fade away.

let ctx = null;

/**
 * Browsers only allow sound after the user has interacted with the page,
 * so we create (or wake up) the audio engine from a click or key press.
 */
export function unlockAudio() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return; // very old browser: the app simply stays silent
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

// Our ears hear loudness on a curve. Squaring the slider value
// makes 50% actually sound like "half as loud".
const toGain = (volume) => (volume / 100) ** 2;

/** One note that starts quickly and fades out smoothly. */
function note(freq, at, peak, length) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  // Exponential ramps sound natural; they can't reach exactly 0, so we use 0.0001.
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** A soft three-note chime (C6, E6, G6) for the end of a session. */
export function playChime(volume) {
  if (!ctx || volume <= 0) return;
  const level = toGain(volume) * 0.35;
  const start = ctx.currentTime + 0.02;
  [1046.5, 1318.5, 1568].forEach((freq, i) => {
    const at = start + i * 0.14;
    note(freq, at, level, 1.6);
    note(freq * 2.76, at, level * 0.15, 0.6); // a quiet overtone makes it sound like a bell
  });
}

/** A barely-there tick, once per second (optional). */
export function playTick(volume) {
  if (!ctx || volume <= 0) return;
  note(1500, ctx.currentTime + 0.005, toGain(volume) * 0.05, 0.04);
}
