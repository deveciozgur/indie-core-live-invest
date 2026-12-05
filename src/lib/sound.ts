"use client";

/**
 * Sahne ses efektleri — ses dosyası YOK, tümü Web Audio API ile sentezlenir
 * (yükleme hatası / gecikme riski sıfır).
 *
 *   playInvest()      normal yatırım: yumuşak dijital "coin"
 *   playMajor()       büyük yatırım (≥250K / ALL-IN): parlak "Major Investment" akoru
 *   playRevealIntro() büyük açıklama girişi: yükselen gerilim + kutlama akoru
 *   playFanfare()     kürsü açılışları · playThump() gerilim vuruşu
 *
 * Tüm sesler tek bir ana kazanç (master gain) düğümünden geçer → sessize alma anında ve
 * çalan sesleri de keser. Tarayıcı autoplay kuralı gereği motor ilk kullanıcı
 * etkileşiminde (`unlockAudio`) başlatılır.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const stateListeners = new Set<() => void>();
let muted = false;
let lastCoin = 0;

const MASTER_LEVEL = 0.9;
const MUTE_KEY = "ic_stage_muted";

function ensureContext(): boolean {
  if (ctx) return true;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_LEVEL;
    // Hafif kompresör: art arda gelen yatırımlarda sesler üst üste binip patlamasın
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    // Durum değişince (running ↔ suspended/interrupted) arayüze haber ver
    ctx.onstatechange = () => stateListeners.forEach((fn) => fn());
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio(): boolean {
  if (!ensureContext()) return false;
  if (ctx!.state === "suspended") void ctx!.resume();
  return true;
}

export function audioReady() {
  return !!ctx && ctx.state === "running";
}

/** AudioContext durumu değişince çağrılır (sahne "Ses açık" göstergesini doğru tutmak için). */
export function onAudioStateChange(fn: () => void): () => void {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

/** Yerel (bu ekrana özel) sessiz tercihi; localStorage'da saklanır. */
export function loadMuted(): boolean {
  try {
    muted = localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    /* gizli sekme vb. */
  }
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* yok say */
  }
  if (ctx && master) master.gain.setTargetAtTime(value ? 0 : MASTER_LEVEL, ctx.currentTime, 0.03);
}

function canPlay() {
  if (!ctx || !master || muted) return false;
  if (ctx.state !== "running") {
    // Askıya alınmış (arka plan / iOS "interrupted") → kullanıcı daha önce etkileşimde
    // bulunduğu için resume genellikle izinlidir; bu ses atlanır, sonrakiler çalar.
    if (ctx.state !== "closed") void ctx.resume().catch(() => {});
    return false;
  }
  return true;
}

/** Zarf (attack/decay) uygulanmış tek osilatör notası. */
function note(freq: number, start: number, dur: number, type: OscillatorType, gain: number, detune = 0) {
  const osc = ctx!.createOscillator();
  const g = ctx!.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.detune.value = detune;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(master!);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Normal yatırım: iki notalı yumuşak "pling" (sine + hafif triangle). Saniyede en fazla ~8. */
export function playInvest() {
  if (!canPlay()) return;
  const now = performance.now();
  if (now - lastCoin < 120) return;
  lastCoin = now;
  const t = ctx!.currentTime;
  note(1568, t, 0.12, "sine", 0.09); // G6
  note(2093, t + 0.06, 0.28, "sine", 0.08); // C7
  note(2093, t + 0.06, 0.18, "triangle", 0.025, 6);
}

/** Büyük yatırım: hızlı arpej + parlak major akor (Cmaj9) + ışıltı. */
export function playMajor() {
  if (!canPlay()) return;
  lastCoin = performance.now();
  const t = ctx!.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, t + i * 0.055, 0.25, "triangle", 0.07));
  const chordAt = t + 0.24;
  for (const f of [523.25, 659.25, 783.99, 987.77, 1174.66]) {
    note(f, chordAt, 1.1, "sawtooth", 0.022, -5);
    note(f, chordAt, 1.1, "sawtooth", 0.022, 5);
    note(f, chordAt, 1.2, "sine", 0.04);
  }
  [2093, 2637, 3136].forEach((f, i) => note(f, chordAt + 0.05 + i * 0.07, 0.35, "sine", 0.035));
}

/** Büyük açıklama girişi: ~1,6 sn yükselen filtreli gerilim, ardından kutlama akoru. */
export function playRevealIntro() {
  if (!canPlay()) return;
  const t = ctx!.currentTime;
  const rise = 1.6;

  const osc = ctx!.createOscillator();
  const filter = ctx!.createBiquadFilter();
  const g = ctx!.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(440, t + rise);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(300, t);
  filter.frequency.exponentialRampToValueAtTime(4000, t + rise);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + rise * 0.9);
  g.gain.exponentialRampToValueAtTime(0.0001, t + rise + 0.08);
  osc.connect(filter).connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + rise + 0.1);

  const hit = t + rise;
  for (const f of [261.63, 329.63, 392, 523.25, 659.25, 783.99]) {
    note(f, hit, 1.6, "triangle", 0.06);
    note(f * 2, hit, 0.9, "sine", 0.025);
  }
}

/** Kürsü açılışları için kısa fanfar. */
export function playFanfare(level: 1 | 2 | 3) {
  if (!canPlay()) return;
  const t = ctx!.currentTime;
  const notes = level === 1 ? [523, 659, 784, 1047, 1319] : level === 2 ? [523, 659, 784] : [523, 659];
  notes.forEach((f, i) => note(f, t + i * 0.13, level === 1 && i === notes.length - 1 ? 1.2 : 0.35, "triangle", 0.09));
}

/** Gerilim modu için davul vuruşu benzeri tok ses. */
export function playThump() {
  if (!canPlay()) return;
  const t = ctx!.currentTime;
  const osc = ctx!.createOscillator();
  const g = ctx!.createGain();
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  g.gain.setValueAtTime(0.4, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(g).connect(master!);
  osc.start(t);
  osc.stop(t + 0.35);
}

/** @deprecated Geriye dönük uyum — playInvest / playMajor kullanın. */
export function playCoin(big = false) {
  if (big) playMajor();
  else playInvest();
}
