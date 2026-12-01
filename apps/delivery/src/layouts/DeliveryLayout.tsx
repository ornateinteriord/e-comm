import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, Link as RouterLink } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Alert,
  AppBar,
  Avatar,
  Badge,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Switch,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  AccountBalanceWallet as EarningsIcon,
  Android as AndroidIcon,
  DirectionsBike as ActiveTripIcon,
  Download as DownloadIcon,
  GpsFixed as GpsIcon,
  GpsOff as GpsOffIcon,
  Inventory2 as OrdersIcon,
  Logout as LogoutIcon,
  Person as ProfileIcon,
  SupportAgent as SupportIcon,
  SystemUpdateAlt as UpdateIcon,
  VerifiedUser as KycIcon,
  WifiOff as OfflineIcon,
} from '@mui/icons-material';
import type { DeliveryAssignment, DeliveryPartnerProfile } from '@ornate/types';
import api from '../api/client';
import { useDeliveryAuthStore } from '../store/auth.store';
import { useGeolocationSync } from '../hooks/useGeolocationSync';
import { useAppReleaseUpdater } from '../hooks/useAppReleaseUpdater';
import DeliveryPendingActivationView from '../components/auth/DeliveryPendingActivationView';
import PullToRefreshContainer from '../components/common/PullToRefreshContainer';
import RiderPermissionsGate from '../components/permissions/RiderPermissionsGate';
import AppUpdateDialog from '../components/updates/AppUpdateDialog';
import {
  checkAllNativePermissions,
  consumePendingNativeLaunchRoute,
  isAllNativePermissionsGranted,
  openDeviceLocationSettings,
  requestOrderAlertPermission,
  resolveNextPendingAlert,
  startNativeOrderMonitor,
  stopNativeOrderMonitor,
  stopOrderBellAlert,
  subscribeNativeLaunchRoute,
  type NativePermissionsReport,
} from '../utils/orderAlertAudio';

const DRAWER_WIDTH = 250;

const NAV_ITEMS = [
  { label: 'Orders', path: '/', icon: <OrdersIcon /> },
  { label: 'Active Trip', path: '/active', icon: <ActiveTripIcon /> },
  { label: 'Earnings', path: '/earnings', icon: <EarningsIcon /> },
  { label: 'Profile', path: '/profile', icon: <ProfileIcon /> },
];

