import { Capacitor } from '@capacitor/core';

const DEVICE_ID_STORAGE_KEY = 'eshopy_delivery_device_id';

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
