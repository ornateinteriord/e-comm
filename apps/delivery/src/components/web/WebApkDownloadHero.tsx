import { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  Android as AndroidIcon,
  Download as DownloadIcon,
  Verified as VerifiedIcon,
} from '@mui/icons-material';
import { useAppReleaseUpdater } from '../../hooks/useAppReleaseUpdater';

export default function WebApkDownloadHero() {
  const updater = useAppReleaseUpdater();
  const [infoOpen, setInfoOpen] = useState(false);

  const handleDownload = async () => {
    if (updater.releaseInfo?.isConfigured) {
      await updater.openDownload();
    } else {
      setInfoOpen(true);
    }
  };

  return (
    <>
      <Paper
        elevation={0}
        sx={{
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 3,
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
          color: '#FFFFFF',
          border: '1px solid #334155',
          mb: 3,
          overflow: 'hidden',
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          alignItems={{ xs: 'stretch', md: 'center' }}
          justifyContent="space-between"
          spacing={2.5}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.25 }} flexWrap="wrap">
              <Chip
                icon={<AndroidIcon sx={{ color: '#10B981 !important', fontSize: 16 }} />}
                label="ANDROID RIDER APP"
                size="small"
                sx={{
                  bgcolor: 'rgba(16, 185, 129, 0.16)',
                  color: '#6EE7B7',
                  fontWeight: 800,
                  fontSize: '0.7rem',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                }}
              />
              {updater.releaseInfo?.versionName && (
                <Chip
                  label={`v${updater.releaseInfo.versionName}`}
                  size="small"
                  sx={{
                    bgcolor: 'rgba(255, 121, 0, 0.18)',
                    color: '#FDBA74',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                  }}
                />
              )}
            </Stack>

            <Typography variant="h4" sx={{ fontWeight: 900, fontSize: { xs: '1.45rem', sm: '1.85rem' }, color: '#FFFFFF', mb: 0.75 }}>
              Download E-Shopy Rider APK
            </Typography>
            <Typography variant="body2" sx={{ color: '#CBD5E1', lineHeight: 1.55, maxWidth: 620 }}>
              Install the official Android Rider app to go online, share live GPS, receive instant order ring alerts, verify pickup &amp; customer OTPs, and track your earnings.
            </Typography>

            <Stack direction="row" spacing={2} alignItems="center" sx={{ mt: 1.5 }} flexWrap="wrap">
              <Stack direction="row" spacing={0.5} alignItems="center">
                <VerifiedIcon sx={{ fontSize: 16, color: '#10B981' }} />
                <Typography variant="caption" sx={{ color: '#E2E8F0', fontWeight: 600 }}>
                  Live GPS &amp; Background Ring Alerts
                </Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <VerifiedIcon sx={{ fontSize: 16, color: '#10B981' }} />
                <Typography variant="caption" sx={{ color: '#E2E8F0', fontWeight: 600 }}>
                  Register &amp; Check KYC Status Here
                </Typography>
              </Stack>
            </Stack>
          </Box>

          <Box
            sx={{
              flexShrink: 0,
              width: { xs: '100%', md: 'auto' },
              maxWidth: { xs: '100%', md: 280 },
            }}
          >
            <Button
              variant="contained"
              size="large"
              fullWidth
              onClick={handleDownload}
              startIcon={<DownloadIcon sx={{ fontSize: 24 }} />}
              sx={{
                bgcolor: '#FF7900',
                color: '#FFFFFF',
                fontWeight: 900,
                fontSize: '1.05rem',
                whiteSpace: 'nowrap',
                px: 3.5,
                py: 1.75,
                borderRadius: 2.5,
                boxShadow: '0 10px 25px rgba(255, 121, 0, 0.35)',
                '&:hover': { bgcolor: '#E85D04' },
              }}
            >
              Download Rider APK
            </Button>
            <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', color: '#94A3B8', mt: 0.75 }}>
              Android 8.0+ • Direct APK Install
            </Typography>
          </Box>
        </Stack>
      </Paper>

      <Dialog open={infoOpen} onClose={() => setInfoOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
          <AndroidIcon sx={{ color: '#10B981' }} />
          Android APK Link Pending
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            No APK download URL has been configured by the administrator yet.
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Once an Admin saves the APK URL in <strong>Admin → Rider APK Link</strong>, clicking Download Rider APK will start the download automatically.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button variant="contained" onClick={() => setInfoOpen(false)}>
            Got It
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
