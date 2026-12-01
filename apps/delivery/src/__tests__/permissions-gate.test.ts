import { describe, it, expect } from 'vitest';
import { isAllNativePermissionsGranted, type NativePermissionsReport } from '../utils/orderAlertAudio';

const baseGranted: NativePermissionsReport = {
  gps: 'granted',
  gpsEnabled: true,
  backgroundLocation: 'granted',
  notifications: 'granted',
  camera: 'granted',
  files: 'granted',
  overlay: 'granted',
  backgroundRun: 'granted',
  fullScreenIntent: 'granted',
};

describe('Delivery App Native Permissions Gate Logic', () => {
  it('allows app entry when Display Over Other Apps (Overlay) is granted even if Android 14+ reset Full-Screen Intent after update', () => {
    expect(
      isAllNativePermissionsGranted({
        ...baseGranted,
        overlay: 'granted',
        fullScreenIntent: 'denied',
      }),
    ).toBe(true);
  });

  it('allows app entry when Full-Screen Intent is granted even if Overlay is denied', () => {
    expect(
      isAllNativePermissionsGranted({
        ...baseGranted,
        overlay: 'denied',
        fullScreenIntent: 'granted',
      }),
    ).toBe(true);
  });

  it('blocks app entry when BOTH Overlay and Full-Screen Intent are denied', () => {
    expect(
      isAllNativePermissionsGranted({
        ...baseGranted,
        overlay: 'denied',
        fullScreenIntent: 'denied',
      }),
    ).toBe(false);
  });

  it('blocks app entry when GPS hardware is turned off or background location is missing', () => {
    expect(
      isAllNativePermissionsGranted({
        ...baseGranted,
        gpsEnabled: false,
      }),
    ).toBe(false);

    expect(
      isAllNativePermissionsGranted({
        ...baseGranted,
        backgroundLocation: 'denied',
      }),
    ).toBe(false);
  });
});
