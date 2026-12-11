import {
  openDeviceAppSettings,
  openDeviceLocationSettings,
  requestNativeBackgroundLocation,
  requestNativeBatteryOptimization,
  requestNativeFullScreenIntentPermission,
  requestNativeLocationPermission,
  requestNativeMediaPermissions,
  requestNativeNotificationPermission,
  requestNativeOverlayPermission,
  type NativePermissionsReport,
} from '../../utils/orderAlertAudio';

export type PermissionStepId =
  | 'gps'
  | 'background_location'
  | 'notifications'
  | 'background_battery'
  | 'lockscreen_alerts'
  | 'media';

export interface PermissionStepDefinition {
  id: PermissionStepId;
  title: string;
  categoryLabel: string;
  shortDescription: string;
  whyReasons: string[];
  getPromptHint: (report: NativePermissionsReport) => string;
  getFailureMessage: (report: NativePermissionsReport) => string;
  getActionLabel: (report: NativePermissionsReport) => string;
  isGranted: (report: NativePermissionsReport) => boolean;
  /** True when the action opens an external Android Settings activity rather than a blocking modal dialog. */
  isSettingsRedirect: (report: NativePermissionsReport) => boolean;
  request: (report: NativePermissionsReport) => Promise<void>;
}

export const PERMISSION_STEPS: PermissionStepDefinition[] = [
  {
    id: 'gps',
    title: 'Live GPS & Location Access',
    categoryLabel: 'Navigation & Dispatch',
    shortDescription:
      'Matches you with nearby pickup stores and verifies store and customer arrivals.',
    whyReasons: [
      'Shows nearby delivery requests in your active zone as soon as you go online.',
      'Confirms arrival at the pickup store and customer doorstep for accurate trip status.',
      'Powers live map routing and ETA updates during active deliveries.',
    ],
    getPromptHint: (report) =>
      report.gps !== 'granted'
        ? 'Select "While using the app" and keep "Precise" location enabled when Android prompts.'
        : 'App permission is granted, but your phone’s Location (GPS) toggle is currently turned off.',
    getFailureMessage: (report) =>
      report.gps !== 'granted'
        ? 'Location access was not granted. Tap Try Again or enable Location in App Settings.'
        : 'Device GPS is still turned off. Turn on Location Services in your phone settings and return.',
    getActionLabel: (report) =>
      report.gps !== 'granted' ? 'Allow Location Access' : 'Turn On Device GPS',
    isGranted: (report) => report.gps === 'granted' && report.gpsEnabled,
    isSettingsRedirect: (report) => report.gps === 'granted' && !report.gpsEnabled,
    request: async (report) => {
      if (report.gps !== 'granted') {
        await requestNativeLocationPermission();
      } else {
        await openDeviceLocationSettings();
      }
    },
  },
  {
    id: 'background_location',
    title: 'Always-Allow Background Location',
    categoryLabel: 'Active Trip Tracking',
    shortDescription:
      'Keeps your live route active while navigating in Google Maps or when your screen is locked.',
    whyReasons: [
      'Prevents GPS drop-offs when you switch to Google Maps for turn-by-turn directions.',
      'Keeps trip tracking accurate even when your phone screen locks inside your pocket or mount.',
      'Only tracks your route while you are on duty or completing an active delivery.',
    ],
    getPromptHint: () =>
      'On the Android location settings screen, select "Allow all the time" and then return to the app.',
    getFailureMessage: () =>
      'Background location is still pending. Open App Settings → Permissions → Location and choose "Allow all the time".',
    getActionLabel: () => 'Allow All the Time',
    isGranted: (report) => report.backgroundLocation === 'granted',
    isSettingsRedirect: () => false,
    request: async () => {
      await requestNativeBackgroundLocation();
    },
  },
  {
    id: 'notifications',
    title: 'Order Alerts & Bell Sound',
    categoryLabel: 'Instant Order Ring',
    shortDescription:
      'Rings the loud incoming-order bell and shows urgent pickup or cancellation alerts.',
    whyReasons: [
      'Plays the loud ALRMBell ringtone immediately so you never miss a new order assignment.',
      'Displays high-priority incoming order banners and mid-trip cancellation notices.',
      'Required by Android to keep the foreground order listener running reliably.',
    ],
    getPromptHint: () =>
      'Tap "Allow" on the notification prompt so incoming delivery alerts ring immediately.',
    getFailureMessage: () =>
      'Order notifications are currently blocked. Tap Try Again or enable Notifications in App Settings.',
    getActionLabel: () => 'Allow Notifications',
    isGranted: (report) => report.notifications === 'granted',
    isSettingsRedirect: () => false,
    request: async () => {
      await requestNativeNotificationPermission();
    },
  },
  {
    id: 'background_battery',
    title: 'Unrestricted Background Running',
    categoryLabel: 'Reliable Order Listener',
    shortDescription:
      'Prevents Android battery saver from pausing incoming order detection when the screen is off.',
    whyReasons: [
      'Stops Android power saving from killing the dispatch listener when the app is minimized.',
      'Ensures new delivery assignments wake your phone within seconds even with the screen locked.',
      'Improves connection stability during long shifts.',
    ],
    getPromptHint: () =>
      'Tap "Allow" in the system dialog to exempt E-Shopy Rider from battery optimization.',
    getFailureMessage: () =>
      'Battery optimization is still restricting background work. Tap Try Again and select "Allow" (or set Battery to Unrestricted).',
    getActionLabel: () => 'Allow Unrestricted Battery',
    isGranted: (report) => report.backgroundRun === 'granted',
    isSettingsRedirect: () => true,
    request: async () => {
      await requestNativeBatteryOptimization();
    },
  },
  {
    id: 'lockscreen_alerts',
    title: 'Lock-Screen & Pop-Up Order Alerts',
    categoryLabel: 'Lockscreen Wake-Up',
    shortDescription:
      'Wakes your screen and opens the Accept/Decline order screen over your lock screen or other apps.',
    whyReasons: [
      'Brings up the incoming order Accept/Decline screen immediately even when your phone is locked.',
      'Displays urgent order pop-ups over other apps like Maps or WhatsApp before the timer expires.',
      'On Android 14+, Full-Screen Alerts provide the same lockscreen wake-up without needing Overlay.',
    ],
    getPromptHint: (report) =>
      report.fullScreenIntent !== undefined
        ? 'Enable "Full-screen notifications" in the screen that opens (or use "Display over other apps" below).'
        : 'Find E-Shopy Rider in the list and toggle on "Allow display over other apps".',
    getFailureMessage: (report) =>
      report.fullScreenIntent !== undefined
        ? 'Lock-screen alerts are still pending. Enable Full-Screen Notifications in settings, or enable Display Over Other Apps.'
        : 'Display over other apps is still off. If the switch is greyed out ("Restricted Settings"), follow the 4-step unlock guide below.',
    getActionLabel: (report) =>
      report.fullScreenIntent !== undefined
        ? 'Allow Full-Screen Alerts'
        : 'Allow Display Over Apps',
    isGranted: (report) =>
      report.overlay === 'granted' || report.fullScreenIntent === 'granted',
    isSettingsRedirect: () => true,
    request: async (report) => {
      if (report.fullScreenIntent !== undefined) {
        await requestNativeFullScreenIntentPermission();
      } else {
        await requestNativeOverlayPermission();
      }
    },
  },
  {
    id: 'media',
    title: 'Camera, Photos & Files Access',
    categoryLabel: 'KYC & Proof of Delivery',
    shortDescription:
      'Used to capture Proof of Delivery photos and upload KYC verification documents.',
    whyReasons: [
      'Camera lets you capture Proof of Delivery photos at customer drop-offs and live KYC photos.',
      'Photos & Files lets you upload saved Driving License, Vehicle RC, and Government ID documents.',
      'Only accessed when you actively take a photo or choose a file inside the app.',
    ],
    getPromptHint: () =>
      'Allow both Camera and Photos/Media permissions so KYC uploads and Proof of Delivery photos work.',
    getFailureMessage: (report) => {
      const missingCamera = report.camera !== 'granted';
      const missingFiles = report.files !== 'granted';
      if (missingCamera && missingFiles) {
        return 'Both Camera and Photos/Files permissions are still pending. Tap Try Again or enable them in App Settings.';
      }
      if (missingCamera) {
        return 'Camera permission is still pending (Photos/Files is enabled). Tap Try Again or enable Camera in App Settings.';
      }
      return 'Photos & Files permission is still pending (Camera is enabled). Tap Try Again or enable Photos & Videos in App Settings.';
    },
    getActionLabel: () => 'Allow Camera & Files',
    isGranted: (report) => report.camera === 'granted' && report.files === 'granted',
    isSettingsRedirect: () => false,
    request: async () => {
      await requestNativeMediaPermissions();
    },
  },
];

