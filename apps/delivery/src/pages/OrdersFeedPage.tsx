import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowIcon,
  Check as AcceptIcon,
  Close as RejectIcon,
  DirectionsBike as BikeIcon,
  LocalShipping as ShippingIcon,
  Lock as LockIcon,
  Place as PlaceIcon,
  Refresh as RefreshIcon,
  Storefront as StoreIcon,
} from '@mui/icons-material';
import type { AvailableDeliveryOrder, DeliveryAssignment, DeliveryAssignmentStatus } from '@ornate/types';
import api from '../api/client';
import { useDeliveryAuthStore } from '../store/auth.store';
import { useDeliveryAppReleaseStore } from '../store/appRelease.store';
import type { GeolocationSyncState } from '../hooks/useGeolocationSync';
import DispatchRadarSearch from '../components/common/DispatchRadarSearch';
import {
  formatDestinationZone,
  formatRupeesFromPaise,
  formatStopAddress,
  isAssignmentDropUnlocked,
} from '../utils/navigation';
import { playConfirmationChime, stopOrderBellAlert } from '../utils/orderAlertAudio';

const STATUS_DISPLAY: Record<DeliveryAssignmentStatus, string> = {
  assigned: 'New Assignment — Accept or Decline',
  accepted: 'Head to Pickup Store',
  arrived_pickup: 'Arrived at Store — Confirm Pickup',
  picked_up: 'Picked Up — Ready for Delivery',
  in_transit: 'On the Way to Customer',
  arrived_customer: 'At Customer Door — Verify OTP',
  delivered: 'Delivered',
  failed: 'Delivery Issue Reported',
  cancelled: 'Cancelled',
};