export default function DeliveryLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token, refreshToken, partner, isAuthenticated, updatePartnerProfile, clearAuth } = useDeliveryAuthStore();
  const [isTogglingDuty, setIsTogglingDuty] = useState(false);
  const [dutyError, setDutyError] = useState<string | null>(null);
  const [apkInfoDialogOpen, setApkInfoDialogOpen] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [isOnlineNet, setIsOnlineNet] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [permissionsReport, setPermissionsReport] = useState<NativePermissionsReport | null>(null);
  const [permissionsChecked, setPermissionsChecked] = useState(!Capacitor.isNativePlatform());
  const promptedAssignmentIdsRef = useRef<Set<string>>(new Set());

  const isIncomingOrderRoute = location.pathname.startsWith('/incoming-order/');
  const isNative = Capacitor.isNativePlatform();
  const canAutoApplyOta =
    partner?.availabilityStatus !== 'on_delivery' && !isIncomingOrderRoute;
  const updater = useAppReleaseUpdater({ canAutoApplyOta });

  const refreshNativePermissions = useCallback(async () => {
    if (!isNative) {
      setPermissionsChecked(true);
      return;
    }
    const nextReport = await checkAllNativePermissions();
    if (nextReport) {
      setPermissionsReport(nextReport);
    }
    setPermissionsChecked(true);
  }, [isNative]);

  // Keep partner profile (status, kycStatus, cashInHand) synced live from auth-service
  const { data: livePartner } = useQuery<DeliveryPartnerProfile | null>({
    queryKey: ['delivery-me'],
    queryFn: async () => {
      const resp = await api.get('/delivery/me');
      return resp.data?.data || null;
    },
    enabled: isAuthenticated,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (livePartner) {
      updatePartnerProfile(livePartner);
    }
  }, [livePartner, updatePartnerProfile]);

  const {
    data: activeAssignments = [],
    isError: isAssignmentsError,
  } = useQuery<DeliveryAssignment[]>({
    queryKey: ['delivery-active-assignments'],
    queryFn: async () => {
      const resp = await api.get('/delivery/assignments?scope=active');
      return resp.data?.data?.items || [];
    },
    enabled: isAuthenticated && partner?.status === 'active',
    refetchInterval: 5_000,
    placeholderData: (prev) => prev,
  });

  const primaryActiveAssignment = activeAssignments?.[0];
  const geo = useGeolocationSync(primaryActiveAssignment?.id || null);

  const { data: supportSummary } = useQuery<{ unreadCount: number; activeCount: number }>({
    queryKey: ['delivery-support-summary'],
    queryFn: async () => {
      const resp = await api.get('/delivery/support');
      return {
        unreadCount: Number(resp.data?.data?.unreadCount || 0),
        activeCount: Number(resp.data?.data?.activeCount || 0),
      };
    },
    enabled: isAuthenticated,
    refetchInterval: 45_000,
  });

  const handleEnableGps = useCallback(async () => {
    geo.pingNow();
    if (isNative) {
      const report = await checkAllNativePermissions().catch(() => null);
      if (report) {
        setPermissionsReport(report);
        if (!report.gpsEnabled) {
          await openDeviceLocationSettings();
        }
      }
    }
  }, [geo, isNative]);

  const isKycVerified = partner?.kycStatus === 'verified';
  const isFullyVerified =
    partner?.status === 'active' && Boolean(partner?.isActive) && isKycVerified;
  const isOnDuty =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';
  const needsMandatoryPermissions =
    isNative && permissionsReport !== null && !isAllNativePermissionsGranted(permissionsReport);

  useEffect(() => {
    if (!isAuthenticated || partner?.status !== 'active') return;
    requestOrderAlertPermission().catch(() => undefined);
    refreshNativePermissions();

    if (!isNative) return;

    consumePendingNativeLaunchRoute().then((route) => {
      if (route) {
        navigate(route, { replace: true });
      }
    });

    const unsubLaunch = subscribeNativeLaunchRoute((route) => {
      navigate(route);
    });

    const handle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        refreshNativePermissions();
        geo.pingNow();
        queryClient.invalidateQueries({ queryKey: ['delivery-active-assignments'] });
        consumePendingNativeLaunchRoute().then((route) => {
          if (route) {
            navigate(route, { replace: true });
          }
        });
      }
    });

    return () => {
      unsubLaunch();
      handle.then((h) => h.remove()).catch(() => undefined);
    };
  }, [isAuthenticated, partner?.status, isNative, queryClient, navigate, refreshNativePermissions]);

  useEffect(() => {
    if (!isNative) return;
    if (
      !isAuthenticated ||
      !token ||
      partner?.status !== 'active' ||
      !isOnDuty ||
      !permissionsChecked ||
      needsMandatoryPermissions
    ) {
      stopNativeOrderMonitor().catch(() => undefined);
      return;
    }

    const gatewayBase = (import.meta.env.VITE_API_GATEWAY_URL || '').replace(/\/+$/, '');
    const fallbackGateway = (import.meta.env.VITE_API_FALLBACK_URL || '').replace(/\/+$/, '');
    const apiBaseUrl = gatewayBase ? `${gatewayBase}/api/v1` : '';
    const fallbackApiBaseUrl = fallbackGateway ? `${fallbackGateway}/api/v1` : '';
    if (apiBaseUrl || fallbackApiBaseUrl) {
      startNativeOrderMonitor({
        apiBaseUrl,
        fallbackApiBaseUrl,
        authToken: token,
        refreshToken: refreshToken || '',
        partnerId: partner.partnerId,
      }).catch(() => undefined);
    }
  }, [
    isNative,
    isAuthenticated,
    token,
    refreshToken,
    partner?.status,
    partner?.partnerId,
    isOnDuty,
    permissionsChecked,
    needsMandatoryPermissions,
  ]);

  useEffect(() => {
    if (!isAuthenticated || partner?.status !== 'active' || needsMandatoryPermissions) return;
    if (isIncomingOrderRoute) return;

    const nextPending = resolveNextPendingAlert(activeAssignments, promptedAssignmentIdsRef.current);
    if (!nextPending) return;

    promptedAssignmentIdsRef.current.add(nextPending.id);
    navigate(`/incoming-order/${nextPending.id}`);
  }, [activeAssignments, isAuthenticated, partner?.status, needsMandatoryPermissions, isIncomingOrderRoute, navigate]);

  const invalidatePartnerState = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['delivery-me'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery-active-assignments'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery-available-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery-assignment-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery-history-assignments'] }),
      queryClient.invalidateQueries({ queryKey: ['delivery-earnings'] }),
    ]);
  };

  const handlePullRefresh = async () => {
    await Promise.all([invalidatePartnerState(), geo.pingNow(), refreshNativePermissions()]);
  };

  useEffect(() => {
    const onOnline = () => setIsOnlineNet(true);
    const onOffline = () => setIsOnlineNet(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (partner && (partner.status !== 'active' || !partner.isActive)) {
    return <DeliveryPendingActivationView />;
  }

  const canToggleOnline =
    isFullyVerified && geo.isGpsReady && partner?.availabilityStatus !== 'on_delivery';

  const handleToggleDuty = async (checked: boolean) => {
    setDutyError(null);

    if (checked) {
      if (!isKycVerified) {
        setDutyError('Complete KYC document uploads and admin verification before going online.');
        return;
      }
      if (!geo.isGpsReady) {
        const freshCoords = await geo.pingNow();
        if (!freshCoords) {
          setDutyError('Live GPS is required to go online. Enable location services and retry.');
          return;
        }
      }
    }

    setIsTogglingDuty(true);
    try {
      const targetStatus = checked ? 'online' : 'offline';
      const coords = checked ? geo.coords || (await geo.pingNow()) : null;
      if (checked && !coords) {
        setDutyError('GPS fix could not be obtained. Cannot switch online while GPS is off.');
        return;
      }

      const resp = await api.patch('/delivery/me/availability', {
        availabilityStatus: targetStatus,
        lat: coords?.lat,
        lng: coords?.lng,
      });
      if (resp.data?.success && resp.data.data) {
        updatePartnerProfile(resp.data.data);
        if (!checked) {
          await stopNativeOrderMonitor();
        }
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setDutyError(
        axiosErr.response?.data?.error?.message || 'Unable to change duty status right now.',
      );
    } finally {
      setIsTogglingDuty(false);
    }
  };

  const handleDownloadApkClick = async () => {
    if (updater.releaseInfo?.isConfigured) {
      await updater.openDownload();
    } else {
      setApkInfoDialogOpen(true);
    }
  };

  const handleLogout = () => {
    stopOrderBellAlert();
    stopNativeOrderMonitor().catch(() => undefined);
    clearAuth();
    navigate('/login');
  };

  const activeNavIndex = NAV_ITEMS.findIndex((item) =>
    item.path === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(item.path) ||
        (item.path === '/active' && location.pathname.startsWith('/deliveries/')),
  );

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: '#0F172A', color: '#F8FAFC' }}>
      <Toolbar sx={{ px: 3, py: 2 }}>
        <Box
          component="img"
          src="/logo-dark.svg"
          alt="E-Shopy"
          sx={{ height: 32, width: 'auto', maxWidth: 160, objectFit: 'contain' }}
        />
      </Toolbar>

      <Box sx={{ px: 2, py: 1.5, mx: 1.5, my: 1, borderRadius: 2, bgcolor: '#1E293B', border: '1px solid #334155' }}>
        <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 700, letterSpacing: '0.05em' }}>
          DELIVERY PARTNER
        </Typography>
        <Typography noWrap variant="subtitle2" sx={{ color: '#FFFFFF', fontWeight: 800 }}>
          {partner?.name}
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.75 }}>
          <Chip
            label={partner?.partnerId || 'DLV'}
            size="small"
            sx={{ bgcolor: '#FF7900', color: '#fff', fontWeight: 800, fontSize: '0.7rem', height: 20 }}
          />
          <Chip
            label={isKycVerified ? 'KYC VERIFIED' : 'KYC PENDING'}
            size="small"
            sx={{
              bgcolor: isKycVerified ? '#065F46' : '#92400E',
              color: '#fff',
              fontWeight: 800,
              fontSize: '0.65rem',
              height: 20,
            }}
          />
        </Stack>
      </Box>

      <Divider sx={{ borderColor: '#1E293B' }} />

      <List sx={{ px: 1.5, py: 2, flex: 1 }}>
        {NAV_ITEMS.map((item) => {
          const isSelected =
            item.path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.path) ||
                (item.path === '/active' && location.pathname.startsWith('/deliveries/'));
          return (
            <ListItem key={item.path} disablePadding sx={{ mb: 0.75 }}>
              <ListItemButton
                component={RouterLink}
                to={item.path}
                sx={{
                  borderRadius: 2,
                  py: 1.25,
                  bgcolor: isSelected ? '#FF7900' : 'transparent',
                  color: isSelected ? '#FFFFFF' : '#CBD5E1',
                  '&:hover': {
                    bgcolor: isSelected ? '#E85D04' : 'rgba(255,255,255,0.08)',
                    color: '#FFFFFF',
                  },
                }}
              >
                <ListItemIcon sx={{ color: isSelected ? '#FFFFFF' : '#94A3B8', minWidth: 38 }}>
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{ fontWeight: isSelected ? 800 : 600, fontSize: '0.9rem' }}
                />
              </ListItemButton>
            </ListItem>
          );
        })}

        {/* Rider Support & Queries Link */}
        <ListItem disablePadding sx={{ mb: 0.75 }}>
          <ListItemButton
            component={RouterLink}
            to="/support"
            sx={{
              borderRadius: 2,
              py: 1.25,
              bgcolor: location.pathname.startsWith('/support') ? '#FF7900' : 'transparent',
              color: location.pathname.startsWith('/support') ? '#FFFFFF' : '#CBD5E1',
              '&:hover': {
                bgcolor: location.pathname.startsWith('/support') ? '#E85D04' : 'rgba(255,255,255,0.08)',
                color: '#FFFFFF',
              },
            }}
          >
            <ListItemIcon
              sx={{
                color: location.pathname.startsWith('/support') ? '#FFFFFF' : '#94A3B8',
                minWidth: 38,
              }}
            >
              <Badge color="error" badgeContent={supportSummary?.unreadCount || 0} invisible={!supportSummary?.unreadCount}>
                <SupportIcon />
              </Badge>
            </ListItemIcon>
            <ListItemText
              primary="Support & Queries"
              primaryTypographyProps={{
                fontWeight: location.pathname.startsWith('/support') ? 800 : 600,
                fontSize: '0.9rem',
              }}
            />
          </ListItemButton>
        </ListItem>
      </List>

      <Divider sx={{ borderColor: '#1E293B' }} />
      <Box sx={{ p: 2 }}>
        <Button
          fullWidth
          variant="outlined"
          color="inherit"
          startIcon={<LogoutIcon />}
          onClick={handleLogout}
          sx={{ borderColor: '#475569', color: '#E2E8F0' }}
        >
          Sign Out
        </Button>
      </Box>
    </Box>
  );

  const toggleDisabledReason = !isKycVerified
    ? 'Complete & verify KYC before going online'
    : !geo.isGpsReady
      ? 'Enable live GPS first before going online'
      : partner?.availabilityStatus === 'on_delivery'
        ? 'Complete active trip before going offline'
        : '';

  if (isIncomingOrderRoute) {
    return <Outlet context={{ geo, primaryActiveAssignment, isKycVerified, isFullyVerified }} />;
  }

  if (isNative && !permissionsChecked) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#F9FAFB' }}>
      {!isMobile && (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', border: 'none' },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top App Bar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor: '#FFFFFF',
            color: '#111827',
            borderBottom: '1px solid #E5E7EB',
          }}
        >
          <Toolbar sx={{ justifyContent: 'space-between', px: { xs: 1.5, sm: 3 }, minHeight: 62 }}>
            <Stack direction="row" alignItems="center" spacing={1}>
              {isMobile && (
                <Box component="img" src="/logo.svg" alt="E-Shopy" sx={{ height: 28, width: 'auto' }} />
              )}
              {!isMobile && (
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  E-Shopy Delivery Fleet
                </Typography>
              )}
              <Tooltip
                title={
                  geo.permissionError ||
                  (geo.coords ? `GPS: ${geo.coords.lat}, ${geo.coords.lng}` : 'Tap to enable/refresh GPS')
                }
              >
                <Chip
                  size="small"
                  icon={
                    geo.isGpsReady ? (
                      <GpsIcon sx={{ fontSize: '14px !important' }} />
                    ) : (
                      <GpsOffIcon sx={{ fontSize: '14px !important' }} />
                    )
                  }
                  label={
                    geo.gpsStatus === 'checking'
                      ? 'GPS Check...'
                      : geo.isGpsReady
                        ? 'GPS Live'
                        : 'GPS Off'
                  }
                  onClick={handleEnableGps}
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    bgcolor: geo.isGpsReady ? '#EFF6FF' : '#FEF2F2',
                    color: geo.isGpsReady ? '#1D4ED8' : '#B91C1C',
                    border: `1px solid ${geo.isGpsReady ? '#BFDBFE' : '#FECACA'}`,
                  }}
                />
              </Tooltip>
            </Stack>

            {/* Support Shortcut + Duty Toggle — locked unless KYC verified AND GPS is live */}
            <Stack direction="row" alignItems="center" spacing={1}>
              <Tooltip title="Rider Support & Queries">
                <IconButton
                  size="small"
                  onClick={() => navigate('/support')}
                  aria-label="Rider Support"
                  sx={{
                    border: '1px solid #E2E8F0',
                    bgcolor: location.pathname.startsWith('/support') ? '#FFF7ED' : '#F8FAFC',
                    color: location.pathname.startsWith('/support') ? '#FF7900' : '#475569',
                  }}
                >
                  <Badge
                    color="error"
                    badgeContent={supportSummary?.unreadCount || 0}
                    invisible={!supportSummary?.unreadCount}
                  >
                    <SupportIcon fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>

              <Tooltip title={toggleDisabledReason || (isOnDuty ? 'Switch Offline' : 'Go Online')}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.75,
                    px: 1.25,
                    py: 0.25,
                    borderRadius: 999,
                    bgcolor: isOnDuty ? '#ECFDF5' : !isFullyVerified || !geo.isGpsReady ? '#FEF2F2' : '#F1F5F9',
                    border: `1px solid ${
                      isOnDuty ? '#6EE7B7' : !isFullyVerified || !geo.isGpsReady ? '#FECACA' : '#CBD5E1'
                    }`,
                    opacity: !canToggleOnline && !isOnDuty ? 0.75 : 1,
                  }}
                >
                  <Box
                    className={isOnDuty ? 'online-pulse' : undefined}
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: isOnDuty ? '#10B981' : !isFullyVerified || !geo.isGpsReady ? '#EF4444' : '#94A3B8',
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 800,
                      color: isOnDuty ? '#047857' : !isFullyVerified || !geo.isGpsReady ? '#991B1B' : '#475569',
                    }}
                  >
                    {partner?.availabilityStatus === 'on_delivery'
                      ? 'On Trip'
                      : isOnDuty
                        ? 'Online'
                        : !isKycVerified
                          ? 'Verify KYC'
                          : !geo.isGpsReady
                            ? 'GPS Req.'
                            : 'Offline'}
                  </Typography>
                  <Switch
                    size="small"
                    checked={isOnDuty}
                    disabled={
                      isTogglingDuty ||
                      partner?.availabilityStatus === 'on_delivery' ||
                      (!isOnDuty && !canToggleOnline)
                    }
                    onChange={(e) => handleToggleDuty(e.target.checked)}
                    color="success"
                  />
                </Box>
              </Tooltip>

              {!isMobile && (
                <Avatar sx={{ width: 32, height: 32, bgcolor: '#FF7900', fontSize: '0.85rem', fontWeight: 800 }}>
                  {partner?.name?.charAt(0)?.toUpperCase() || 'R'}
                </Avatar>
              )}
            </Stack>
          </Toolbar>
        </AppBar>

        {/* Network Offline Banner */}
        {!isOnlineNet && (
          <Alert severity="warning" icon={<OfflineIcon />} sx={{ borderRadius: 0 }}>
            You are currently offline. Reconnect to accept orders and stream live GPS.
          </Alert>
        )}

        {/* API Connectivity Error Banner */}
        {isOnlineNet && isAssignmentsError && (
          <Alert severity="error" sx={{ borderRadius: 0 }}>
            Cannot reach dispatch server right now. Check Wi-Fi or USB <code>adb reverse tcp:4000</code> and pull down to retry.
          </Alert>
        )}

        {/* Duty Error Banner */}
        {dutyError && (
          <Alert severity="error" onClose={() => setDutyError(null)} sx={{ borderRadius: 0 }}>
            {dutyError}
          </Alert>
        )}

        {/* KYC Verification Gate Banner */}
        {!isKycVerified && (
          <Alert
            severity={partner?.kycStatus === 'rejected' ? 'error' : 'warning'}
            icon={<KycIcon />}
            action={
              <Button
                size="small"
                variant="contained"
                color="warning"
                onClick={() => navigate('/profile')}
                sx={{ whiteSpace: 'nowrap' }}
              >
                {partner?.isKycComplete ? 'View KYC' : 'Upload KYC'}
              </Button>
            }
            sx={{ borderRadius: 0 }}
          >
            {partner?.kycStatus === 'submitted'
              ? 'KYC documents submitted and awaiting admin verification. You can go online once verified.'
              : partner?.kycStatus === 'rejected'
                ? `KYC Rejected: ${partner.kycRejectionReason || 'Please re-upload valid documents.'}`
                : 'KYC Verification Required: Upload your Driving License, Vehicle RC, and Government ID in Profile before going online.'}
          </Alert>
        )}

        {/* GPS Required Gate Banner */}
        {isKycVerified && !geo.isGpsReady && (
          <Alert
            severity="error"
            icon={<GpsOffIcon />}
            action={
              <Button
                size="small"
                variant="contained"
                color="error"
                onClick={handleEnableGps}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Enable GPS
              </Button>
            }
            sx={{ borderRadius: 0 }}
          >
            {geo.permissionError || 'GPS is turned off. Enable live location access to switch Online and receive orders.'}
          </Alert>
        )}

        {/* Web Browser -> Capacitor Android APK Download Banner */}
        {!updater.isNative && (
          <Alert
            severity="info"
            icon={<AndroidIcon />}
            action={
              <Button
                size="small"
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadApkClick}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Download APK
              </Button>
            }
            sx={{ borderRadius: 0 }}
          >
            Use the <strong>E-Shopy Rider Android App</strong> (v{updater.releaseInfo?.versionName || '1.0.5'}) for background GPS &amp; live alerts.
          </Alert>
        )}

        {/* Silent OTA applies automatically when idle (banner only shows briefly while deferred mid-trip) */}
        {updater.isOtaStagedReady && !canAutoApplyOta && (
          <Alert severity="info" icon={<UpdateIcon />} sx={{ borderRadius: 0 }}>
            App update <strong>{updater.otaState.stagedWebVersion || `#${updater.otaState.stagedWebBuild}`}</strong> ready — will apply automatically once your trip finishes.
          </Alert>
        )}

        {/* Native Capacitor -> Optional / Background Download Progress Banner */}
        {updater.hasNativeUpdate && !updater.isForceUpdate && (!updateDismissed || updater.downloadState.status === 'downloading' || updater.downloadState.status === 'ready') && (
          <Alert
            severity={updater.downloadState.status === 'ready' ? 'success' : 'info'}
            icon={<UpdateIcon />}
            onClose={
              updater.downloadState.status === 'downloading'
                ? undefined
                : () => setUpdateDismissed(true)
            }
            action={
              updater.downloadState.status === 'ready' ? (
                <Button
                  size="small"
                  variant="contained"
                  color="success"
                  onClick={() => updater.installDownloadedUpdate()}
                  sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}
                >
                  Install Update
                </Button>
              ) : updater.downloadState.status === 'downloading' ? (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => updater.openUpdateDialog()}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {updater.downloadState.totalBytes > 0 ? `${updater.downloadState.percent}%` : 'Progress'}
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<DownloadIcon />}
                  onClick={() => updater.openUpdateDialog()}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Update v{updater.releaseInfo?.versionName}
                </Button>
              )
            }
            sx={{ borderRadius: 0 }}
          >
            {updater.downloadState.status === 'downloading' ? (
              <>
                Downloading <strong>v{updater.releaseInfo?.versionName}</strong> in background (
                {updater.downloadState.totalBytes > 0
                  ? `${updater.downloadState.percent}%`
                  : 'in progress'}
                )...
              </>
            ) : updater.downloadState.status === 'ready' ? (
              <>
                Update <strong>v{updater.releaseInfo?.versionName}</strong> ready to install!
              </>
            ) : (
              <>
                New app update <strong>v{updater.releaseInfo?.versionName}</strong> is available!
              </>
            )}
          </Alert>
        )}

        {/* Main View with Mobile Pull-to-Refresh & Mandatory Permissions Gate */}
        <Box
          component="main"
          sx={{
            flex: 1,
            p: { xs: 1.5, sm: 3 },
            pb: { xs: 10, md: 4 },
            maxWidth: 960,
            width: '100%',
            mx: 'auto',
          }}
        >
          {needsMandatoryPermissions && permissionsReport ? (
            <RiderPermissionsGate
              report={permissionsReport}
              onRefreshReport={refreshNativePermissions}
            />
          ) : (
            <PullToRefreshContainer onRefresh={handlePullRefresh}>
              <Outlet context={{ geo, primaryActiveAssignment, isKycVerified, isFullyVerified }} />
            </PullToRefreshContainer>
          )}
        </Box>
      </Box>

      {/* Mobile Bottom Navigation */}
      {isMobile && !needsMandatoryPermissions && (
        <Paper
          elevation={0}
          sx={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 1200,
            borderTop: '1px solid #E5E7EB',
            pb: 'env(safe-area-inset-bottom)',
          }}
        >
          <BottomNavigation
            showLabels
            value={activeNavIndex}
            onChange={(_e, idx) => navigate(NAV_ITEMS[idx].path)}
            sx={{
              height: 62,
              '& .Mui-selected': { color: '#FF7900', fontWeight: 800 },
            }}
          >
            {NAV_ITEMS.map((item) => (
              <BottomNavigationAction key={item.path} label={item.label} icon={item.icon} />
            ))}
          </BottomNavigation>
        </Paper>
      )}

      {/* In-App Update Dialog (Optional & Mandatory) */}
      <AppUpdateDialog
        open={updater.isUpdateDialogOpen}
        isForceUpdate={updater.isForceUpdate}
        installedVersion={updater.installedVersion}
        installedBuild={updater.installedBuild}
        releaseInfo={updater.releaseInfo}
        downloadState={updater.downloadState}
        installerNotice={updater.installerNotice}
        onStartDownload={() => void updater.startInAppDownload()}
        onCancelDownload={() => void updater.cancelInAppDownload()}
        onInstallUpdate={() => void updater.installDownloadedUpdate()}
        onManualDownload={() => void updater.openManualDownload()}
        onClose={updater.closeUpdateDialog}
      />

      {/* APK Download Link Not Configured Info Dialog */}
      <Dialog open={apkInfoDialogOpen} onClose={() => setApkInfoDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
          <AndroidIcon sx={{ color: '#10B981' }} />
          Android APK Link Pending
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            The Rider APK link is loaded from the database when the app starts,
            but no APK download URL has been saved yet.
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Once an Admin saves the APK URL in <strong>Admin → Rider APK Link</strong>, clicking Download APK will automatically open that file.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button variant="contained" onClick={() => setApkInfoDialogOpen(false)}>
            Got It
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
