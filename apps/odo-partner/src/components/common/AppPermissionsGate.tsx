import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  LinearProgress,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  BatteryChargingFull as BatteryIcon,
  CameraAlt as CameraIcon,
  LocationOn as GpsIcon,
  MyLocation as BgLocationIcon,
  NotificationsActive as NotificationIcon,
  OpenInNew as OpenInNewIcon,
  Security as ShieldIcon,
} from '@mui/icons-material';
import { App as CapApp } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface PermissionsReport {
  gps: 'granted' | 'denied';
  gpsEnabled: boolean;
  backgroundLocation: 'granted' | 'denied';
  notifications: 'granted' | 'denied';
  backgroundRun: 'granted' | 'denied';
  camera: 'granted' | 'denied';
  files: 'granted' | 'denied';
}

interface AppPermissionsPluginNative {
  checkAllPermissions(): Promise<PermissionsReport>;
  requestLocationPermission(): Promise<PermissionsReport>;
  requestBackgroundLocation(): Promise<PermissionsReport>;
  requestNotificationPermission(): Promise<PermissionsReport>;
  requestBatteryOptimization(): Promise<PermissionsReport>;
  requestMediaPermissions(): Promise<PermissionsReport>;
  openLocationSettings(): Promise<void>;
  openAppSettings(): Promise<void>;
}

const NativePermissions = registerPlugin<AppPermissionsPluginNative>('AppPermissions');

interface PermStep {
  id: 'gps' | 'background_location' | 'notifications' | 'background_battery' | 'media';
  title: string;
  category: string;
  description: string;
  actionLabel: string;
  isGranted: (r: PermissionsReport) => boolean;
  isSettings: boolean;
  request: (r: PermissionsReport) => Promise<void>;
}

const STEPS: PermStep[] = [
  {
    id: 'gps',
    title: 'Live GPS & Location Access',
    category: 'Pickup & Live Tracking',
    description: 'Matches you with nearby bookings and updates live route tracking.',
    actionLabel: 'Allow Location Access',
    isGranted: (r) => r.gps === 'granted' && r.gpsEnabled,
    isSettings: false,
    request: async (r) => {
      if (r.gps !== 'granted') await NativePermissions.requestLocationPermission();
      else await NativePermissions.openLocationSettings();
    },
  },
  {
    id: 'notifications',
    title: 'Trip & Booking Notifications',
    category: 'Instant Alerts',
    description: 'Alerts you immediately when new bookings or trip updates arrive.',
    actionLabel: 'Allow Notifications',
    isGranted: (r) => r.notifications === 'granted',
    isSettings: false,
    request: async () => { await NativePermissions.requestNotificationPermission(); },
  },
  {
    id: 'background_location',
    title: 'Always-Allow Background Location',
    category: 'Active Trip Tracking',
    description: 'Keeps live GPS tracking active while navigating in Google Maps or when your screen is locked.',
    actionLabel: 'Allow All the Time',
    isGranted: (r) => r.backgroundLocation === 'granted',
    isSettings: true,
    request: async () => { await NativePermissions.requestBackgroundLocation(); },
  },
  {
    id: 'background_battery',
    title: 'Unrestricted Background Battery',
    category: 'Reliable Booking Alerts',
    description: 'Prevents Android battery saver from pausing incoming booking alerts when the app is minimized.',
    actionLabel: 'Allow Unrestricted Battery',
    isGranted: (r) => r.backgroundRun === 'granted',
    isSettings: true,
    request: async () => { await NativePermissions.requestBatteryOptimization(); },
  },
  {
    id: 'media',
    title: 'Camera & Photos Access',
    category: 'KYC Verification Uploads',
    description: 'Lets you upload Driving License, Vehicle RC, ID proof, and profile photos.',
    actionLabel: 'Allow Camera & Photos',
    isGranted: (r) => r.camera === 'granted' && r.files === 'granted',
    isSettings: false,
    request: async () => { await NativePermissions.requestMediaPermissions(); },
  },
];

