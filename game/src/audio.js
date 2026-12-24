// ARUNIKA ISLES — original procedural sound: a gentle pentatonic island
// melody, birdsong chirps, and chimes for shards, discoveries and quests.
// No audio files, no network; everything is synthesised with WebAudio
// and starts only after the player's first key press or click.

let ctx = null;
let musicTimer = null;
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];
let step = 0;

function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function pluck(freq, dur = 0.5, gain = 0.05, type = 'triangle', delay = 0) {
  const a = ensureAudio();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

// A slow wandering melody over a soft bass note, one bar every 2.4 s,
// with an occasional birdsong chirp. Quiet enough to explore to.
export function startIslandMusic() {
  if (musicTimer || !ensureAudio()) return;
  const bar = () => {
    const root = SCALE[[0, 3, 4, 2][step % 4]];
    pluck(root / 2, 2.2, 0.035, 'sine');
    const notes = 2 + (step % 3);
    for (let i = 0; i < notes; i++) {
      const n = SCALE[(step * 2 + i * 3 + ((step + i) % 2)) % SCALE.length];
      pluck(n, 0.9, 0.032, 'triangle', 0.3 + i * 0.55);
    }
    if (step % 3 === 1) { // birdsong: two quick rising chirps
      pluck(1560, 0.09, 0.012, 'sine', 1.5);
      pluck(1870, 0.11, 0.012, 'sine', 1.64);
    }
    step++;
  };
  bar();
  musicTimer = setInterval(bar, 2400);
}

export function playShardChime() {
  pluck(987.8, 0.35, 0.06, 'triangle');
  pluck(1318.5, 0.45, 0.05, 'triangle', 0.09);
}

export function playDiscoverySting() {
  pluck(523.3, 0.4, 0.055, 'triangle');
  pluck(659.3, 0.4, 0.055, 'triangle', 0.11);
  pluck(784.0, 0.6, 0.06, 'triangle', 0.22);
}

export function playQuestFanfare() {
  [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => pluck(f, 0.55, 0.06, 'triangle', i * 0.12));
}

export function playUiBlip(freq = 660) {
  pluck(freq, 0.09, 0.04, 'sine');
}
