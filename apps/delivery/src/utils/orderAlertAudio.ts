import { Capacitor, registerPlugin } from '@capacitor/core';
import type { DeliveryAssignment } from '@ornate/types';

export const ORDER_BELL_DURATION_MS = 30_000;
export const CANCEL_ALERT_DURATION_MS = 12_000;

export type PermissionStatusValue = 'granted' | 'denied';

export interface NativePermissionsReport {
  gps: PermissionStatusValue;
  gpsEnabled: boolean;
  backgroundLocation: PermissionStatusValue;
  notifications: PermissionStatusValue;
  camera: PermissionStatusValue;
  files: PermissionStatusValue;
  overlay: PermissionStatusValue;
  backgroundRun: PermissionStatusValue;
  fullScreenIntent?: PermissionStatusValue;
}

interface OrderAlertNativePlugin {
  checkAllPermissions(): Promise<NativePermissionsReport>;
  requestCorePermissions(): Promise<NativePermissionsReport>;
  requestLocationPermission(): Promise<NativePermissionsReport>;
  requestMediaPermissions(): Promise<NativePermissionsReport>;
  requestNotificationPermission(): Promise<{ notifications: PermissionStatusValue }>;
  requestBackgroundLocation(): Promise<NativePermissionsReport>;
  requestBatteryOptimization(): Promise<void>;
  requestOverlayPermission(): Promise<void>;
  requestFullScreenIntentPermission(): Promise<void>;
  openLocationSettings(): Promise<void>;
  openAppSettings(): Promise<void>;
  startBackgroundMonitor(options: {
    apiBaseUrl: string;
    fallbackApiBaseUrl?: string;
    authToken: string;
    refreshToken?: string;
    partnerId: string;
  }): Promise<void>;
  stopBackgroundMonitor(): Promise<void>;
  startRinging(options: {
    assignmentId: string;
    orderNumber: string;
    pickupName: string;
    pickupCity?: string;
    payoutText?: string;
    durationMs?: number;
  }): Promise<{ playingAudio?: boolean; error?: string }>;
  stopRinging(): Promise<void>;
  markAssignmentHandled(options: { assignmentId: string }): Promise<void>;
  consumePendingLaunchRoute(): Promise<{ route?: string | null }>;
  getDeviceIdentity(): Promise<{ androidId?: string; deviceLabel?: string }>;
  addListener(
    eventName: 'incomingOrderLaunch',
    listenerFunc: (data: { route?: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const OrderAlertNative = registerPlugin<OrderAlertNativePlugin>('OrderAlert');

let activeWebAudioCtx: AudioContext | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeChimeInterval: number | null = null;
let activeAutoStopTimer: number | null = null;
let activeCancelHtmlAudio: HTMLAudioElement | null = null;
let activeCancelAutoStopTimer: number | null = null;
let activeCancelFallbackInterval: number | null = null;
const selfRejectedAssignmentIds = new Set<string>();

export function markSelfRejectedAssignment(assignmentId: string): void {
  if (assignmentId) selfRejectedAssignmentIds.add(assignmentId);
}

export function consumeSelfRejectedAssignment(assignmentId: string): boolean {
  if (!assignmentId) return false;
  if (selfRejectedAssignmentIds.has(assignmentId)) {
    selfRejectedAssignmentIds.delete(assignmentId);
    return true;
  }
  return false;
}

function playBellDoubleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
        { ratio: 1, gain: 0.38 },
        { ratio: 2, gain: 0.16 },
        { ratio: 3, gain: 0.07 },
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
    // Web Audio may be unavailable before user interaction
  }
}

export function isAllNativePermissionsGranted(report?: NativePermissionsReport | null): boolean {
  if (!report) return false;
  // overlay is required UNLESS fullScreenIntent is available (Android 14+).
  // On Android 14+, fullScreenIntent is the proper substitute for overlay wake-up;
  // sideloaded APKs are OS-blocked from enabling overlay ("Restricted Settings"), so
  // we don't hard-block riders who have fullScreenIntent granted instead.
  const overlayOk =
    report.overlay === 'granted' ||
    report.fullScreenIntent === 'granted';
  return (
    report.gps === 'granted' &&
    report.gpsEnabled &&
    report.backgroundLocation === 'granted' &&
    report.notifications === 'granted' &&
    report.camera === 'granted' &&
    report.files === 'granted' &&
    report.backgroundRun === 'granted' &&
    overlayOk
  );
}

export async function checkAllNativePermissions(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await OrderAlertNative.checkAllPermissions();
  } catch {
    return null;
  }
}

export async function requestCoreNativePermissions(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  return await OrderAlertNative.requestCorePermissions();
}

function isUnimplementedNativeMethod(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  const message = err instanceof Error ? err.message : String((err as { message?: string }).message || '');
  return code === 'UNIMPLEMENTED' || /unimplemented|not implemented/i.test(message);
}

export async function requestNativeLocationPermission(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await OrderAlertNative.requestLocationPermission();
  } catch (err) {
    if (isUnimplementedNativeMethod(err)) {
      return await OrderAlertNative.requestCorePermissions();
    }
    throw err;
  }
}

