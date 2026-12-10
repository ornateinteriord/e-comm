import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  CheckCircle as ReadyIcon,
  Close as CloseIcon,
  Download as DownloadIcon,
  InstallMobile as InstallIcon,
  OpenInNew as ExternalIcon,
  SystemUpdateAlt as UpdateIcon,
} from '@mui/icons-material';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import type { ApkDownloadState } from '../../hooks/useAppReleaseUpdater';

interface AppUpdateDialogProps {
  open: boolean;
  isForceUpdate: boolean;
  installedVersion: string;
  installedBuild: number;
  releaseInfo?: DeliveryAppReleaseInfo | null;
  downloadState: ApkDownloadState;
  installerNotice: string | null;
  onStartDownload: () => void;
  onCancelDownload: () => void;
  onInstallUpdate: () => void;
  onManualDownload: () => void;
  onClose: () => void;
}

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderReleaseNotesLines(notes?: string) {
  const raw = (notes || '').trim();
  if (!raw) {
    return [
      'Performance, stability, and order alert improvements.',
      'Recommended update for all active delivery partners.',
    ];
  }
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('## '))
    .map((line) =>
      line
        .replace(/^###\s+/, '')
        .replace(/^[-*]\s+/, '• ')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1'),
    );
}

export default function AppUpdateDialog({
  open,
  isForceUpdate,
  installedVersion,
  installedBuild,
  releaseInfo,
  downloadState,
  installerNotice,
  onStartDownload,
  onCancelDownload,
  onInstallUpdate,
  onManualDownload,
  onClose,
}: AppUpdateDialogProps) {
  const isDownloading = downloadState.status === 'downloading';
  const isReady =
    downloadState.status === 'ready' &&
    (!releaseInfo?.versionCode || downloadState.versionCode === releaseInfo.versionCode);
  const isError = downloadState.status === 'error';
  const notesLines = renderReleaseNotesLines(releaseInfo?.releaseNotes);

  return (
    <Dialog
      open={open}
      onClose={isForceUpdate ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 1.25 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 2,
                bgcolor: '#FFF7ED',
                color: '#FF7900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UpdateIcon />
            </Box>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                {isForceUpdate ? 'Update Required' : 'New App Update Available'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                v{installedVersion} ({installedBuild}) → v{releaseInfo?.versionName} (
                {releaseInfo?.versionCode})
              </Typography>
            </Box>
          </Stack>
          <Chip
            size="small"
            label={`v${releaseInfo?.versionName || ''}`}
            color="primary"
            sx={{ fontWeight: 800 }}
          />
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        {/* What's Fixed & Release Notes */}
        <Box
          sx={{
            p: 1.5,
            borderRadius: 2,
            bgcolor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            mb: 2,
          }}
        >
          <Typography
            variant="caption"
            sx={{ fontWeight: 800, color: '#0F172A', display: 'block', mb: 0.75 }}
          >
            WHAT&apos;S NEW &amp; FIXED IN THIS RELEASE
          </Typography>
          <Stack spacing={0.5} sx={{ maxHeight: 190, overflowY: 'auto' }}>
            {notesLines.map((line, idx) => {
              const isHeading = !line.startsWith('•') && line.length < 48;
              return (
                <Typography
                  key={idx}
                  variant="caption"
                  sx={{
                    color: isHeading ? '#C2410C' : '#334155',
                    fontWeight: isHeading ? 700 : 400,
                    pt: isHeading && idx > 0 ? 0.5 : 0,
                    lineHeight: 1.45,
                  }}
                >
                  {line}
                </Typography>
              );
            })}
          </Stack>
        </Box>

        {/* Download Progress Inside App */}
        {isDownloading && (
          <Box
            sx={{
              p: 1.5,
              borderRadius: 2,
              bgcolor: '#FFF7ED',
              border: '1px solid #FED7AA',
              mb: 1.5,
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#9A3412' }}>
                Downloading APK in background...
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 800, color: '#EA580C' }}>
                {downloadState.totalBytes > 0 ? `${downloadState.percent}%` : '...'}
              </Typography>
            </Stack>
            <LinearProgress
              variant={downloadState.totalBytes > 0 ? 'determinate' : 'indeterminate'}
              value={downloadState.totalBytes > 0 ? downloadState.percent : undefined}
              sx={{ height: 8, borderRadius: 999, mb: 0.75 }}
            />
            <Typography variant="caption" color="text.secondary">
              {downloadState.totalBytes > 0
                ? `${formatBytesMb(downloadState.bytesDownloaded)} / ${formatBytesMb(downloadState.totalBytes)}`
                : `${formatBytesMb(downloadState.bytesDownloaded)} downloaded`}
            </Typography>
          </Box>
        )}

        {/* Ready to Install Banner */}
        {isReady && (
          <Alert
            severity="success"
            icon={<ReadyIcon fontSize="small" />}
            sx={{ mb: 1.5, borderRadius: 2 }}
          >
            <strong>v{releaseInfo?.versionName}</strong> downloaded ({formatBytesMb(downloadState.totalBytes)}). Tap{' '}
            <strong>Install Update</strong> below to apply it.
          </Alert>
        )}

        {/* Permission or Installer Notice */}
        {installerNotice && (
          <Alert severity="warning" sx={{ mb: 1.5, borderRadius: 2 }}>
            {installerNotice}
          </Alert>
        )}

        {/* Download Error */}
        {isError && (
          <Alert severity="error" sx={{ mb: 1.5, borderRadius: 2 }}>
            {downloadState.error || 'In-app download failed. You can retry or download directly in your browser.'}
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 2, flexDirection: 'column', gap: 1, alignItems: 'stretch' }}>
        {isReady ? (
          <Button
            fullWidth
            size="large"
            variant="contained"
            color="success"
            startIcon={<InstallIcon />}
            onClick={onInstallUpdate}
            sx={{ fontWeight: 800 }}
          >
            {downloadState.canInstallPackages ? 'Install Update' : 'Allow Install & Update'}
          </Button>
        ) : isDownloading ? (
          <Stack direction="row" spacing={1}>
            <Button
              fullWidth
              variant="outlined"
              color="error"
              startIcon={<CloseIcon />}
              onClick={onCancelDownload}
            >
              Cancel
            </Button>
            {!isForceUpdate && (
              <Button fullWidth variant="contained" onClick={onClose}>
                Continue in Background
              </Button>
            )}
          </Stack>
        ) : (
          <Button
            fullWidth
            size="large"
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={onStartDownload}
            sx={{ fontWeight: 800 }}
          >
            {isError ? 'Retry Download & Install' : 'Download & Install'}
          </Button>
        )}

        <Divider flexItem sx={{ my: 0.25 }} />

        <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="center">
          <Button
            size="small"
            color="inherit"
            endIcon={<ExternalIcon fontSize="small" />}
            onClick={onManualDownload}
            sx={{ fontSize: '0.78rem', textTransform: 'none', color: '#475569' }}
          >
            Manual Browser Download
          </Button>
          {!isForceUpdate && !isDownloading && (
            <Button
              size="small"
              color="inherit"
              onClick={onClose}
              sx={{ fontSize: '0.78rem', color: '#64748B' }}
            >
              Later
            </Button>
          )}
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
