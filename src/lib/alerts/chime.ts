/**
 * Timbre corto generado con Web Audio (sin archivos de sonido). Los
 * navegadores bloquean el audio hasta que la persona interactúa con la
 * página: `unlockAudio` se llama en el primer toque o tecla y desde ahí
 * `playChime` puede sonar. Si sigue bloqueado, devuelve false.
 */
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

export function audioReady(): boolean {
  return ctx?.state === "running";
}

/** Dos notas ascendentes (≈0,4 s). */
export function playChime(): boolean {
  if (!ctx || ctx.state !== "running") return false;
  const t0 = ctx.currentTime;
  for (const [i, freq] of [880, 1320].entries()) {
    const start = t0 + i * 0.16;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.24);
  }
  return true;
}
