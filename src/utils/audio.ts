let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Call inside a direct user click/tap handler (e.g. timer Start) so mobile
 * Chrome/Safari unlocks Web Audio playback for when the timer completes later.
 */
export function primeAudioContext(): void {
  getAudioContext();
}

/**
 * Plays a crisp, pleasant two-tone completion chime using Web Audio synthesis
 * (works 100% offline with zero external audio assets).
 */
export function playTimerCompleteChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { freq: 659.25, start: 0, dur: 0.16, peak: 0.18 },     // E5
    { freq: 880.0, start: 0.14, dur: 0.28, peak: 0.22 },   // A5
    { freq: 1318.5, start: 0.30, dur: 0.42, peak: 0.16 },  // E6
  ];

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    gain.gain.setValueAtTime(0.0001, now + n.start);
    gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
  }
}

/**
 * Plays a clear, attention-getting multi-pulse alarm tone for scheduled habit reminders
 * using Web Audio synthesis (100% offline, no external sound files needed).
 */
export function playAlarmRingtone(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pulses = [
    // Pulse 1
    { freq: 783.99, start: 0.0, dur: 0.14, peak: 0.24 },   // G5
    { freq: 1046.5, start: 0.14, dur: 0.18, peak: 0.26 },  // C6
    // Pulse 2
    { freq: 783.99, start: 0.46, dur: 0.14, peak: 0.24 },  // G5
    { freq: 1046.5, start: 0.60, dur: 0.18, peak: 0.26 },  // C6
    // Pulse 3
    { freq: 880.0, start: 0.92, dur: 0.16, peak: 0.25 },   // A5
    { freq: 1318.5, start: 1.08, dur: 0.34, peak: 0.28 },  // E6
  ];

  for (const n of pulses) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    gain.gain.setValueAtTime(0.0001, now + n.start);
    gain.gain.exponentialRampToValueAtTime(n.peak, now + n.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.03);
  }
}

export function triggerHaptic(pattern: number | number[] = 12, enabled = true): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration environments
    }
  }
}
