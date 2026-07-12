/**
 * Alarm that rings while the EnforcementDialog awaits a decision.
 * Synthesised with WebAudio so the app ships no sound assets and works
 * fully offline.
 */
let ctx: AudioContext | null = null;
let interval: ReturnType<typeof setInterval> | null = null;

function beep(context: AudioContext) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'square';
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
  osc.connect(gain).connect(context.destination);
  osc.start();
  osc.stop(context.currentTime + 0.4);
}

export function startAlarm(): void {
  if (interval !== null) return;
  ctx ??= new AudioContext();
  void ctx.resume();
  beep(ctx);
  interval = setInterval(() => beep(ctx!), 1200);
}

export function stopAlarm(): void {
  if (interval !== null) {
    clearInterval(interval);
    interval = null;
  }
}
