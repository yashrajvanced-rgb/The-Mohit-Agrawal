export function triggerHaptic(pattern: number | number[], enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported devices
  }
}

let chimeCtx: AudioContext | null = null;

/** Play a calm, soft harmonic chime on session completion or reminder alert. */
export function playCompletionChime(enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!chimeCtx) chimeCtx = new AudioCtx();
    if (chimeCtx.state === 'suspended') {
      void chimeCtx.resume();
    }

    const now = chimeCtx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5 calm triad
    notes.forEach((freq, idx) => {
      if (!chimeCtx) return;
      const osc = chimeCtx.createOscillator();
      const gain = chimeCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.25);
      osc.connect(gain);
      gain.connect(chimeCtx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 1.3);
    });
  } catch {
    // ignore audio restrictions
  }
}