export default function OrdersFeedPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { partner, updatePartnerProfile } = useDeliveryAuthStore();
  const otaWebVersion = useDeliveryAppReleaseStore((s) => s.otaState.activeWebVersion);
  const outletCtx = useOutletContext<{
    geo?: GeolocationSyncState;
    isKycVerified?: boolean;
  } | null>();

  const [tab, setTab] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [claimingOrderId, setClaimingOrderId] = useState<string | null>(null);

  const isKycVerified = outletCtx?.isKycVerified ?? partner?.kycStatus === 'verified';
  const isGpsReady = outletCtx?.geo?.isGpsReady ?? false;
  const isDutyOnline =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';
  const canClaimOrAccept = isKycVerified && isDutyOnline && isGpsReady;

  const {
    data: availableOrders = [],
    isLoading: isLoadingAvailable,
    refetch: refetchAvailable,
  } = useQuery<AvailableDeliveryOrder[]>({
    queryKey: ['delivery-available-orders'],
    queryFn: async () => {
      const resp = await api.get('/delivery/orders/available');
      return resp.data?.data?.items || [];
    },
    refetchInterval: 15_000,
    placeholderData: (prev) => prev,
  });

  const {
    data: activeAssignments = [],
    refetch: refetchActive,
  } = useQuery<DeliveryAssignment[]>({
    queryKey: ['delivery-active-assignments'],
    queryFn: async () => {
      const resp = await api.get('/delivery/assignments?scope=active');
      return resp.data?.data?.items || [];
    },
    refetchInterval: 5_000,
    placeholderData: (prev) => prev,
  });

  const { data: historyAssignments = [], isLoading: isLoadingHistory } = useQuery<DeliveryAssignment[]>({
    queryKey: ['delivery-history-assignments'],
    queryFn: async () => {
      const resp = await api.get('/delivery/assignments?scope=history');
      return resp.data?.data?.items || [];
    },
    enabled: tab === 2,
    placeholderData: (prev) => prev,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['delivery-me'] });
    queryClient.invalidateQueries({ queryKey: ['delivery-available-orders'] });
    queryClient.invalidateQueries({ queryKey: ['delivery-active-assignments'] });
    queryClient.invalidateQueries({ queryKey: ['delivery-history-assignments'] });
  };

  const claimMutation = useMutation({
    mutationFn: async (orderId: string) => {
      setClaimingOrderId(orderId);
      const resp = await api.post(`/delivery/orders/${orderId}/claim`);
      return resp.data?.data as DeliveryAssignment;
    },
    onSuccess: (assignment) => {
      setClaimingOrderId(null);
      setActionError(null);
      updatePartnerProfile({ availabilityStatus: 'on_delivery' });
      playConfirmationChime();
      invalidateAll();
      navigate(`/deliveries/${assignment.id}`);
    },
    onError: (err: unknown) => {
      setClaimingOrderId(null);
      const axiosErr = err as {
        code?: string;
        response?: { data?: { error?: { message?: string } } };
      };
      const serverMsg = axiosErr.response?.data?.error?.message;
      const msg =
        serverMsg ||
        (axiosErr.code === 'ECONNABORTED'
          ? 'Network timed out while claiming order. Refreshing active tasks to verify...'
          : 'Could not claim order.');
      setActionError(msg);
      invalidateAll();
      refetchActive();
    },
  });

  const acceptMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      stopOrderBellAlert();
      const resp = await api.post(`/delivery/assignments/${assignmentId}/accept`);
      return resp.data?.data as DeliveryAssignment;
    },
    onSuccess: (assignment) => {
      setActionError(null);
      stopOrderBellAlert();
      updatePartnerProfile({ availabilityStatus: 'on_delivery' });
      playConfirmationChime();
      invalidateAll();
      navigate(`/deliveries/${assignment.id}`);
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setActionError(axiosErr.response?.data?.error?.message || 'Could not accept assignment.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (assignmentId: string) => {
      stopOrderBellAlert();
      await api.post(`/delivery/assignments/${assignmentId}/reject`, {
        reason: 'Declined by delivery partner',
      });
    },
    onSuccess: () => {
      setActionError(null);
      stopOrderBellAlert();
      invalidateAll();
    },
  });

  const refreshAll = () => {
    refetchAvailable();
    refetchActive();
  };

  const ongoingTrip = activeAssignments.find((a) => a.status !== 'assigned');
  const pendingAssignedTrip = activeAssignments.find((a) => a.status === 'assigned');
  const bannerTrip = ongoingTrip || pendingAssignedTrip || null;
  const hasActiveTrip = activeAssignments.length > 0;
  const hasOngoingTrip = Boolean(ongoingTrip);

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Box>
          <Stack direction="row" alignItems="center" spacing={0.85} flexWrap="wrap">
            <Typography variant="h5" sx={{ fontSize: '1.22rem' }}>
              Delivery Dispatch
            </Typography>
            {otaWebVersion && (
              <Chip
                size="small"
                label={`v${otaWebVersion}`}
                sx={{
                  height: 20,
                  fontWeight: 700,
                  fontSize: '0.66rem',
                  bgcolor: '#F1F5F9',
                  color: '#64748B',
                  border: '1px solid #E2E8F0',
                }}
              />
            )}
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.77rem' }}>
            Claim available deliveries or manage assigned pickups
          </Typography>
        </Box>
        <IconButton
          size="small"
          onClick={refreshAll}
          aria-label="Refresh orders"
          sx={{ width: 34, height: 34, bgcolor: '#FFFFFF', border: '1px solid #E2E8F0', flexShrink: 0 }}
        >
          <RefreshIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Active Trip Banner on Starting Page */}
      {bannerTrip && (
        <Paper
          elevation={0}
          sx={{
            p: 1.5,
            mb: 1.5,
            borderRadius: 2.5,
            bgcolor: '#0F172A',
            color: '#FFFFFF',
            border: '1px solid #1E293B',
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'stretch', sm: 'center' }}
            spacing={1.25}
          >
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={0.85} alignItems="center" sx={{ mb: 0.2 }}>
                <Box
                  sx={{
                    width: 7.5,
                    height: 7.5,
                    borderRadius: '50%',
                    bgcolor: bannerTrip.status === 'assigned' ? '#F59E0B' : '#10B981',
                    flexShrink: 0,
                  }}
                />
                <Typography
                  variant="caption"
                  className="tnum"
                  sx={{ fontWeight: 800, color: '#FDBA74', fontSize: '0.69rem', letterSpacing: '0.04em' }}
                >
                  {bannerTrip.status === 'assigned' ? 'PENDING ASSIGNMENT' : 'ACTIVE TRIP IN PROGRESS'} • #
                  {bannerTrip.orderNumber}
                </Typography>
              </Stack>
              <Typography variant="subtitle2" noWrap sx={{ color: '#FFFFFF', fontWeight: 800, fontSize: '0.92rem' }}>
                {STATUS_DISPLAY[bannerTrip.status]}
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: '#CBD5E1', display: 'block', fontSize: '0.75rem' }}>
                {isAssignmentDropUnlocked(bannerTrip)
                  ? `Deliver to ${bannerTrip.dropLocation.name} (${bannerTrip.dropLocation.city})`
                  : `Pickup: ${bannerTrip.pickupLocation.name} (${bannerTrip.pickupLocation.city})`}
              </Typography>
            </Box>

            <Button
              variant="contained"
              size="small"
              endIcon={<ArrowIcon sx={{ fontSize: 16 }} />}
              onClick={() =>
                navigate(
                  bannerTrip.status === 'assigned'
                    ? `/incoming-order/${bannerTrip.id}`
                    : `/deliveries/${bannerTrip.id}`,
                )
              }
              sx={{ flexShrink: 0, fontWeight: 800, minHeight: 36 }}
            >
              {bannerTrip.status === 'assigned' ? 'Review Order' : 'Open Active Trip'}
            </Button>
          </Stack>
        </Paper>
      )}

      {!canClaimOrAccept && (
        <Alert
          severity="info"
          action={
            isKycVerified && !isGpsReady ? (
              <Button size="small" color="inherit" onClick={() => outletCtx?.geo?.pingNow()}>
                Enable GPS
              </Button>
            ) : undefined
          }
          sx={{ mb: 1.5, borderRadius: 2.5, py: 0.35, fontSize: '0.79rem' }}
        >
          {!isKycVerified
            ? 'Complete KYC verification in Profile before claiming or accepting orders.'
            : !isGpsReady
              ? 'Live GPS is off. Enable location access to update pickups and claim orders.'
              : 'You are currently Offline. Switch Online in the top bar to claim orders.'}
        </Alert>
      )}

      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)} sx={{ mb: 1.5, borderRadius: 2.5 }}>
          {actionError}
        </Alert>
      )}

      <Paper elevation={0} sx={{ mb: 1.5, border: '1px solid #E2E8F0', borderRadius: 2.5, overflow: 'hidden' }}>
        <Tabs
          value={tab}
          onChange={(_e, val) => setTab(val)}
          variant="fullWidth"
          textColor="primary"
          indicatorColor="primary"
          sx={{ minHeight: 42, '& .MuiTab-root': { minHeight: 42, py: 0.75, fontSize: '0.8rem', fontWeight: 700 } }}
        >
          <Tab label={`Available (${availableOrders.length})`} className="tnum" />
          <Tab label={`My Tasks (${activeAssignments.length})`} className="tnum" />
          <Tab label="History" />
        </Tabs>
      </Paper>

      {/* TAB 0: AVAILABLE POOL */}
      {tab === 0 && (
        <Stack spacing={1.25}>
          {isLoadingAvailable ? (
            <Box sx={{ py: 8, textAlign: 'center' }}>
              <CircularProgress />
            </Box>
          ) : availableOrders.length === 0 ? (
            <Paper elevation={0} sx={{ p: 4, textAlign: 'center', border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
              <ShippingIcon sx={{ fontSize: 40, color: '#94A3B8', mb: 1 }} />
              <Typography variant="subtitle1" sx={{ mb: 0.5 }}>
                No unassigned orders ready right now
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Stay online — new seller-packed orders will appear here automatically.
              </Typography>
            </Paper>
          ) : (
            availableOrders.map((order) => (
              <Paper
                key={order.id}
                elevation={0}
                sx={{ p: 1.65, border: '1px solid #E2E8F0', borderRadius: 2.5 }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.15 }}>
                  <Stack direction="row" spacing={0.85} alignItems="center">
                    <Typography className="tnum" sx={{ fontWeight: 800, fontSize: '0.96rem', color: '#0F172A' }}>
                      #{order.orderNumber}
                    </Typography>
                    <Chip
                      size="small"
                      label={order.isCod ? `COD ${formatRupeesFromPaise(order.codAmountPaise)}` : 'PREPAID'}
                      className="tnum"
                      sx={{
                        height: 22,
                        fontWeight: 800,
                        fontSize: '0.67rem',
                        bgcolor: order.isCod ? '#FEF3C7' : '#ECFDF5',
                        color: order.isCod ? '#B45309' : '#047857',
                      }}
                    />
                  </Stack>
                  <Chip
                    size="small"
                    label={`Earn ${formatRupeesFromPaise(order.estimatedPayoutPaise)}`}
                    className="tnum"
                    sx={{
                      height: 24,
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      bgcolor: '#FFF7ED',
                      color: '#C2410C',
                      border: '1px solid #FED7AA',
                    }}
                  />
                </Stack>

                <Stack spacing={1} sx={{ mb: 1.35 }}>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                    <StoreIcon sx={{ fontSize: 17, color: '#EA580C', mt: 0.2, flexShrink: 0 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.68rem', display: 'block' }}>
                        PICKUP • {order.estimatedDistanceKm ? `${order.estimatedDistanceKm} km away` : 'Seller Hub'}
                      </Typography>
                      <Typography sx={{ fontWeight: 800, fontSize: '0.96rem', color: '#0F172A', lineHeight: 1.22, my: 0.15 }}>
                        {order.pickupLocation.name}
                      </Typography>
                      <Typography sx={{ fontSize: '0.78rem', lineHeight: 1.35, color: '#475569' }}>
                        {formatStopAddress(order.pickupLocation)}
                      </Typography>
                    </Box>
                  </Box>

                  <Box
                    sx={{
                      px: 1.15,
                      py: 0.9,
                      borderRadius: 2,
                      bgcolor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      gap: 1,
                      alignItems: 'flex-start',
                    }}
                  >
                    <LockIcon sx={{ fontSize: 15, color: '#64748B', mt: 0.2, flexShrink: 0 }} />
                    <Box>
                      <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.67rem', color: '#64748B', textTransform: 'uppercase', display: 'block' }}>
                        Destination • {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                      </Typography>
                      <Typography sx={{ fontWeight: 800, fontSize: '0.84rem', color: '#0F172A', lineHeight: 1.25 }}>
                        {formatDestinationZone(order.dropLocation, order.dropAreaLabel)}
                      </Typography>
                      <Typography variant="caption" sx={{ fontSize: '0.72rem', color: '#64748B' }}>
                        Customer address unlocks after pickup confirmation
                      </Typography>
                    </Box>
                  </Box>
                </Stack>

                <Button
                  fullWidth
                  variant="contained"
                  disabled={!canClaimOrAccept || hasActiveTrip || claimMutation.isPending}
                  onClick={() => claimMutation.mutate(order.id)}
                  startIcon={
                    claimingOrderId === order.id ? (
                      <CircularProgress size={16} color="inherit" />
                    ) : (
                      <BikeIcon />
                    )
                  }
                >
                  {hasActiveTrip
                    ? 'Complete Active Trip First'
                    : !canClaimOrAccept
                      ? 'Go Online & Enable GPS to Claim'
                      : claimingOrderId === order.id
                        ? 'Claiming Order...'
                        : 'Claim & Start Delivery'}
                </Button>
              </Paper>
            ))
          )}
        </Stack>
      )}

      {/* TAB 1: ACTIVE / ADMIN-ASSIGNED TASKS */}
      {tab === 1 && (
        <Stack spacing={1.25}>
          {activeAssignments.length === 0 ? (
            <Paper elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
              <DispatchRadarSearch isOnline={isDutyOnline} />
            </Paper>
          ) : (
            activeAssignments.map((task) => (
              <Paper
                key={task.id}
                elevation={0}
                sx={{ p: 1.65, border: '1px solid #E2E8F0', borderRadius: 2.5 }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Box>
                    <Typography className="tnum" sx={{ fontWeight: 800, fontSize: '0.96rem', color: '#0F172A' }}>
                      Order #{task.orderNumber}
                    </Typography>
                    <Typography variant="caption" className="tnum" color="text.secondary" sx={{ fontSize: '0.72rem' }}>
                      {task.assignmentCode} • {task.assignmentMode === 'admin_assigned' ? 'Admin Assigned' : 'Self Claimed'}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={task.status.replace(/_/g, ' ').toUpperCase()}
                    color="primary"
                    sx={{ height: 22, fontWeight: 800, fontSize: '0.67rem' }}
                  />
                </Stack>

                <Divider sx={{ my: 1 }} />

                <Box sx={{ mb: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.66rem', color: '#C2410C', display: 'block' }}>
                    PICKUP FROM STORE
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: '0.94rem', color: '#0F172A', lineHeight: 1.25 }}>
                    {task.pickupLocation.name}
                  </Typography>
                  <Typography sx={{ fontSize: '0.78rem', lineHeight: 1.35, color: '#475569' }}>
                    {task.pickupLocation.line1}, {task.pickupLocation.city} ({task.pickupLocation.pincode})
                  </Typography>
                </Box>

                {isAssignmentDropUnlocked(task) ? (
                  <Box
                    sx={{
                      p: 1,
                      mb: 1.35,
                      borderRadius: 2,
                      bgcolor: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      display: 'flex',
                      gap: 0.75,
                      alignItems: 'flex-start',
                    }}
                  >
                    <PlaceIcon sx={{ fontSize: 16, color: '#059669', mt: 0.15, flexShrink: 0 }} />
                    <Typography sx={{ fontSize: '0.78rem', lineHeight: 1.35, color: '#065F46' }}>
                      <strong>{task.dropLocation.name}</strong> — {task.dropLocation.line1},{' '}
                      {task.dropLocation.city} ({task.dropLocation.pincode})
                    </Typography>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      px: 1.15,
                      py: 0.85,
                      mb: 1.35,
                      borderRadius: 2,
                      bgcolor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      gap: 0.85,
                      alignItems: 'flex-start',
                    }}
                  >
                    <LockIcon sx={{ fontSize: 14, color: '#64748B', mt: 0.2, flexShrink: 0 }} />
                    <Box>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.76rem', color: '#0F172A' }}>
                        Destination: {formatDestinationZone(task.dropLocation, task.dropAreaLabel)}
                      </Typography>
                      <Typography variant="caption" sx={{ fontSize: '0.7rem', color: '#64748B' }}>
                        Customer address unlocks after pickup
                      </Typography>
                    </Box>
                  </Box>
                )}

                {task.status === 'assigned' ? (
                  <Stack direction="row" spacing={1}>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="error"
                      startIcon={<RejectIcon />}
                      disabled={rejectMutation.isPending}
                      onClick={() => rejectMutation.mutate(task.id)}
                    >
                      Decline
                    </Button>
                    <Button
                      fullWidth
                      variant="contained"
                      color="success"
                      startIcon={<AcceptIcon />}
                      disabled={!canClaimOrAccept || hasOngoingTrip || acceptMutation.isPending}
                      onClick={() => acceptMutation.mutate(task.id)}
                    >
                      {hasOngoingTrip ? 'Finish Current Trip First' : 'Accept Job'}
                    </Button>
                  </Stack>
                ) : (
                  <Button
                    fullWidth
                    variant="contained"
                    onClick={() => navigate(`/deliveries/${task.id}`)}
                    startIcon={<BikeIcon />}
                    className="tnum"
                  >
                    Open Live Trip ({formatRupeesFromPaise(task.payoutPaise)})
                  </Button>
                )}
              </Paper>
            ))
          )}
        </Stack>
      )}

      {/* TAB 2: HISTORY */}
      {tab === 2 && (
        <Stack spacing={1.25}>
          {isLoadingHistory ? (
            <Box sx={{ py: 8, textAlign: 'center' }}>
              <CircularProgress />
            </Box>
          ) : historyAssignments.length === 0 ? (
            <Paper elevation={0} sx={{ p: 4, textAlign: 'center', border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
              <Typography variant="body2" color="text.secondary">
                No completed or past deliveries yet.
              </Typography>
            </Paper>
          ) : (
            historyAssignments.map((item) => (
              <Paper
                key={item.id}
                elevation={0}
                sx={{ p: 1.65, border: '1px solid #E2E8F0', borderRadius: 2.5 }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Box>
                    <Typography className="tnum" sx={{ fontWeight: 800, fontSize: '0.9rem', color: '#0F172A' }}>
                      #{item.orderNumber}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.73rem' }}>
                      {item.dropLocation.city} • {new Date(item.updatedAt).toLocaleString('en-IN')}
                    </Typography>
                  </Box>
                  <Stack alignItems="flex-end" spacing={0.4}>
                    <Chip
                      size="small"
                      label={item.status.toUpperCase()}
                      color={item.status === 'delivered' ? 'success' : 'error'}
                      sx={{ height: 20, fontWeight: 800, fontSize: '0.65rem' }}
                    />
                    {item.status === 'delivered' && (
                      <Typography variant="caption" className="tnum" sx={{ fontWeight: 800, color: '#047857' }}>
                        +{formatRupeesFromPaise(item.payoutPaise + (item.tipPaise || 0))}
                      </Typography>
                    )}
                  </Stack>
                </Stack>
              </Paper>
            ))
          )}
        </Stack>
      )}
    </Box>
  );
}
