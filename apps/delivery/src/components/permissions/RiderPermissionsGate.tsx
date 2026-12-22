import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowForward as NextIcon,
  BatteryChargingFull as BatteryIcon,
  CameraAlt as CameraIcon,
  CheckCircle as GrantedIcon,
  ErrorOutline as PendingIcon,
  InfoOutlined as InfoIcon,
  Layers as OverlayIcon,
  LocationOn as GpsIcon,
  MyLocation as BgLocationIcon,
  NotificationsActive as NotificationIcon,
  OpenInNew as OpenInNewIcon,
  Refresh as RefreshIcon,
  Security as ShieldIcon,
} from '@mui/icons-material';
import {
  openDeviceAppSettings,
  requestNativeOverlayPermission,
  type NativePermissionsReport,
} from '../../utils/orderAlertAudio';
import {
  PERMISSION_STEPS,
  partitionPermissionSteps,
  resolveNextWizardStepId,
  type PermissionStepDefinition,
  type PermissionStepId,
} from './permissionSteps';

interface RiderPermissionsGateProps {
  report: NativePermissionsReport;
  onRefreshReport: () => Promise<NativePermissionsReport | null | void>;
}

const STEP_ICONS: Record<PermissionStepId, React.ReactNode> = {
  gps: <GpsIcon />,
  background_location: <BgLocationIcon />,
  notifications: <NotificationIcon />,
  background_battery: <BatteryIcon />,
  lockscreen_alerts: <OverlayIcon />,
  media: <CameraIcon />,
};

