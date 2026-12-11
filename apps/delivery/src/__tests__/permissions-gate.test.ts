import { describe, it, expect } from 'vitest';
import { isAllNativePermissionsGranted, type NativePermissionsReport } from '../utils/orderAlertAudio';
import {
  PERMISSION_STEPS,
  partitionPermissionSteps,
  resolveNextWizardStepId,
  type PermissionStepId,
} from '../components/permissions/permissionSteps';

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

const allDenied: NativePermissionsReport = {
  gps: 'denied',
  gpsEnabled: false,
  backgroundLocation: 'denied',
  notifications: 'denied',
  camera: 'denied',
  files: 'denied',
  overlay: 'denied',
  backgroundRun: 'denied',
  fullScreenIntent: 'denied',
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

describe('One-by-one Permission Wizard Steps & Enabled/Pending Partitioning', () => {
  it('defines 6 permission steps combining Camera and Photos/Files into media, each with detailed reasons', () => {
    expect(PERMISSION_STEPS.map((s) => s.id)).toEqual([
      'gps',
      'background_location',
      'notifications',
      'background_battery',
      'lockscreen_alerts',
      'media',
    ]);
    for (const step of PERMISSION_STEPS) {
      expect(step.whyReasons.length).toBeGreaterThanOrEqual(2);
      expect(step.shortDescription.length).toBeGreaterThan(10);
    }
  });

  it('partitions enabled vs pending steps accurately when some permissions failed', () => {
    const partialReport: NativePermissionsReport = {
      ...allDenied,
      gps: 'granted',
      gpsEnabled: true,
      notifications: 'granted',
      camera: 'granted',
      files: 'denied', // media still pending because files is denied
    };

    const { enabled, pending } = partitionPermissionSteps(partialReport);
    expect(enabled.map((s) => s.id)).toEqual(['gps', 'notifications']);
    expect(pending.map((s) => s.id)).toEqual([
      'background_location',
      'background_battery',
      'lockscreen_alerts',
      'media',
    ]);
  });

  it('treats lockscreen_alerts as enabled when either overlay or fullScreenIntent is granted', () => {
    const withFullScreenOnly: NativePermissionsReport = {
      ...allDenied,
      overlay: 'denied',
      fullScreenIntent: 'granted',
    };
    const { enabled, pending } = partitionPermissionSteps(withFullScreenOnly);
    expect(enabled.map((s) => s.id)).toEqual(['lockscreen_alerts']);
    expect(pending.map((s) => s.id)).not.toContain('lockscreen_alerts');
  });

  it('steps through ungranted permissions one by one and returns null once all queue items are visited', () => {
    const queue: PermissionStepId[] = ['gps', 'notifications', 'media'];
    const visited = new Set<PermissionStepId>();

    // Step 1: gps granted -> move to notifications
    visited.add('gps');
    const afterGps: NativePermissionsReport = {
      ...allDenied,
      gps: 'granted',
      gpsEnabled: true,
    };
    expect(resolveNextWizardStepId(afterGps, queue, 'gps', visited)).toBe('notifications');

    // Step 2: notifications failed/skipped -> move to media
    visited.add('notifications');
    expect(resolveNextWizardStepId(afterGps, queue, 'notifications', visited)).toBe('media');

    // Step 3: media granted -> queue finished (returns null so UI switches to Enabled/Pending summary)
    visited.add('media');
    const afterMedia: NativePermissionsReport = {
      ...afterGps,
      camera: 'granted',
      files: 'granted',
    };
    expect(resolveNextWizardStepId(afterMedia, queue, 'media', visited)).toBeNull();
  });
});
