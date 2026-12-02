import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Grid,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  AccountBalanceWallet as WalletIcon,
  CheckCircle as TripIcon,
  CurrencyRupee as RupeeIcon,
  Star as StarIcon,
} from '@mui/icons-material';
import type { DeliveryEarningsSummary } from '@ornate/types';
import api from '../api/client';

const formatRupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EarningsPage() {
  const { data, isLoading } = useQuery<DeliveryEarningsSummary>({
    queryKey: ['delivery-earnings'],
    queryFn: async () => {
      const resp = await api.get('/delivery/earnings');
      return resp.data.data;
    },
  });

  if (isLoading) {
    return (
      <Box sx={{ py: 10, textAlign: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h5" sx={{ fontSize: '1.22rem', mb: 0.25 }}>
        Earnings &amp; COD Ledger
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.75, fontSize: '0.78rem' }}>
        Track trip payouts, incentives, and cash-on-delivery balance to settle
      </Typography>

      {(data?.cashInHandPaise ?? 0) > 0 && (
        <Alert severity="warning" icon={<WalletIcon />} sx={{ mb: 1.75, borderRadius: 2.5, py: 0.4 }}>
          <strong className="tnum">Cash in Hand (COD): {formatRupees(data!.cashInHandPaise)}</strong> — Deposit collected COD cash at your E-Shopy hub or request admin settlement.
        </Alert>
      )}

      <Grid container spacing={1.25} sx={{ mb: 2 }}>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{ p: 1.65, border: '1px solid #E2E8F0', borderLeft: '3px solid #10B981', borderRadius: 2.5 }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.67rem' }}>
              TODAY
            </Typography>
            <Typography variant="h6" className="tnum" sx={{ fontWeight: 800, color: '#059669', mt: 0.35, fontSize: '1.1rem' }}>
              {formatRupees(data?.todayEarningsPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper
            elevation={0}
            sx={{ p: 1.65, border: '1px solid #E2E8F0', borderLeft: '3px solid #FF7900', borderRadius: 2.5 }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.67rem' }}>
              LAST 7 DAYS
            </Typography>
            <Typography variant="h6" className="tnum" sx={{ fontWeight: 800, color: '#EA580C', mt: 0.35, fontSize: '1.1rem' }}>
              {formatRupees(data?.weekEarningsPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 1.65, border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.67rem' }}>
              LIFETIME EARNINGS
            </Typography>
            <Typography variant="h6" className="tnum" sx={{ fontWeight: 800, mt: 0.35, fontSize: '1.1rem', color: '#0F172A' }}>
              {formatRupees(data?.totalEarningsPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 1.65, border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.67rem' }}>
              TRIPS / RATING
            </Typography>
            <Stack direction="row" spacing={0.85} alignItems="center" sx={{ mt: 0.35 }}>
              <Typography variant="h6" className="tnum" sx={{ fontWeight: 800, fontSize: '1.1rem', color: '#0F172A' }}>
                {data?.completedTrips ?? 0}
              </Typography>
              <Chip
                size="small"
                className="tnum"
                icon={<StarIcon sx={{ fontSize: '13px !important', color: '#F59E0B' }} />}
                label={(data?.rating ?? 5.0).toFixed(1)}
                sx={{ fontWeight: 800, height: 21, fontSize: '0.7rem' }}
              />
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      <Typography variant="subtitle1" sx={{ mb: 1.15, fontWeight: 800, fontSize: '0.94rem' }}>
        Completed Trips
      </Typography>

      <Stack spacing={1.1}>
        {(!data?.recentTrips || data.recentTrips.length === 0) ? (
          <Paper elevation={0} sx={{ p: 4, textAlign: 'center', border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
            <RupeeIcon sx={{ fontSize: 38, color: '#94A3B8', mb: 0.75 }} />
            <Typography variant="body2" color="text.secondary">
              Complete your first delivery to see itemized trip payouts here.
            </Typography>
          </Paper>
        ) : (
          data.recentTrips.map((trip) => (
            <Paper
              key={trip.id}
              elevation={0}
              sx={{ p: 1.6, border: '1px solid #E2E8F0', borderRadius: 2.5 }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Stack direction="row" spacing={1.1} alignItems="center" sx={{ minWidth: 0 }}>
                  <TripIcon sx={{ color: '#059669', fontSize: 20, flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" className="tnum" sx={{ fontWeight: 800, color: '#0F172A' }}>
                      Order #{trip.orderNumber}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontSize: '0.73rem' }}>
                      {trip.dropCity} •{' '}
                      {trip.deliveredAt ? new Date(trip.deliveredAt).toLocaleString('en-IN') : ''}
                    </Typography>
                  </Box>
                </Stack>
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography variant="subtitle2" className="tnum" sx={{ fontWeight: 800, color: '#047857' }}>
                    +{formatRupees(trip.payoutPaise + (trip.tipPaise || 0))}
                  </Typography>
                  {trip.codCollectedPaise > 0 && (
                    <Typography variant="caption" className="tnum" sx={{ color: '#B45309', display: 'block', fontWeight: 700, fontSize: '0.7rem' }}>
                      COD {formatRupees(trip.codCollectedPaise)}
                    </Typography>
                  )}
                </Box>
              </Stack>
            </Paper>
          ))
        )}
      </Stack>
    </Box>
  );
}
