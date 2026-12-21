import React from 'react';
import { Chip } from '@mui/material';
import { RideStatus } from '@/types/booking';

const STATUS_MAP: Record<
  RideStatus,
  { label: string; bg: string; color: string }
> = {
  searching: { label: 'Searching Driver (Sim)', bg: '#FEF3C7', color: '#92400E' },
  driver_assigned: { label: 'Driver Assigned (Sim)', bg: '#E0F2FE', color: '#075985' },
  arriving: { label: 'Arriving Soon (Sim)', bg: '#FFF4E6', color: '#9A3412' },
  in_progress: { label: 'Trip In Progress (Sim)', bg: '#FF8509', color: '#0B0D0E' },
  completed: { label: 'Completed', bg: '#DCFCE7', color: '#166534' },
  cancelled: { label: 'Cancelled', bg: '#FEE2E2', color: '#991B1B' },
};

export const StatusChip: React.FC<{ status: RideStatus }> = ({ status }) => {
  const cfg = STATUS_MAP[status];
  return (
    <Chip
      size="small"
      label={cfg.label}
      sx={{
        bgcolor: cfg.bg,
        color: cfg.color,
        fontWeight: 700,
        fontSize: '0.75rem',
      }}
    />
  );
};