export default function RiderPermissionsGate({
  report,
  onRefreshReport,
}: RiderPermissionsGateProps) {
  const initialQueue = useMemo(
    () => PERMISSION_STEPS.filter((step) => !step.isGranted(report)).map((step) => step.id),
    // Intentionally locked on mount so step counts stay stable while stepping through
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [queue] = useState<PermissionStepId[]>(
    initialQueue.length > 0 ? initialQueue : PERMISSION_STEPS.map((s) => s.id),
  );
  const [currentStepId, setCurrentStepId] = useState<PermissionStepId | null>(
    initialQueue[0] ?? null,
  );
  const [visitedIds, setVisitedIds] = useState<Set<PermissionStepId>>(() => new Set());
  const [failedStepIds, setFailedStepIds] = useState<Set<PermissionStepId>>(() => new Set());
  const [viewMode, setViewMode] = useState<'wizard' | 'summary'>(
    initialQueue.length > 0 ? 'wizard' : 'summary',
  );
  const [busyStepId, setBusyStepId] = useState<PermissionStepId | null>(null);
  const [awaitingSettingsFor, setAwaitingSettingsFor] = useState<PermissionStepId | null>(null);
  const [overlayInfoOpen, setOverlayInfoOpen] = useState(false);

  const awaitingSettingsRef = useRef<PermissionStepId | null>(null);
  awaitingSettingsRef.current = awaitingSettingsFor;

  const { enabled: enabledSteps, pending: pendingSteps } = useMemo(
    () => partitionPermissionSteps(report),
    [report],
  );

  const activeStep: PermissionStepDefinition | null = useMemo(() => {
    if (!currentStepId) return null;
    return PERMISSION_STEPS.find((s) => s.id === currentStepId) || null;
  }, [currentStepId]);

  const advanceAfterStep = useCallback(
    (
      freshReport: NativePermissionsReport,
      completedStepId: PermissionStepId,
      succeeded: boolean,
    ) => {
      const nextVisited = new Set(visitedIds);
      nextVisited.add(completedStepId);
      setVisitedIds(nextVisited);

      if (succeeded) {
        setFailedStepIds((prev) => {
          if (!prev.has(completedStepId)) return prev;
          const next = new Set(prev);
          next.delete(completedStepId);
          return next;
        });

        const nextStepId = resolveNextWizardStepId(
          freshReport,
          queue,
          completedStepId,
          nextVisited,
        );
        if (nextStepId) {
          setCurrentStepId(nextStepId);
        } else {
          // Queue finished; if any earlier step remained pending, show Enabled vs Pending summary
          const { pending } = partitionPermissionSteps(freshReport);
          if (pending.length > 0) {
            setViewMode('summary');
          }
        }
      } else {
        setFailedStepIds((prev) => {
          const next = new Set(prev);
          next.add(completedStepId);
          return next;
        });
      }
    },
    [queue, visitedIds],
  );

  // When report refreshes (e.g. returning from Android Settings), evaluate any pending settings step
  useEffect(() => {
    const waitingId = awaitingSettingsRef.current;
    if (!waitingId) return;
    const def = PERMISSION_STEPS.find((s) => s.id === waitingId);
    if (!def) return;

    const grantedNow = def.isGranted(report);
    if (grantedNow) {
      setAwaitingSettingsFor(null);
      setBusyStepId(null);
      advanceAfterStep(report, waitingId, true);
    }
  }, [report, advanceAfterStep]);

  // Auto-advance if the current wizard step is granted externally (e.g. quick-settings GPS toggle)
  useEffect(() => {
    if (viewMode !== 'wizard' || !activeStep || awaitingSettingsFor || busyStepId) return;
    if (activeStep.isGranted(report)) {
      advanceAfterStep(report, activeStep.id, true);
    }
  }, [viewMode, activeStep, report, awaitingSettingsFor, busyStepId, advanceAfterStep]);

  // Refresh permissions automatically when returning to the app from an external Settings screen
  useEffect(() => {
    if (!awaitingSettingsFor) return;

    let timer: number | null = null;
    const handleResume = async () => {
      if (document.visibilityState === 'hidden') return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        const refreshed = await onRefreshReport();
        const latest = refreshed || report;
        const waitingId = awaitingSettingsRef.current;
        if (!waitingId) return;
        const def = PERMISSION_STEPS.find((s) => s.id === waitingId);
        if (!def) return;
        setAwaitingSettingsFor(null);
        setBusyStepId(null);
        if (def.isGranted(latest)) {
          advanceAfterStep(latest, waitingId, true);
        } else {
          advanceAfterStep(latest, waitingId, false);
        }
      }, 350);
    };

    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [awaitingSettingsFor, onRefreshReport, report, advanceAfterStep]);

  const [pendingBgDisclosureStep, setPendingBgDisclosureStep] = useState<PermissionStepDefinition | null>(null);

  const handleRequestStep = async (
    step: PermissionStepDefinition,
    overrideAction?: () => Promise<void>,
    bgDisclosureAccepted = false,
  ) => {
    if (step.id === 'background_location' && !overrideAction && !bgDisclosureAccepted) {
      setPendingBgDisclosureStep(step);
      return;
    }
    setBusyStepId(step.id);
    const isSettingsRedirect = overrideAction ? true : step.isSettingsRedirect(report);

    try {
      if (isSettingsRedirect) {
        setAwaitingSettingsFor(step.id);
      }

      if (overrideAction) {
        await overrideAction();
      } else {
        await step.request(report);
      }

      if (isSettingsRedirect) {
        // External settings activity launched; verify once shortly in case an in-app sheet resolved quickly
        window.setTimeout(async () => {
          if (awaitingSettingsRef.current !== step.id) return;
          const refreshed = await onRefreshReport();
          const latest = refreshed || report;
          if (step.isGranted(latest)) {
            setAwaitingSettingsFor(null);
            setBusyStepId(null);
            advanceAfterStep(latest, step.id, true);
          }
        }, 700);
        return;
      }

      const refreshed = await onRefreshReport();
      const latest = refreshed || report;
      const grantedNow = step.isGranted(latest);
      setBusyStepId(null);
      advanceAfterStep(latest, step.id, grantedNow);
    } catch {
      setAwaitingSettingsFor(null);
      setBusyStepId(null);
      advanceAfterStep(report, step.id, false);
    }
  };

  const handleSkipStep = (step: PermissionStepDefinition) => {
    setAwaitingSettingsFor(null);
    setBusyStepId(null);

    const nextVisited = new Set(visitedIds);
    nextVisited.add(step.id);
    setVisitedIds(nextVisited);

    setFailedStepIds((prev) => {
      const next = new Set(prev);
      next.add(step.id);
      return next;
    });

    const nextStepId = resolveNextWizardStepId(report, queue, step.id, nextVisited);
    if (nextStepId) {
      setCurrentStepId(nextStepId);
    } else {
      setViewMode('summary');
    }
  };

  const handleManualCheckSettings = async (step: PermissionStepDefinition) => {
    setBusyStepId(step.id);
    const refreshed = await onRefreshReport();
    const latest = refreshed || report;
    setAwaitingSettingsFor(null);
    setBusyStepId(null);
    advanceAfterStep(latest, step.id, step.isGranted(latest));
  };

  const handleResumeWizard = () => {
    const firstPending = pendingSteps[0];
    if (!firstPending) return;
    setVisitedIds(new Set());
    setCurrentStepId(firstPending.id);
    setViewMode('wizard');
  };

  const totalQueueCount = queue.length;
  const currentStepIndex = activeStep ? Math.max(0, queue.indexOf(activeStep.id)) : 0;
  const progressPercent =
    totalQueueCount > 0 ? Math.round(((currentStepIndex + 1) / totalQueueCount) * 100) : 100;
  const hasAnyFailure = failedStepIds.size > 0;

  const bgDisclosureDialog = (
    <Dialog
      open={Boolean(pendingBgDisclosureStep)}
      onClose={() => setPendingBgDisclosureStep(null)}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle sx={{ fontWeight: 800 }}>Background Location Disclosure</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
          <strong>E-Shopy Rider</strong> collects location data to enable live order dispatch, turn-by-turn route navigation, and real-time delivery tracking even when the app is closed or not in use during your active shift.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPendingBgDisclosureStep(null)}>Not Now</Button>
        <Button
          variant="contained"
          onClick={() => {
            const step = pendingBgDisclosureStep;
            setPendingBgDisclosureStep(null);
            if (step) {
              void handleRequestStep(step, undefined, true);
            }
          }}
        >
          Agree &amp; Continue
        </Button>
      </DialogActions>
    </Dialog>
  );

  // --- WIZARD MODE (Initial one-by-one flow; never dumps full list upfront) ---
  if (viewMode === 'wizard' && activeStep) {
    const isBusy = busyStepId === activeStep.id;
    const isWaitingSettings = awaitingSettingsFor === activeStep.id;
    const didFailThisStep = failedStepIds.has(activeStep.id) && !isWaitingSettings;
    const isLockscreenStep = activeStep.id === 'lockscreen_alerts';

    return (
      <>
        {bgDisclosureDialog}
        <Box sx={{ maxWidth: 480, mx: 'auto', py: { xs: 1.5, sm: 3 } }}>
        {/* Minimal Progress Header */}
        <Box sx={{ mb: 2, px: 0.5 }}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ mb: 1 }}
          >
            <Stack direction="row" spacing={1} alignItems="center">
              <ShieldIcon sx={{ fontSize: 18, color: '#FF7900' }} />
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: '#475569',
                }}
              >
                Rider Permission Setup
              </Typography>
            </Stack>
            <Chip
              size="small"
              label={`Step ${currentStepIndex + 1} of ${totalQueueCount}`}
              sx={{
                height: 24,
                fontWeight: 700,
                fontSize: '0.72rem',
                bgcolor: '#FFF7ED',
                color: '#C2410C',
                border: '1px solid #FFEDD5',
              }}
            />
          </Stack>
          <LinearProgress
            variant="determinate"
            value={progressPercent}
            sx={{
              height: 6,
              borderRadius: 999,
              bgcolor: '#E2E8F0',
              '& .MuiLinearProgress-bar': {
                borderRadius: 999,
                bgcolor: '#FF7900',
              },
            }}
          />
        </Box>

        {/* Focused Single-Permission Card */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2.5, sm: 3.25 },
            borderRadius: 3.5,
            border: '1px solid #E2E8F0',
            bgcolor: '#FFFFFF',
            boxShadow: '0 4px 20px rgba(15, 23, 42, 0.04)',
          }}
        >
          {/* Icon + Title */}
          <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ mb: 2.25 }}>
            <Box
              sx={{
                width: 52,
                height: 52,
                borderRadius: 3,
                bgcolor: '#FFF7ED',
                border: '1px solid #FFEDD5',
                color: '#FF7900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                '& .MuiSvgIcon-root': { fontSize: 26 },
              }}
            >
              {STEP_ICONS[activeStep.id]}
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                variant="caption"
                sx={{
                  display: 'inline-block',
                  fontWeight: 700,
                  fontSize: '0.68rem',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  color: '#64748B',
                  mb: 0.4,
                }}
              >
                {activeStep.categoryLabel}
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.25, color: '#0F172A' }}>
                {activeStep.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {activeStep.shortDescription}
              </Typography>
            </Box>
          </Stack>

          {/* Detailed "Why we collect this" explanation */}
          <Box
            sx={{
              p: 2,
              mb: 2,
              borderRadius: 2.5,
              bgcolor: '#F8FAFC',
              border: '1px solid #E2E8F0',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: '#334155',
                mb: 1.1,
              }}
            >
              Why we collect this
            </Typography>
            <Stack spacing={1}>
              {activeStep.whyReasons.map((reason, idx) => (
                <Stack key={idx} direction="row" spacing={1.1} alignItems="flex-start">
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      bgcolor: '#FF7900',
                      mt: 0.85,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="body2" sx={{ color: '#334155', lineHeight: 1.45 }}>
                    {reason}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Box>

          {/* Prompt Guidance Hint */}
          <Stack
            direction="row"
            spacing={1}
            alignItems="flex-start"
            sx={{
              px: 1.5,
              py: 1.25,
              mb: 2.25,
              borderRadius: 2,
              bgcolor: '#EFF6FF',
              border: '1px solid #DBEAFE',
            }}
          >
            <InfoIcon sx={{ fontSize: 18, color: '#2563EB', mt: 0.15, flexShrink: 0 }} />
            <Typography variant="caption" sx={{ color: '#1E40AF', lineHeight: 1.45, fontWeight: 500 }}>
              {activeStep.getPromptHint(report)}
            </Typography>
          </Stack>

          {/* Waiting for external Android Settings */}
          {isWaitingSettings && (
            <Alert
              severity="info"
              sx={{ mb: 2, borderRadius: 2 }}
              action={
                <Button
                  size="small"
                  color="inherit"
                  onClick={() => void handleManualCheckSettings(activeStep)}
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                >
                  Check Now
                </Button>
              }
            >
              Complete the toggle in Android Settings, then return here to continue.
            </Alert>
          )}

          {/* Inline failure alert (only shown after user denied or returned without enabling) */}
          {didFailThisStep && (
            <Alert
              severity="warning"
              sx={{ mb: 2, borderRadius: 2 }}
              action={
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
                  onClick={() => {
                    setAwaitingSettingsFor(activeStep.id);
                    void openDeviceAppSettings();
                  }}
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                >
                  App Settings
                </Button>
              }
            >
              {activeStep.getFailureMessage(report)}
            </Alert>
          )}

          {/* Restricted Settings Guide when Lock-Screen step failed */}
          {isLockscreenStep && didFailThisStep && (
            <Box sx={{ mb: 2 }}>
              <Button
                size="small"
                variant="text"
                color="warning"
                startIcon={<InfoIcon fontSize="small" />}
                onClick={() => setOverlayInfoOpen((v) => !v)}
                sx={{ px: 0, fontWeight: 700 }}
              >
                {overlayInfoOpen
                  ? 'Hide Restricted Settings Guide'
                  : 'Greyed out? See Restricted Settings Guide'}
              </Button>
              <Collapse in={overlayInfoOpen}>
                <RestrictedSettingsGuide />
              </Collapse>
            </Box>
          )}

          {/* Primary & Secondary Actions */}
          <Stack spacing={1.25}>
            <Button
              fullWidth
              size="large"
              variant="contained"
              disabled={isBusy && !isWaitingSettings}
              onClick={() => void handleRequestStep(activeStep)}
              startIcon={
                isBusy && !isWaitingSettings ? (
                  <CircularProgress size={18} color="inherit" />
                ) : undefined
              }
              sx={{ minHeight: 48, fontSize: '0.95rem', fontWeight: 800, borderRadius: 2.5 }}
            >
              {isWaitingSettings
                ? 'Re-open Settings'
                : didFailThisStep
                  ? 'Try Again'
                  : activeStep.getActionLabel(report)}
            </Button>

            {isLockscreenStep && report.fullScreenIntent !== undefined && (
              <Button
                fullWidth
                size="medium"
                variant="outlined"
                onClick={() =>
                  void handleRequestStep(activeStep, () => requestNativeOverlayPermission())
                }
                sx={{ borderRadius: 2.5, fontWeight: 700 }}
              >
                Or Enable Display Over Other Apps
              </Button>
            )}

            <Stack
              direction="row"
              alignItems="center"
              justifyContent={hasAnyFailure ? 'space-between' : 'center'}
              sx={{ pt: 0.5 }}
            >
              <Button
                size="small"
                color="inherit"
                endIcon={<NextIcon sx={{ fontSize: 16 }} />}
                onClick={() => handleSkipStep(activeStep)}
                sx={{ color: '#64748B', fontWeight: 600 }}
              >
                {didFailThisStep ? 'Continue to next' : 'Skip for now'}
              </Button>

              {hasAnyFailure && (
                <Button
                  size="small"
                  color="primary"
                  onClick={() => setViewMode('summary')}
                  sx={{ fontWeight: 700 }}
                >
                  Status ({enabledSteps.length} Enabled · {pendingSteps.length} Pending)
                </Button>
              )}
            </Stack>
          </Stack>
        </Paper>
      </Box>
      </>
    );
  }

  // --- SUMMARY MODE (Shown when any permission failed/was skipped & remains pending) ---
  return (
    <>
      {bgDisclosureDialog}
      <Box sx={{ maxWidth: 520, mx: 'auto', py: { xs: 1.5, sm: 2.5 } }}>
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2.25, sm: 3 },
          borderRadius: 3.5,
          border: '1px solid #E2E8F0',
          bgcolor: '#FFFFFF',
          boxShadow: '0 4px 20px rgba(15, 23, 42, 0.04)',
        }}
      >
        {/* Summary Header */}
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.25 }}>
          <Box
            sx={{
              width: 42,
              height: 42,
              borderRadius: 2.5,
              bgcolor: '#FFF7ED',
              border: '1px solid #FFEDD5',
              color: '#FF7900',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ShieldIcon />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
              Permission Status Overview
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Enable the remaining pending permissions below to unlock deliveries.
            </Typography>
          </Box>
        </Stack>

        {/* Enabled vs Pending Count Pills */}
        <Stack direction="row" spacing={1} sx={{ mb: 2.5, mt: 1.5 }}>
          <Chip
            size="small"
            icon={<GrantedIcon />}
            label={`${enabledSteps.length} Enabled`}
            color="success"
            variant="outlined"
            sx={{ fontWeight: 700, bgcolor: '#F0FDF4' }}
          />
          <Chip
            size="small"
            icon={<PendingIcon />}
            label={`${pendingSteps.length} Pending`}
            color="warning"
            variant="outlined"
            sx={{ fontWeight: 700, bgcolor: '#FFFBEB' }}
          />
        </Stack>

        {/* Pending Section */}
        {pendingSteps.length > 0 && (
          <Box sx={{ mb: 2.5 }}>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: '#B45309',
                mb: 1,
              }}
            >
              Pending — Action Required ({pendingSteps.length})
            </Typography>
            <Stack spacing={1.25}>
              {pendingSteps.map((step) => {
                const isBusy = busyStepId === step.id;
                const isLockscreen = step.id === 'lockscreen_alerts';

                return (
                  <Box key={step.id}>
                    <Box
                      sx={{
                        p: 1.75,
                        borderRadius: 2.5,
                        border: '1px solid #FDE68A',
                        bgcolor: '#FFFBEB',
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1.25}
                        alignItems="flex-start"
                        justifyContent="space-between"
                      >
                        <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ minWidth: 0, flex: 1 }}>
                          <Box sx={{ color: '#D97706', mt: 0.25, flexShrink: 0 }}>
                            {STEP_ICONS[step.id]}
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F172A' }}>
                                {step.title}
                              </Typography>
                              <Chip
                                size="small"
                                label="Pending"
                                sx={{
                                  height: 20,
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  bgcolor: '#FEF3C7',
                                  color: '#92400E',
                                }}
                              />
                            </Stack>
                            <Typography
                              variant="caption"
                              sx={{ display: 'block', color: '#475569', mt: 0.35, lineHeight: 1.4 }}
                            >
                              {step.getFailureMessage(report)}
                            </Typography>
                          </Box>
                        </Stack>

                        <Button
                          size="small"
                          variant="contained"
                          disabled={isBusy}
                          onClick={() => void handleRequestStep(step)}
                          sx={{ flexShrink: 0, whiteSpace: 'nowrap', fontWeight: 700 }}
                        >
                          {isBusy ? 'Checking...' : 'Enable'}
                        </Button>
                      </Stack>

                      {isLockscreen && (
                        <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap">
                          {report.fullScreenIntent !== undefined && (
                            <Button
                              size="small"
                              variant="text"
                              color="warning"
                              onClick={() =>
                                void handleRequestStep(step, () => requestNativeOverlayPermission())
                              }
                              sx={{ px: 0.5, fontSize: '0.72rem', fontWeight: 700 }}
                            >
                              Try Overlay Instead
                            </Button>
                          )}
                          <Button
                            size="small"
                            variant="text"
                            color="warning"
                            startIcon={<InfoIcon sx={{ fontSize: 15 }} />}
                            onClick={() => setOverlayInfoOpen((v) => !v)}
                            sx={{ px: 0.5, fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            Blocked?
                          </Button>
                        </Stack>
                      )}
                    </Box>

                    {isLockscreen && (
                      <Collapse in={overlayInfoOpen}>
                        <RestrictedSettingsGuide />
                      </Collapse>
                    )}
                  </Box>
                );
              })}
            </Stack>
          </Box>
        )}

        {/* Enabled Section */}
        {enabledSteps.length > 0 && (
          <Box sx={{ mb: 2.5 }}>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                fontWeight: 800,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: '#047857',
                mb: 1,
              }}
            >
              Enabled ({enabledSteps.length})
            </Typography>
            <Stack spacing={0.85}>
              {enabledSteps.map((step) => (
                <Box
                  key={step.id}
                  sx={{
                    px: 1.5,
                    py: 1.15,
                    borderRadius: 2,
                    border: '1px solid #A7F3D0',
                    bgcolor: '#F0FDF4',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.25,
                  }}
                >
                  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                    <GrantedIcon fontSize="small" sx={{ color: '#059669', flexShrink: 0 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F172A' }}>
                        {step.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {step.shortDescription}
                      </Typography>
                    </Box>
                  </Stack>
                  <Chip
                    size="small"
                    label="Enabled"
                    color="success"
                    sx={{ fontWeight: 700, height: 22, fontSize: '0.68rem', flexShrink: 0 }}
                  />
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Footer Actions */}
        <Stack spacing={1}>
          {pendingSteps.length > 0 && (
            <Button
              fullWidth
              variant="contained"
              size="large"
              onClick={handleResumeWizard}
              sx={{ fontWeight: 800, borderRadius: 2.5 }}
            >
              Guide Me One by One ({pendingSteps.length} Pending)
            </Button>
          )}
          <Button
            fullWidth
            variant="outlined"
            color="inherit"
            startIcon={<RefreshIcon />}
            onClick={() => void onRefreshReport()}
            sx={{ borderRadius: 2.5, borderColor: '#CBD5E1', color: '#334155' }}
          >
            Recheck All Permissions
          </Button>
        </Stack>
      </Paper>
    </Box>
    </>
  );
}

function RestrictedSettingsGuide() {
  return (
    <Box
      sx={{
        mt: 1,
        p: 1.75,
        borderRadius: 2.5,
        bgcolor: '#FFFBEB',
        border: '1px solid #FDE68A',
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#92400E', mb: 0.75 }}>
        Android blocked this permission (&ldquo;Restricted Settings&rdquo;)
      </Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
        When an APK is installed outside Google Play, Android 13+ blocks{' '}
        <strong>Display over other apps</strong> by default. Follow these steps to unlock it:
      </Typography>
      <Stack spacing={0.65} sx={{ mb: 1.25 }}>
        {[
          'Open App Info for E-Shopy Rider (button below)',
          'Tap the ⋮ three-dot menu in the top-right corner',
          'Tap "Allow restricted settings" and confirm with PIN or fingerprint',
          'Return here and tap Enable / Try Again',
        ].map((step, i) => (
          <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
            <Box
              sx={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                bgcolor: '#F59E0B',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: 11,
                fontWeight: 700,
                mt: 0.1,
              }}
            >
              {i + 1}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {step}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Button
        size="small"
        variant="outlined"
        color="warning"
        startIcon={<OpenInNewIcon fontSize="small" />}
        onClick={() => void openDeviceAppSettings()}
        fullWidth
      >
        Open App Info (Settings)
      </Button>
    </Box>
  );
}
