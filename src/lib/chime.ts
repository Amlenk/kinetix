let context: AudioContext | null = null;

/** Browsers only allow sound after a gesture, so call this from the click that starts a timer. */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

function strike(audio: AudioContext, frequency: number, at: number): void {
  // A bell is a fundamental plus a few inharmonic partials that die away faster.
  const partials: [ratio: number, level: number, decay: number][] = [
    [1, 0.22, 1.6],
    [2.76, 0.08, 0.7],
    [5.4, 0.03, 0.35],
  ];
  for (const [ratio, level, decay] of partials) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = frequency * ratio;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
}

/** Three rising strikes. Returns false when the browser has blocked sound. */
export function playChime(): boolean {
  unlockAudio();
  if (!context) return false;
  const now = context.currentTime + 0.03;
  strike(context, 659.25, now);
  strike(context, 783.99, now + 0.22);
  strike(context, 987.77, now + 0.44);
  return context.state === 'running';
}

/** A short metronome click, higher on the first beat of a phase. */
export function tickSound(accent: boolean): void {
  if (!context || context.state !== 'running') return;
  const at = context.currentTime + 0.01;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.frequency.value = accent ? 1320 : 880;
  gain.gain.setValueAtTime(accent ? 0.16 : 0.08, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(gain).connect(context.destination);
  osc.start(at);
  osc.stop(at + 0.08);
}