export async function requestNativeMediaPermissions(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await OrderAlertNative.requestMediaPermissions();
  } catch (err) {
    if (isUnimplementedNativeMethod(err)) {
      return await OrderAlertNative.requestCorePermissions();
    }
    throw err;
  }
}

export async function requestNativeNotificationPermission(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  await OrderAlertNative.requestNotificationPermission().catch(() => undefined);
  return await checkAllNativePermissions();
}

export async function requestNativeBackgroundLocation(): Promise<NativePermissionsReport | null> {
  if (!Capacitor.isNativePlatform()) return null;
  return await OrderAlertNative.requestBackgroundLocation();
}

export async function requestNativeBatteryOptimization(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.requestBatteryOptimization().catch(() => undefined);
}

export async function requestNativeOverlayPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.requestOverlayPermission().catch(() => undefined);
}

export async function requestNativeFullScreenIntentPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.requestFullScreenIntentPermission().catch(() => undefined);
}

export async function openDeviceLocationSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.openLocationSettings().catch(() => undefined);
}

export async function openDeviceAppSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.openAppSettings().catch(() => undefined);
}

export async function startNativeOrderMonitor(params: {
  apiBaseUrl: string;
  fallbackApiBaseUrl?: string;
  authToken: string;
  refreshToken?: string;
  partnerId: string;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.startBackgroundMonitor(params).catch(() => undefined);
}

export async function stopNativeOrderMonitor(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.stopBackgroundMonitor().catch(() => undefined);
}

export async function markNativeAssignmentHandled(assignmentId: string): Promise<void> {
  stopOrderBellAlert();
  if (!Capacitor.isNativePlatform()) return;
  await OrderAlertNative.markAssignmentHandled({ assignmentId }).catch(() => undefined);
}

export async function consumePendingNativeLaunchRoute(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await OrderAlertNative.consumePendingLaunchRoute();
    return res?.route || null;
  } catch {
    return null;
  }
}

export function subscribeNativeLaunchRoute(onRoute: (route: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  let removed = false;
  let handlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
  try {
    handlePromise = OrderAlertNative.addListener('incomingOrderLaunch', (data) => {
      if (!removed && data?.route) {
        onRoute(data.route);
      }
    });
  } catch {
    return () => undefined;
  }
  return () => {
    removed = true;
    handlePromise?.then((h) => h.remove()).catch(() => undefined);
  };
}

export async function requestOrderAlertPermission(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await OrderAlertNative.requestNotificationPermission().catch(() => undefined);
    return;
  }
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    await Notification.requestPermission().catch(() => undefined);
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
      // Ignore cleanup errors
    }
    activeHtmlAudio = null;
  }
  if (Capacitor.isNativePlatform()) {
    OrderAlertNative.stopRinging().catch(() => undefined);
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

export async function testOrderBellSound(
  durationMs = 4500,
): Promise<{ playingAudio: boolean; error?: string }> {
  stopOrderBellAlert();

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await OrderAlertNative.startRinging({
        assignmentId: `test-bell-${Date.now()}`,
        orderNumber: 'TEST',
        pickupName: 'Bell Sound Test',
        pickupCity: '',
        payoutText: '',
        durationMs,
      });
      const ok = res ? res.playingAudio !== false : true;
      if (!ok) {
        startWebBellFallback();
      }
      activeAutoStopTimer = window.setTimeout(() => {
        stopOrderBellAlert();
      }, durationMs);
      return { playingAudio: ok, error: res?.error };
    } catch (err: unknown) {
      startWebBellFallback();
      activeAutoStopTimer = window.setTimeout(() => {
        stopOrderBellAlert();
      }, durationMs);
      return {
        playingAudio: false,
        error: err instanceof Error ? err.message : 'Native audio failed (used Web fallback)',
      };
    }
  }

  startWebBellFallback();
  activeAutoStopTimer = window.setTimeout(() => {
    stopOrderBellAlert();
  }, durationMs);
  return { playingAudio: true };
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
  // Clear any previous JS-side timers / web audio without stopping an already-active
  // native ringtone for this exact assignmentId (OrderRingController deduplicates).
  if (activeAutoStopTimer !== null) {
    window.clearTimeout(activeAutoStopTimer);
    activeAutoStopTimer = null;
  }
  if (activeChimeInterval !== null) {
    window.clearInterval(activeChimeInterval);
    activeChimeInterval = null;
  }
  if (activeHtmlAudio) {
    try { activeHtmlAudio.pause(); activeHtmlAudio.currentTime = 0; } catch { /* ignore */ }
    activeHtmlAudio = null;
  }

  const durationMs = options.durationMs ?? ORDER_BELL_DURATION_MS;

  if (Capacitor.isNativePlatform()) {
    // Always call startRinging on native:
    // - If OrderMonitorService already started ringing in background for this assignmentId,
    //   OrderRingController.startRinging returns immediately (no gap).
    // - If the order arrived while the app was open in foreground (when OrderMonitorService
    //   skips polling), this starts the native Alarm-stream bell immediately.
    OrderAlertNative.startRinging({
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

  // --- Web (browser) path only below ---
  startWebBellFallback();

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([450, 220, 450]);
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(`New Delivery Assigned (#${options.orderNumber})`, {
        body: `Pickup: ${options.pickupName}${options.pickupCity ? ` (${options.pickupCity})` : ''}${options.payoutText ? ` • Earn ${options.payoutText}` : ''}`,
        icon: '/favicon.svg',
      });
    } catch {
      // Ignore notification errors
    }
  }

  activeAutoStopTimer = window.setTimeout(() => {
    stopOrderBellAlert();
    options.onTimeout?.();
  }, durationMs);
}

