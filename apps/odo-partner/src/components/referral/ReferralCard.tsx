import React, { useState } from 'react';
import { Box, Button, Card, IconButton, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import {
  Check as CheckIcon,
  ContentCopy as CopyIcon,
  QrCode2 as QrCodeIcon,
  Share as ShareIcon,
} from '@mui/icons-material';
import { ReferralQrDialog } from './ReferralQrDialog';

export const ReferralCard: React.FC<{
  sponsorCode: string;
  displayName: string;
  isPartner: boolean;
}> = ({ sponsorCode, displayName, isPartner }) => {
  const [targetRole, setTargetRole] = useState<'customer' | 'partner'>('customer');
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  if (!sponsorCode) return null;

  const rawOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isLocalHost =
    !rawOrigin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawOrigin) || !rawOrigin.startsWith('http');
  const customerOrigin = (import.meta.env.VITE_ODOTAXI_CUSTOMER_URL || 'https://www.odootaxi.com').replace(/\/+$/, '');
  const partnerOrigin = (
    import.meta.env.VITE_ODOTAXI_PARTNER_URL ||
    (isLocalHost ? 'https://partner.odootaxi.com' : rawOrigin)
  ).replace(/\/+$/, '');
  const effectiveRole = isPartner ? targetRole : 'customer';
  const baseUrl = effectiveRole === 'partner' ? partnerOrigin : customerOrigin;
  const referralLink = `${baseUrl}/register?ref=${encodeURIComponent(sponsorCode)}`;
  const targetLabel = effectiveRole === 'partner' ? 'Driver Partner' : 'Passenger';

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(sponsorCode).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (navigator.share) {
      await navigator.share({
        title: `Join ODOO Taxi as a ${targetLabel}`,
        text: `Register on ODOO Taxi using my sponsor code: ${sponsorCode}`,
        url: referralLink,
      }).catch(() => setQrOpen(true));
      return;
    }
    setQrOpen(true);
  };

  return (
    <>
      <Card sx={{ p: 2.5 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box sx={{ width: 38, height: 38, borderRadius: '10px', bgcolor: '#FFF7ED', color: '#FF8509', display: 'grid', placeItems: 'center' }}>
              <QrCodeIcon fontSize="small" />
            </Box>
            <Box>
              <Typography fontWeight={800} sx={{ lineHeight: 1.2 }}>
                {isPartner ? 'Refer Passengers & Drivers' : 'Refer ODOO Taxi Riders'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {isPartner
                  ? 'Share your code & QR for passenger or driver signup'
                  : 'Share your sponsor code & QR with friends'}
              </Typography>
            </Box>
          </Stack>
          <Tooltip title="Share Link">
            <IconButton size="small" onClick={() => void handleShare()} sx={{ bgcolor: '#F3F4F6', border: '1px solid #E5E7EB' }}>
              <ShareIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>

        {isPartner && (
          <ToggleButtonGroup
            fullWidth
            exclusive
            size="small"
            value={targetRole}
            onChange={(_e, v) => v && setTargetRole(v)}
            sx={{
              mb: 1.5,
              bgcolor: '#F3F4F6',
              p: 0.4,
              borderRadius: 2.5,
              '& .MuiToggleButton-root': {
                border: 0,
                borderRadius: '8px !important',
                fontWeight: 700,
                py: 0.6,
                '&.Mui-selected': { bgcolor: '#0B0D0E', color: '#FFFFFF', '&:hover': { bgcolor: '#0B0D0E' } },
              },
            }}
          >
            <ToggleButton value="customer">Refer Passenger</ToggleButton>
            <ToggleButton value="partner">Refer Driver</ToggleButton>
          </ToggleButtonGroup>
        )}

        <Box sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#F9FAFB', border: '1px dashed #CBD5E1', mb: 1.5 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
            YOUR UNIFIED SPONSOR CODE
          </Typography>
          <Typography variant="h6" fontWeight={900} sx={{ letterSpacing: '0.08em', color: '#0B0D0E' }}>
            {sponsorCode}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1}>
          <Button fullWidth variant="outlined" size="small" startIcon={copied ? <CheckIcon /> : <CopyIcon />} onClick={() => void handleCopyCode()} sx={{ fontWeight: 700 }}>
            {copied ? 'Copied' : 'Copy Code'}
          </Button>
          <Button fullWidth variant="contained" color="secondary" size="small" startIcon={<QrCodeIcon />} onClick={() => setQrOpen(true)} sx={{ fontWeight: 800 }}>
            QR &amp; Share
          </Button>
        </Stack>
      </Card>

      <ReferralQrDialog
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        sponsorCode={sponsorCode}
        displayName={displayName}
        targetLabel={targetLabel}
        referralLink={referralLink}
      />
    </>
  );
};