export interface PartitionedPermissionSteps {
  enabled: PermissionStepDefinition[];
  pending: PermissionStepDefinition[];
}

export function partitionPermissionSteps(
  report: NativePermissionsReport,
): PartitionedPermissionSteps {
  const enabled: PermissionStepDefinition[] = [];
  const pending: PermissionStepDefinition[] = [];
  for (const step of PERMISSION_STEPS) {
    if (step.isGranted(report)) {
      enabled.push(step);
    } else {
      pending.push(step);
    }
  }
  return { enabled, pending };
}

export function resolveNextWizardStepId(
  report: NativePermissionsReport,
  queue: PermissionStepId[],
  currentStepId: PermissionStepId | null,
  visitedIds: Set<PermissionStepId>,
): PermissionStepId | null {
  const ungrantedInQueue = queue.filter((id) => {
    const def = PERMISSION_STEPS.find((s) => s.id === id);
    return def ? !def.isGranted(report) : false;
  });

  if (ungrantedInQueue.length === 0) {
    return null;
  }

  // Prefer the next unvisited pending step after currentStepId
  const currentIdx = currentStepId ? queue.indexOf(currentStepId) : -1;
  const afterCurrent = queue
    .slice(currentIdx + 1)
    .find((id) => !visitedIds.has(id) && ungrantedInQueue.includes(id));
  if (afterCurrent) return afterCurrent;

  const anyUnvisited = ungrantedInQueue.find((id) => !visitedIds.has(id));
  if (anyUnvisited) return anyUnvisited;

  return null;
}

export async function openAppSettingsFallback(): Promise<void> {
  await openDeviceAppSettings();
}