export function stopOrderCancelledAlert(): void {
  if (activeCancelAutoStopTimer !== null) {
    window.clearTimeout(activeCancelAutoStopTimer);
    activeCancelAutoStopTimer = null;
  }
  if (activeCancelFallbackInterval !== null) {
    window.clearInterval(activeCancelFallbackInterval);
    activeCancelFallbackInterval = null;
  }
  if (activeCancelHtmlAudio) {
    try {
      activeCancelHtmlAudio.pause();
      activeCancelHtmlAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeCancelHtmlAudio = null;
  }
}

function playCancelBeepFallback(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = activeWebAudioCtx && activeWebAudioCtx.state !== 'closed' ? activeWebAudioCtx : new AudioCtx();
    activeWebAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;
    [520, 390].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.22);
    });
  } catch {
    // Web Audio unavailable
  }
}

export function startOrderCancelledAlert(options: {
  assignmentId: string;
  orderNumber: string;
  reason?: string;
  durationMs?: number;
  onTimeout?: () => void;
}): void {
  stopOrderBellAlert();
  stopOrderCancelledAlert();

  const durationMs = Math.min(15_000, Math.max(10_000, options.durationMs ?? CANCEL_ALERT_DURATION_MS));

  try {
    const audio = new Audio('/sounds/order_cancel_sound.wav');
    audio.loop = true;
    activeCancelHtmlAudio = audio;
    audio.play().catch(() => {
      playCancelBeepFallback();
      activeCancelFallbackInterval = window.setInterval(playCancelBeepFallback, 1400);
    });
  } catch {
    playCancelBeepFallback();
    activeCancelFallbackInterval = window.setInterval(playCancelBeepFallback, 1400);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([350, 150, 350, 150, 350]);
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(`Order Cancelled (#${options.orderNumber})`, {
        body: options.reason || 'This assigned delivery was cancelled. Do not proceed to pickup.',
        icon: '/favicon.svg',
      });
    } catch {
      // Ignore notification errors
    }
  }

  activeCancelAutoStopTimer = window.setTimeout(() => {
    stopOrderCancelledAlert();
    options.onTimeout?.();
  }, durationMs);
}

export function playConfirmationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = activeWebAudioCtx && activeWebAudioCtx.state !== 'closed' ? activeWebAudioCtx : new AudioCtx();
    activeWebAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;
    [880, 1318.51].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.1 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.1 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.24);
    });
  } catch {
    // Non-blocking sound cue
  }
}

export function resolveNextPendingAlert(
  assignments: DeliveryAssignment[],
  alreadyPromptedIds: Set<string>,
): DeliveryAssignment | null {
  for (const item of assignments) {
    if (item.status === 'assigned' && !alreadyPromptedIds.has(item.id)) {
      return item;
    }
  }
  return null;
}

export async function getNativeDeviceIdentity(): Promise<{
  androidId?: string;
  deviceLabel?: string;
} | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await OrderAlertNative.getDeviceIdentity();
  } catch {
    return null;
  }
}
