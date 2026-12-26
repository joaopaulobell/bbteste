let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playTone(
  freqHz: number,
  durationSec = 0.16,
  gainPeak = 0.12,
  type: OscillatorType = 'sine',
  enabled = true
): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function playPopSound(enabled = true, combo = 1): void {
  const pitch = 520 + Math.min(8, combo) * 48;
  playTone(pitch, 0.12, 0.11, 'triangle', enabled);
}

export function playMatchSound(enabled = true): void {
  playTone(523.25, 0.12, 0.1, 'sine', enabled);
  window.setTimeout(() => playTone(659.25, 0.16, 0.1, 'sine', enabled), 80);
}

export function playWrongSound(enabled = true): void {
  playTone(240, 0.18, 0.08, 'triangle', enabled);
}

export function playWinFanfare(enabled = true): void {
  if (!enabled) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((hz, idx) => {
    window.setTimeout(() => playTone(hz, 0.2, 0.11, 'triangle', enabled), idx * 95);
  });
}

export function playTapSparkleSound(enabled = true): void {
  playTone(680, 0.08, 0.06, 'sine', enabled);
}

export function playDizzySound(enabled = true): void {
  if (!enabled) return;
  const freqs = [560, 420, 620, 360, 500];
  freqs.forEach((hz, idx) => {
    window.setTimeout(() => playTone(hz, 0.14, 0.08, 'sine', enabled), idx * 90);
  });
}
