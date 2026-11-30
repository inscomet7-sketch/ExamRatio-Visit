// Lightweight Web Audio API sound synthesizer + haptic helper (zero external audio dependencies)

let sharedAudioCtx: AudioContext | null = null;
let globalSoundEnabled = true;
let globalSoundVolume = 0.5;

export function configureSoundPreferences(enabled: boolean, volume: number) {
  globalSoundEnabled = enabled;
  globalSoundVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.5));
}

export function triggerHaptic(durationMs = 10) {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      navigator.vibrate(durationMs);
    }
  } catch {
    // ignore
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playSoundEffect(type: 'click' | 'correct' | 'wrong' | 'complete' | 'unlock') {
  if (!globalSoundEnabled || globalSoundVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (type === 'click') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
      gain.gain.setValueAtTime(0.08 * globalSoundVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.055);
      return;
    }

    if (type === 'correct') {
      const notes = [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.065);
        g.gain.setValueAtTime(0.11 * globalSoundVolume, now + idx * 0.065);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.14);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.065);
        osc.stop(now + idx * 0.065 + 0.15);
      });
      return;
    }

    if (type === 'wrong') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.07 * globalSoundVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.17);
      return;
    }

    if (type === 'complete' || type === 'unlock') {
      const chord = type === 'unlock' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25, 880];
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const start = now + idx * 0.075;
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.12 * globalSoundVolume, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    }
  } catch {
    // ignore Web Audio autoplay errors
  }
}