const STEP_ICONS: Record<PermStep['id'], React.ReactNode> = {
  gps: <GpsIcon />,
  background_location: <BgLocationIcon />,
  notifications: <NotificationIcon />,
  background_battery: <BatteryIcon />,
  media: <CameraIcon />,
};

const DISMISS_KEY = 'odo_partner_perms_wizard_done';

export const AppPermissionsGate: React.FC = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isNative = useMemo(() => {
    try { return Capacitor.isNativePlatform(); } catch { return false; }
  }, []);

  const [report, setReport] = useState<PermissionsReport | null>(null);
  const [open, setOpen] = useState(false);
  const [activeStepId, setActiveStepId] = useState<PermStep['id'] | null>(null);
  const [skippedIds, setSkippedIds] = useState<Set<PermStep['id']>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [waitingSettings, setWaitingSettings] = useState(false);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [bgDisclosureOpen, setBgDisclosureOpen] = useState(false);
  const awaitingSettingsRef = useRef<PermStep['id'] | null>(null);

  const pendingSteps = useMemo(() => {
    if (!report) return [] as PermStep[];
    return STEPS.filter((s) => !s.isGranted(report));
  }, [report]);

  const unskippedPending = useMemo(
    () => pendingSteps.filter((s) => !skippedIds.has(s.id)),
    [pendingSteps, skippedIds],
  );

  const finishWizard = useCallback(() => {
    awaitingSettingsRef.current = null;
    setWaitingSettings(false);
    try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  }, []);

  const evaluateAfterCheck = useCallback(
    (fresh: PermissionsReport, checkId?: PermStep['id'] | null) => {
      setReport(fresh);
      const remaining = STEPS.filter((s) => !s.isGranted(fresh));
      if (remaining.length === 0) {
        finishWizard();
        return;
      }
      if (checkId) {
        const def = STEPS.find((s) => s.id === checkId);
        if (def && def.isGranted(fresh)) {
          setStepNotice(null);
          setWaitingSettings(false);
          awaitingSettingsRef.current = null;
          const next = remaining.find((s) => !skippedIds.has(s.id));
          if (next) setActiveStepId(next.id);
          else finishWizard();
          return;
        }
      }
    },
    [finishWizard, skippedIds],
  );

  const checkAll = useCallback(
    async (openIfNeeded = false) => {
      if (!isNative) return null;
      try {
        const res = await NativePermissions.checkAllPermissions();
        setReport(res);
        if (openIfNeeded) {
          const missing = STEPS.filter((s) => !s.isGranted(res));
          const dismissed = sessionStorage.getItem(DISMISS_KEY) === '1';
          if (missing.length > 0 && !dismissed) {
            setActiveStepId(missing[0].id);
            setOpen(true);
          }
        }
        return res;
      } catch {
        return null;
      }
    },
    [isNative],
  );

  useEffect(() => {
    void checkAll(true);
  }, [checkAll]);

  // Native Capacitor appStateChange + DOM visibility/focus resume check (matches E-Shopy Rider)
  useEffect(() => {
    if (!isNative || !open) return;
    let timer: number | null = null;
    let appStateHandle: { remove: () => Promise<void> } | null = null;

    const triggerResumeCheck = () => {
      const waitId = awaitingSettingsRef.current;
      if (!waitId) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        const fresh = await checkAll(false);
        if (!fresh) return;
        const def = STEPS.find((s) => s.id === waitId);
        if (def && def.isGranted(fresh)) {
          evaluateAfterCheck(fresh, waitId);
        } else {
          setWaitingSettings(false);
          awaitingSettingsRef.current = null;
          setStepNotice('Still not enabled. Tap Try Again, or tap Settings to enable it manually.');
        }
      }, 450);
    };

    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) triggerResumeCheck();
    })
      .then((h) => { appStateHandle = h; })
      .catch(() => undefined);

    const onVis = () => {
      if (document.visibilityState === 'visible') triggerResumeCheck();
    };
    window.addEventListener('focus', triggerResumeCheck);
    document.addEventListener('visibilitychange', onVis);

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      void appStateHandle?.remove();
      window.removeEventListener('focus', triggerResumeCheck);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isNative, open, checkAll, evaluateAfterCheck]);

  if (!isNative || !open || !report || pendingSteps.length === 0) return null;

  const currentStep =
    (activeStepId && pendingSteps.find((s) => s.id === activeStepId)) ||
    unskippedPending[0] ||
    pendingSteps[0];

  const totalCount = STEPS.length;
  const doneCount = totalCount - pendingSteps.length;
  const progressPct = Math.round((doneCount / totalCount) * 100);

  const runRequest = async (step: PermStep, acceptedBgDisclosure = false) => {
    if (step.id === 'background_location' && !acceptedBgDisclosure) {
      setBgDisclosureOpen(true);
      return;
    }
    setBusy(true);
    setStepNotice(null);
    const redirects = step.isSettings || (step.id === 'gps' && report.gps === 'granted' && !report.gpsEnabled);
    try {
      if (redirects) {
        awaitingSettingsRef.current = step.id;
        setWaitingSettings(true);
      }
      await step.request(report);
      if (redirects) {
        // Also verify shortly in case Android resolved via an in-app system dialog
        window.setTimeout(async () => {
          if (awaitingSettingsRef.current !== step.id) return;
          const fresh = await checkAll(false);
          if (fresh && step.isGranted(fresh)) {
            evaluateAfterCheck(fresh, step.id);
          }
        }, 700);
        return;
      }
      const fresh = await checkAll(false);
      if (fresh && step.isGranted(fresh)) {
        evaluateAfterCheck(fresh, step.id);
      } else {
        setStepNotice('Permission was not granted. Tap Try Again, open Settings, or skip for now.');
      }
    } catch {
      awaitingSettingsRef.current = null;
      setWaitingSettings(false);
      setStepNotice('Could not open permission prompt. Please allow it in App Settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualCheckNow = async () => {
    setBusy(true);
    const fresh = await checkAll(false);
    setBusy(false);
    if (!fresh) return;
    if (currentStep.isGranted(fresh)) {
      evaluateAfterCheck(fresh, currentStep.id);
    } else {
      setWaitingSettings(false);
      awaitingSettingsRef.current = null;
      setStepNotice('Still pending. Enable this permission in Android Settings, then tap Check Now.');
    }
  };

  const handleSkip = () => {
    setStepNotice(null);
    setWaitingSettings(false);
    awaitingSettingsRef.current = null;
    const nextSkipped = new Set(skippedIds);
    nextSkipped.add(currentStep.id);
    setSkippedIds(nextSkipped);
    const nextStep = pendingSteps.find((s) => !nextSkipped.has(s.id));
    if (nextStep) setActiveStepId(nextStep.id);
    else finishWizard();
  };

  const cardBody = (
    <Box sx={{ p: { xs: 2.5, sm: 3 }, pb: isMobile ? 'calc(24px + env(safe-area-inset-bottom, 0px))' : 3 }}>
      {isMobile && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5, mt: -0.75 }}>
          <Box sx={{ width: 40, height: 4, borderRadius: 99, bgcolor: '#CBD5E1' }} />
        </Box>
      )}

      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <ShieldIcon sx={{ fontSize: 18, color: '#FF8509' }} />
          <Typography variant="caption" fontWeight={800} sx={{ letterSpacing: '0.04em', textTransform: 'uppercase', color: '#475569' }}>
            Permission Setup
          </Typography>
        </Stack>
        <Chip
          size="small"
          label={`${doneCount}/${totalCount} Enabled`}
          sx={{ bgcolor: '#FFF7ED', color: '#FF8509', border: '1px solid #FED7AA', fontWeight: 800, height: 22 }}
        />
      </Stack>

      <LinearProgress
        variant="determinate"
        value={Math.max(12, progressPct)}
        sx={{
          height: 6,
          borderRadius: 99,
          mb: 2.25,
          bgcolor: '#E2E8F0',
          '& .MuiLinearProgress-bar': { bgcolor: '#FF8509', borderRadius: 99 },
        }}
      />

      <Stack direction="row" spacing={1.75} alignItems="flex-start" sx={{ mb: 2 }}>
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: 2.5,
            bgcolor: '#FFF7ED',
            border: '1px solid #FED7AA',
            color: '#FF8509',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {STEP_ICONS[currentStep.id]}
        </Box>
        <Box>
          <Typography variant="caption" fontWeight={700} sx={{ color: '#64748B', textTransform: 'uppercase', fontSize: '0.67rem' }}>
            {currentStep.category}
          </Typography>
          <Typography variant="h6" fontWeight={800} sx={{ lineHeight: 1.2, color: '#0F172A' }}>
            {currentStep.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.45 }}>
            {currentStep.description}
          </Typography>
        </Box>
      </Stack>

      {waitingSettings && (
        <Alert
          severity="info"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button size="small" color="inherit" onClick={() => void handleManualCheckNow()} sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
              Check Now
            </Button>
          }
        >
          Complete the toggle in Android Settings, then return here.
        </Alert>
      )}

      {stepNotice && !waitingSettings && (
        <Alert
          severity="warning"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              size="small"
              color="inherit"
              startIcon={<OpenInNewIcon sx={{ fontSize: 14 }} />}
              onClick={() => {
                awaitingSettingsRef.current = currentStep.id;
                setWaitingSettings(true);
                void NativePermissions.openAppSettings();
              }}
              sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
            >
              Settings
            </Button>
          }
        >
          {stepNotice}
        </Alert>
      )}

      <Stack spacing={1.1}>
        <Button
          fullWidth
          size="large"
          variant="contained"
          disabled={busy && !waitingSettings}
          onClick={() => void runRequest(currentStep)}
          startIcon={busy && !waitingSettings ? <CircularProgress size={18} color="inherit" /> : undefined}
          sx={{
            py: 1.35,
            fontWeight: 800,
            borderRadius: 2.5,
            bgcolor: '#FF8509',
            color: '#FFFFFF',
            '&:hover': { bgcolor: '#FF8509', opacity: 0.92 },
          }}
        >
          {waitingSettings
            ? 'Re-open Settings'
            : currentStep.id === 'gps' && report.gps === 'granted' && !report.gpsEnabled
              ? 'Turn On Device GPS'
              : stepNotice
                ? 'Try Again'
                : currentStep.actionLabel}
        </Button>
        <Button fullWidth size="small" onClick={handleSkip} sx={{ color: '#64748B', fontWeight: 700 }}>
          {unskippedPending.length > 1 ? 'Skip for now' : 'Continue to App'}
        </Button>
      </Stack>
    </Box>
  );

  return (
    <>
      {isMobile ? (
        <Drawer
          anchor="bottom"
          open={open}
          onClose={finishWizard}
          PaperProps={{ sx: { borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90dvh', overflowY: 'auto' } }}
        >
          {cardBody}
        </Drawer>
      ) : (
        <Dialog open={open} onClose={finishWizard} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogContent sx={{ p: 0 }}>{cardBody}</DialogContent>
        </Dialog>
      )}

      <Dialog open={bgDisclosureOpen} onClose={() => setBgDisclosureOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle fontWeight={800}>Background Location Disclosure</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
            <strong>ODOO Taxi Partner</strong> collects location data to enable live dispatch, turn-by-turn navigation, and real-time trip tracking even when the app is closed or not in use while you are online.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBgDisclosureOpen(false)}>Not Now</Button>
          <Button
            variant="contained"
            onClick={() => {
              setBgDisclosureOpen(false);
              void runRequest(currentStep, true);
            }}
            sx={{ bgcolor: '#FF8509', '&:hover': { bgcolor: '#FF8509', opacity: 0.92 } }}
          >
            Agree &amp; Continue
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
