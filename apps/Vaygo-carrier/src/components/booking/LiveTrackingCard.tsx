import React from 'react';
import { Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { Navigation } from 'lucide-react';
import { ShipmentStatus } from '@/types/booking';

interface LiveTrackingCardProps {
  status: ShipmentStatus;
  etaMins: number;
  onAdvanceStatus: (next: ShipmentStatus) => void;
}

const STEPS: { status: ShipmentStatus; label: string; pct: number }[] = [
  { status: 'searching', label: 'Searching nearby carrier partners...', pct: 20 },
  { status: 'partner_assigned', label: 'Partner assigned & en route to pickup', pct: 40 },
  { status: 'arriving', label: 'Partner arriving for loading', pct: 65 },
  { status: 'in_transit', label: 'Goods in transit to drop hub', pct: 85 },
  { status: 'delivered', label: 'Delivered & POD confirmed (Sim)', pct: 100 },
];

export const LiveTrackingCard: React.FC<LiveTrackingCardProps> = ({
  status,
  etaMins,
  onAdvanceStatus,
}) => {
  if (status === 'cancelled') return null;

  const currentIdx = Math.max(0, STEPS.findIndex((s) => s.status === status));
  const current = STEPS[currentIdx] ?? STEPS[0];
  const nextStep = STEPS[currentIdx + 1];

  return (
    <Box sx={{ p: 1.75, mt: 2, borderRadius: 2.5, bgcolor: '#FEF2F2', border: '1px solid #FCA5A5' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Navigation size={16} color="#B91C1C" />
          <Typography variant="subtitle2" fontWeight={800}>
            Simulated Live Tracking
          </Typography>
        </Stack>
        <Typography variant="caption" fontWeight={700} color="#991B1B">
          {status === 'delivered' ? 'Delivered' : `ETA ~${etaMins} min`}
        </Typography>
      </Stack>

      <LinearProgress
        variant="determinate"
        value={current.pct}
        sx={{
          height: 8,
          borderRadius: 4,
          bgcolor: '#FEF2F2',
          '& .MuiLinearProgress-bar': { bgcolor: '#DC2626' },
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
