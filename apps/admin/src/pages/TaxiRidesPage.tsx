import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  LocalTaxi as TaxiIcon,
  PersonAdd as AssignIcon,
  Refresh as RefreshIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import api from '../api/client';

const formatInr = (paise?: number) => `₹${((paise || 0) / 100).toFixed(0)}`;

const STATUS_COLOR: Record<string, 'default' | 'warning' | 'info' | 'success' | 'error' | 'primary'> = {
  payment_pending: 'default',
  searching_driver: 'warning',
  driver_assigned: 'info',
  driver_accepted: 'primary',
  arrived_pickup: 'primary',
  in_progress: 'info',
  completed: 'success',
  cancelled: 'error',
};

export default function TaxiRidesPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [assignModal, setAssignModal] = useState<{ open: boolean; ride: any | null }>({ open: false, ride: null });
  const [selectedDriverId, setSelectedDriverId] = useState('');

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-taxi-rides', statusFilter, vehicleFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (vehicleFilter !== 'all') params.set('vehicleType', vehicleFilter);
      if (search.trim()) params.set('search', search.trim());
      const resp = await api.get(`/admin/taxi/rides?${params.toString()}`);
      return resp.data?.data;
    },
    refetchInterval: 20_000,
  });

  const { data: driversData } = useQuery({
    queryKey: ['admin-taxi-drivers'],
    queryFn: async () => {
      const resp = await api.get('/admin/taxi/drivers');
      return resp.data?.data?.items || [];
    },
    enabled: assignModal.open,
  });

  const assignMutation = useMutation({
    mutationFn: async ({ rideId, partnerId }: { rideId: string; partnerId: string }) => {
      const resp = await api.post(`/admin/taxi/rides/${rideId}/assign`, { partnerId });
      return resp.data;
    },
    onSuccess: (res) => {
      setBanner({ severity: 'success', text: res?.message || 'Driver assigned.' });
      setAssignModal({ open: false, ride: null });
      setSelectedDriverId('');
      queryClient.invalidateQueries({ queryKey: ['admin-taxi-rides'] });
    },
    onError: (err: any) => {
      setBanner({
        severity: 'error',
        text: err?.response?.data?.error?.message || 'Failed to assign driver.',
      });
    },
  });

  const items: any[] = data?.items || [];
  const summary = data?.summary || {
    total: 0,
    searching: 0,
    active: 0,
    completed: 0,
    cancelled: 0,
    totalRevenuePaise: 0,
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <TaxiIcon sx={{ color: '#FF8509', fontSize: 28 }} />
            <Typography variant="h4" fontWeight={900}>
              ODOO Taxi Rides
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
            Monitor live passenger rides, prepaid Razorpay revenue, and manually assign drivers.
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={isFetching ? <CircularProgress size={16} /> : <RefreshIcon />}
          onClick={() => void refetch()}
          sx={{ fontWeight: 700 }}
        >
          Refresh
        </Button>
      </Stack>

      {banner && (
        <Alert severity={banner.severity} onClose={() => setBanner(null)} sx={{ mb: 2.5, borderRadius: 2 }}>
          {banner.text}
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        {[
          { label: 'Total Rides', value: summary.total, color: '#0f172a' },
          { label: 'Searching Driver', value: summary.searching, color: '#d97706' },
          { label: 'Active Trips', value: summary.active, color: '#2563eb' },
          { label: 'Completed', value: summary.completed, color: '#16a34a' },
          { label: 'Prepaid Revenue', value: formatInr(summary.totalRevenuePaise), color: '#ea580c' },
        ].map((kpi) => (
          <Grid item xs={6} sm={4} md={2.4} key={kpi.label}>
            <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                {kpi.label}
              </Typography>
              <Typography variant="h5" fontWeight={900} sx={{ color: kpi.color, mt: 0.5 }}>
                {kpi.value}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 2.5, mb: 2.5 }}>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={5}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search ride code, passenger, driver, plate..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={6} sm={3.5}>
            <TextField
              select
              fullWidth
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <MenuItem value="all">All Statuses</MenuItem>
              <MenuItem value="payment_pending">Payment Pending</MenuItem>
              <MenuItem value="searching_driver">Searching Driver</MenuItem>
              <MenuItem value="driver_assigned">Driver Assigned</MenuItem>
              <MenuItem value="driver_accepted">Driver Accepted</MenuItem>
              <MenuItem value="arrived_pickup">Arrived Pickup</MenuItem>
              <MenuItem value="in_progress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={6} sm={3.5}>
            <TextField
              select
              fullWidth
              size="small"
              label="Vehicle"
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
            >
              <MenuItem value="all">All Vehicles</MenuItem>
              <MenuItem value="auto">Auto</MenuItem>
              <MenuItem value="hatchback">Mini (Hatchback)</MenuItem>
              <MenuItem value="sedan">Prime Sedan</MenuItem>
              <MenuItem value="suv">Prime SUV</MenuItem>
              <MenuItem value="luxury">Executive Luxury</MenuItem>
            </TextField>
          </Grid>
        </Grid>
      </Paper>

      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: '#f8fafc' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 800 }}>Ride Code</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Passenger</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Vehicle</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Route</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Fare</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Driver</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>Status</TableCell>
              <TableCell align="right" sx={{ fontWeight: 800 }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 6 }}>
                  <CircularProgress size={28} />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                  No taxi rides found.
                </TableCell>
              </TableRow>
            ) : (
              items.map((ride) => (
                <TableRow key={ride.id || ride._id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={800}>{ride.rideCode}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {ride.distanceKm} km · {ride.paymentStatus?.toUpperCase()}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>{ride.customerName}</Typography>
                    <Typography variant="caption" color="text.secondary">{ride.customerPhone}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={ride.vehicleLabel || ride.vehicleType} sx={{ fontWeight: 700 }} />
                  </TableCell>
                  <TableCell sx={{ maxWidth: 260 }}>
                    <Typography variant="caption" display="block" noWrap>
                      <strong>From:</strong> {ride.pickupLocation?.line1}
                    </Typography>
                    <Typography variant="caption" display="block" noWrap color="text.secondary">
                      <strong>To:</strong> {ride.dropLocation?.line1}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={800}>
                      {formatInr(ride.pricing?.grandTotalPaise)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {ride.driverDetails?.name ? (
                      <>
                        <Typography variant="body2" fontWeight={700}>{ride.driverDetails.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {ride.driverDetails.partnerId} · {ride.driverDetails.vehicleNumber}
                        </Typography>
                      </>
                    ) : (
                      <Typography variant="caption" color="text.secondary">Unassigned</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={STATUS_COLOR[ride.status] || 'default'}
                      label={String(ride.status || '').replace(/_/g, ' ')}
                      sx={{ fontWeight: 800, textTransform: 'capitalize' }}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {!['completed', 'cancelled'].includes(ride.status) && (
                      <Tooltip title="Assign Driver">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => {
                            setSelectedDriverId(ride.driverDetails?.partnerId || '');
                            setAssignModal({ open: true, ride });
                          }}
                        >
                          <AssignIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog
        open={assignModal.open}
        onClose={() => setAssignModal({ open: false, ride: null })}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          Assign Driver — {assignModal.ride?.rideCode}
        </DialogTitle>
        <DialogContent dividers>
          <TextField
            select
            fullWidth
            size="small"
            label="Select Active Taxi Partner"
            value={selectedDriverId}
            onChange={(e) => setSelectedDriverId(e.target.value)}
            sx={{ mt: 1 }}
          >
            {(driversData || []).map((d: any) => (
              <MenuItem key={d.partnerId} value={d.partnerId}>
                {d.name} ({d.partnerId}) · {d.vehicleType} · {d.vehicleNumber} · {d.availabilityStatus || 'offline'}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignModal({ open: false, ride: null })}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!selectedDriverId || assignMutation.isPending}
            onClick={() =>
              assignModal.ride &&
              assignMutation.mutate({
                rideId: assignModal.ride.id || assignModal.ride._id,
                partnerId: selectedDriverId,
              })
            }
            sx={{ bgcolor: '#FF8509', '&:hover': { bgcolor: '#E67300' }, fontWeight: 800 }}
          >
            {assignMutation.isPending ? 'Assigning...' : 'Assign Driver'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
