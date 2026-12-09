import { Capacitor } from '@capacitor/core';
import { getNativeDeviceIdentity } from './orderAlertAudio';

const DEVICE_ID_STORAGE_KEY = 'eshopy_delivery_device_id';
const DEVICE_LABEL_STORAGE_KEY = 'eshopy_delivery_device_label';

function generateDeviceUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `dlv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateDeliveryDeviceId(): string {
  if (typeof localStorage === 'undefined') {
    return generateDeviceUuid();
  }
  const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing && existing.trim()) {
    return existing.trim();
  }
  const created = generateDeviceUuid();
  localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
  return created;
}

export function getDeliveryClientPlatform(): 'native' | 'web' {
  if (Capacitor.isNativePlatform() || import.meta.env.VITE_FORCE_DELIVERY_APP === 'true') {
    return 'native';
  }
  return 'web';
}

export function getDeliveryDeviceLabel(): string {
  if (typeof localStorage !== 'undefined') {
    const cachedLabel = localStorage.getItem(DEVICE_LABEL_STORAGE_KEY);
    if (cachedLabel && cachedLabel.trim()) {
      return cachedLabel.trim();
    }
  }
  const platform = getDeliveryClientPlatform();
  if (platform === 'native') {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const androidModelMatch = ua.match(/Android [^;]+;\s*([^)]+?)\s*(?:Build|\))/i);
    if (androidModelMatch?.[1]) {
      return `Android (${androidModelMatch[1].trim().slice(0, 48)})`;
    }
    return 'Android Rider App';
  }
  return 'Web Browser';
}

export function getDeliveryDevicePayload() {
  return {
    deviceId: getOrCreateDeliveryDeviceId(),
    deviceLabel: getDeliveryDeviceLabel(),
    clientPlatform: getDeliveryClientPlatform(),
  };
}

let inFlightIdentityPromise: Promise<{
  deviceId: string;
  deviceLabel: string;
  clientPlatform: 'native' | 'web';
}> | null = null;

/**
 * Resolves a hardware-backed ANDROID_ID on native Capacitor Android (survives Clear App Data),
 * falling back to the persisted localStorage UUID on web/non-Android environments.
 */
export async function resolveDeliveryDevicePayload(): Promise<{
  deviceId: string;
  deviceLabel: string;
  clientPlatform: 'native' | 'web';
}> {
  if (!Capacitor.isNativePlatform()) {
    return getDeliveryDevicePayload();
  }
  if (inFlightIdentityPromise) {
    return inFlightIdentityPromise;
  }

  inFlightIdentityPromise = (async () => {
    const nativeInfo = await getNativeDeviceIdentity();
    const fallbackId = getOrCreateDeliveryDeviceId();
    const hardwareId =
      nativeInfo?.androidId && nativeInfo.androidId.trim()
        ? `android-${nativeInfo.androidId.trim()}`
        : fallbackId;
    const label = nativeInfo?.deviceLabel?.trim() || getDeliveryDeviceLabel();

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, hardwareId);
      if (label) {
        localStorage.setItem(DEVICE_LABEL_STORAGE_KEY, label);
      }
    }

    return {
      deviceId: hardwareId,
      deviceLabel: label,
      clientPlatform: getDeliveryClientPlatform(),
    };
  })().finally(() => {
    inFlightIdentityPromise = null;
  });

  return inFlightIdentityPromise;
}

export async function warmupDeliveryDeviceIdentity(): Promise<void> {
  await resolveDeliveryDevicePayload().catch(() => undefined);
}
