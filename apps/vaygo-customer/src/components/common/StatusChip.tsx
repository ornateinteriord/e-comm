import React from 'react';
import { Chip } from '@mui/material';
import { ShipmentStatus } from '@/types/booking';

const STATUS_MAP: Record<ShipmentStatus, { label: string; bg: string; color: string }> = {
  searching: { label: 'Searching Partner (Sim)', bg: '#FEF3C7', color: '#92400E' },
  partner_assigned: { label: 'Partner Assigned (Sim)', bg: '#E0F2FE', color: '#075985' },
  arriving: { label: 'Arriving at Pickup (Sim)', bg: '#FEF2F2', color: '#991B1B' },
  in_transit: { label: 'In Transit (Sim)', bg: '#DC2626', color: '#FFFFFF' },
  delivered: { label: 'Delivered', bg: '#DCFCE7', color: '#166534' },
  cancelled: { label: 'Cancelled', bg: '#FEE2E2', color: '#991B1B' },
};

export const StatusChip: React.FC<{ status: ShipmentStatus }> = ({ status }) => {
  const cfg = STATUS_MAP[status];
  return (
    <Chip
      size="small"
      label={cfg.label}
      sx={{ bgcolor: cfg.bg, color: cfg.color, fontWeight: 700, fontSize: '0.75rem' }}
    />
  );
};
