import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  Check as CheckIcon,
  ContentCopy as CopyIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { ResponsiveSheet } from '@/components/common/ResponsiveSheet';

const WhatsAppIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="#FFFFFF">
    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
  </svg>
);

export const ReferralQrDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  sponsorCode: string;
  displayName: string;
  targetLabel: string;
  referralLink: string;
}> = ({ open, onClose, sponsorCode, displayName, targetLabel, referralLink }) => {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !referralLink) return;
    let active = true;
    QRCode.toDataURL(referralLink, {
      width: 440,
      margin: 1,
      color: { dark: '#0B0D0E', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    }).then((url) => {
      if (active) setQrDataUrl(url);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [open, referralLink]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(referralLink).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 600;
    canvas.height = 700;
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 600, 700);
    ctx.fillStyle = '#FF8509';
    ctx.fillRect(0, 0, 600, 118);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ODOO TAXI', 300, 46);
    ctx.font = '600 15px sans-serif';
    ctx.fillText(`${targetLabel} • ${displayName}`, 300, 76);
    ctx.fillStyle = '#0B0D0E';
    ctx.fillText(`Sponsor Code: ${sponsorCode}`, 300, 100);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 100, 150, 400, 400);
      ctx.fillStyle = '#0B0D0E';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Scan to Register on ODOO Taxi', 300, 595);
      ctx.fillStyle = '#6B7280';
      ctx.font = '500 14px sans-serif';
      ctx.fillText(`Pre-fills sponsor code: ${sponsorCode}`, 300, 625);
      const a = document.createElement('a');
      a.download = `odotaxi-referral-${sponsorCode}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = qrDataUrl;
  };

  const waUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join ODOO Taxi as a ${targetLabel} using my sponsor code: ${sponsorCode}\n${referralLink}`,
  )}`;

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="ODOO Taxi Referral QR"
      subtitle={targetLabel}
      headerBg="#0B0D0E"
      headerColor="#FFFFFF"
      desktopWidth={400}
    >
      <Box sx={{ textAlign: 'center' }}>
        <Chip label={`CODE: ${sponsorCode}`} sx={{ bgcolor: '#FFF7ED', color: '#EA580C', fontWeight: 900, mb: 2, letterSpacing: '0.06em' }} />
        <Box sx={{ p: 1.5, border: '1px solid #E5E7EB', borderRadius: 3, display: 'inline-block', mb: 2 }}>
          {qrDataUrl ? (
            <Box component="img" src={qrDataUrl} alt="ODOO Taxi Referral QR" sx={{ width: 220, height: 220, display: 'block' }} />
          ) : (
            <Box sx={{ width: 220, height: 220, display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>
          )}
        </Box>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ wordBreak: 'break-all', mb: 2 }}>
          {referralLink}
        </Typography>
        <Stack spacing={1}>
          <Button fullWidth variant="contained" sx={{ bgcolor: '#25D366', '&:hover': { bgcolor: '#1DA851' }, fontWeight: 800 }} startIcon={<WhatsAppIcon />} component="a" href={waUrl} target="_blank" rel="noopener noreferrer">
            Share on WhatsApp
          </Button>
          <Stack direction="row" spacing={1}>
            <Button fullWidth variant="outlined" startIcon={copied ? <CheckIcon /> : <CopyIcon />} onClick={() => void handleCopy()} sx={{ fontWeight: 700 }}>
              {copied ? 'Copied!' : 'Copy Link'}
            </Button>
            <Button fullWidth variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownload} sx={{ fontWeight: 700 }}>
              Save QR
            </Button>
          </Stack>
        </Stack>
      </Box>
    </ResponsiveSheet>
  );
};
