import { Capacitor, registerPlugin } from '@capacitor/core';

export const ORDER_BELL_DURATION_MS = 30_000;

interface PartnerAlertNativePlugin {
  startRinging(options: {
    assignmentId: string;
    orderNumber: string;
    pickupName: string;
    pickupCity?: string;
    payoutText?: string;
    durationMs?: number;
  }): Promise<{ playingAudio?: boolean; error?: string }>;
  stopRinging(): Promise<void>;
}

const PartnerAlertNative = registerPlugin<PartnerAlertNativePlugin>('PartnerAlert');

let activeWebAudioCtx: AudioContext | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeChimeInterval: number | null = null;
let activeAutoStopTimer: number | null = null;

export function playBellDoubleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!activeWebAudioCtx || activeWebAudioCtx.state === 'closed') {
      activeWebAudioCtx = new AudioCtx();
    }
    if (activeWebAudioCtx.state === 'suspended') {
      activeWebAudioCtx.resume().catch(() => undefined);
    }

    const ctx = activeWebAudioCtx;
    const now = ctx.currentTime;

    const triggerHit = (offset: number, fundamental: number) => {
      const harmonics = [
        { ratio: 1, gain: 0.4 },
        { ratio: 2, gain: 0.17 },
        { ratio: 3, gain: 0.08 },
      ];
      for (const h of harmonics) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fundamental * h.ratio, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(h.gain, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.7);
      }
    };

    triggerHit(0.02, 987.77);
    triggerHit(0.32, 1318.51);
  } catch {
    // Web Audio unavailable prior to user gesture
  }
}

export function playConfirmationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!activeWebAudioCtx || activeWebAudioCtx.state === 'closed') {
      activeWebAudioCtx = new AudioCtx();
    }
    if (activeWebAudioCtx.state === 'suspended') {
      activeWebAudioCtx.resume().catch(() => undefined);
    }
    const ctx = activeWebAudioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  } catch {
    // ignore
  }
}

function startWebBellFallback(): void {
  try {
    const audio = new Audio('/sounds/ALRMBell.wav');
    audio.loop = true;
    activeHtmlAudio = audio;
    audio.play().catch(() => {
      playBellDoubleChime();
      activeChimeInterval = window.setInterval(playBellDoubleChime, 1900);
    });
  } catch {
    playBellDoubleChime();
    activeChimeInterval = window.setInterval(playBellDoubleChime, 1900);
  }
}

export function stopOrderBellAlert(): void {
  if (activeAutoStopTimer !== null) {
    window.clearTimeout(activeAutoStopTimer);
    activeAutoStopTimer = null;
  }
  if (activeChimeInterval !== null) {
    window.clearInterval(activeChimeInterval);
    activeChimeInterval = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // ignore
  }
  if (Capacitor.isNativePlatform()) {
    PartnerAlertNative.stopRinging().catch(() => undefined);
  }
}

export function startOrderBellAlert(options: {
  assignmentId: string;
  orderNumber: string;
  pickupName: string;
  pickupCity?: string;
  payoutText?: string;
  durationMs?: number;
  onTimeout?: () => void;
}): void {
  if (activeAutoStopTimer !== null) {
    window.clearTimeout(activeAutoStopTimer);
    activeAutoStopTimer = null;
  }
  if (activeChimeInterval !== null) {
    window.clearInterval(activeChimeInterval);
    activeChimeInterval = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }

  const durationMs = options.durationMs ?? ORDER_BELL_DURATION_MS;

  if (Capacitor.isNativePlatform()) {
    PartnerAlertNative.startRinging({
      assignmentId: options.assignmentId,
      orderNumber: options.orderNumber,
      pickupName: options.pickupName,
      pickupCity: options.pickupCity || '',
      payoutText: options.payoutText || '',
      durationMs,
    })
      .then((res) => {
        if (res && res.playingAudio === false) {
          startWebBellFallback();
        }
      })
      .catch(() => {
        startWebBellFallback();
      });

    activeAutoStopTimer = window.setTimeout(() => {
      stopOrderBellAlert();
      options.onTimeout?.();
    }, durationMs);
    return;
  }

  startWebBellFallback();

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([450, 220, 450]);
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(`New Ride Request #${options.orderNumber}`, {
        body: `Pickup: ${options.pickupName}${options.pickupCity ? ` (${options.pickupCity})` : ''}${options.payoutText ? ` • Earn ${options.payoutText}` : ''}`,
        icon: '/favicon.png',
      });
    } catch {
      // ignore
    }
  }

  activeAutoStopTimer = window.setTimeout(() => {
    stopOrderBellAlert();
    options.onTimeout?.();
  }, durationMs);
}
