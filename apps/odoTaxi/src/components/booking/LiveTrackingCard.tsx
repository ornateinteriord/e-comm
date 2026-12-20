import React from 'react';
import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { Navigation } from 'lucide-react';
import { RideStatus } from '@/types/booking';

interface LiveTrackingCardProps {
  status: RideStatus;
  etaMins: number;
  onAdvanceStatus: (next: RideStatus) => void;
}

const STEPS: { status: RideStatus; label: string; pct: number }[] = [
  { status: 'searching', label: 'Searching nearby drivers...', pct: 20 },
  { status: 'driver_assigned', label: 'Driver assigned & confirmed', pct: 40 },
  { status: 'arriving', label: 'Driver arriving at pickup', pct: 65 },
  { status: 'in_progress', label: 'Trip in progress to destination', pct: 85 },
  { status: 'completed', label: 'Arrived at destination', pct: 100 },
];

export const LiveTrackingCard: React.FC<LiveTrackingCardProps> = ({
  status,
  etaMins,
  onAdvanceStatus,
}) => {
  if (status === 'cancelled') return null;

  const currentIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.status === status),
  );
  const current = STEPS[currentIdx] ?? STEPS[0];
  const nextStep = STEPS[currentIdx + 1];

  return (
    <Box
      sx={{
        p: 1.75,
        mt: 2,
        borderRadius: 2.5,
        bgcolor: '#FFF9F2',
        border: '1px solid #FFB76B',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Navigation size={16} color="#C2410C" />
          <Typography variant="subtitle2" fontWeight={800}>
            Simulated Live Tracking
          </Typography>
        </Stack>
        <Typography variant="caption" fontWeight={700} color="#9A3412">
          {status === 'completed' ? 'Trip Done' : `ETA ~${etaMins} min`}
        </Typography>
      </Stack>

      <LinearProgress
        variant="determinate"
        value={current.pct}
        sx={{
          height: 8,
          borderRadius: 4,
          bgcolor: '#FFF4E6',
          '& .MuiLinearProgress-bar': { bgcolor: '#E67300' },
          mb: 1,
        }}
      />

      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="caption" fontWeight={600} color="text.secondary">
          {current.label}
        </Typography>

        {nextStep && (
          <Button
            size="small"
            variant="contained"
            color="primary"
            onClick={() => onAdvanceStatus(nextStep.status)}
            sx={{ py: 0.4, px: 1.25, fontSize: '0.72rem' }}
          >
            Simulate: {nextStep.status.replace('_', ' ')}
          </Button>
        )}
      </Stack>
    </Box>
  );
};
