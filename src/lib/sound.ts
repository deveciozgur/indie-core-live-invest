"use client";

/** Ses dosyası gerektirmeyen, Web Audio API ile sentezlenen efektler. */
let ctx: AudioContext | null = null;
let lastCoin = 0;

export function unlockAudio(): boolean {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return true;
  } catch {
    return false;
  }
}

export function audioReady() {
  return !!ctx && ctx.state === "running";
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** "Ka-ching" — büyük yatırımlar daha parlak/uzun. Saniyede en fazla ~8 kez çalar. */
export function playCoin(big = false) {
  if (!ctx || ctx.state !== "running") return;
  const now = performance.now();
  if (now - lastCoin < 120) return;
  lastCoin = now;
  const t = ctx.currentTime;
  tone(988, t, 0.09, "square", 0.05);
  tone(1319, t + 0.08, big ? 0.45 : 0.3, "square", 0.05);
  if (big) {
    tone(1760, t + 0.16, 0.5, "triangle", 0.06);
    tone(2637, t + 0.24, 0.4, "sine", 0.04);
  }
}

/** Şampiyon açıklaması için kısa fanfar. */
export function playFanfare(level: 1 | 2 | 3) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const notes = level === 1 ? [523, 659, 784, 1047, 1319] : level === 2 ? [523, 659, 784] : [523, 659];
  notes.forEach((f, i) => tone(f, t + i * 0.13, level === 1 && i === notes.length - 1 ? 1.2 : 0.35, "triangle", 0.09));
}

/** Gerilim modu için davul vuruşu benzeri tok ses. */
export function playThump() {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.25);
  g.gain.setValueAtTime(0.4, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.35);
}
