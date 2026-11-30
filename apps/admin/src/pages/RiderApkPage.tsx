import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControlLabel,
  Grid,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import {
  Android as AndroidIcon,
  CloudSync as SyncIcon,
  OpenInNew as OpenIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import api from '../api/client';

export default function RiderApkPage() {
  const [versionName, setVersionName] = useState('1.0.3');
  const [versionCode, setVersionCode] = useState('103');
  const [minSupportedVersionCode, setMinSupportedVersionCode] = useState('100');
  const [apkUrl, setApkUrl] = useState('');
  const [playStoreUrl, setPlayStoreUrl] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [forceUpdate, setForceUpdate] = useState(false);

  const [savedUrl, setSavedUrl] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSyncingGitHub, setIsSyncingGitHub] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadRelease = async () => {
      setIsLoading(true);
      try {
        const resp = await api.get('/admin/delivery-app-release');
        const info = resp.data?.data as DeliveryAppReleaseInfo | undefined;
        if (active && info) {
          setVersionName(info.versionName || '1.0.3');
          setVersionCode(String(info.versionCode ?? 103));
          setMinSupportedVersionCode(String(info.minSupportedVersionCode ?? 100));
          setApkUrl(info.apkUrl || '');
          setPlayStoreUrl(info.playStoreUrl || '');
          setReleaseNotes(info.releaseNotes || '');
          setForceUpdate(Boolean(info.forceUpdate));
          setSavedUrl(info.apkUrl || '');
          setUpdatedAt(info.updatedAt);
        }
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
        if (active) {
          setNotice({
            type: 'error',
            text: axiosErr.response?.data?.error?.message || 'Failed to load Rider APK release info.',
          });
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadRelease();
    return () => {
      active = false;
    };
  }, []);

  const handleSyncGitHub = async () => {
    setNotice(null);
    setIsSyncingGitHub(true);
    try {
      const resp = await fetch('https://api.github.com/repos/ornateinteriord/e-comm/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!resp.ok) {
        throw new Error(`GitHub API returned HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        tag_name?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const tag = (data.tag_name || '').trim().replace(/^v/i, '').replace(/^rider-v/i, '');
      const match = tag.match(/^(\d+)\.(\d+)\.(\d+)/);
      const apkAsset = data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));

      if (match) {
        const nextVer = `${match[1]}.${match[2]}.${match[3]}`;
        const nextCode = Number(match[1]) * 100 + Number(match[2]) * 10 + Number(match[3]);
        setVersionName(nextVer);
        setVersionCode(String(nextCode));
      }
      if (apkAsset?.browser_download_url) {
        setApkUrl(apkAsset.browser_download_url);
      }
      if (data.body) {
        setReleaseNotes(data.body.trim());
      }
      setNotice({
        type: 'info',
        text: `Loaded GitHub Release ${data.tag_name || ''}. Click Update to save it to the database.`,
      });
    } catch (err: unknown) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch latest GitHub Release.',
      });
    } finally {
      setIsSyncingGitHub(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const trimmed = apkUrl.trim();
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
      setNotice({
        type: 'error',
        text: 'Please enter a valid APK download URL starting with http:// or https://',
      });
      return;
    }

    setIsUpdating(true);
    try {
      const resp = await api.put('/admin/delivery-app-release', {
        versionName: versionName.trim(),
        versionCode: Number(versionCode) || 103,
        minSupportedVersionCode: Number(minSupportedVersionCode) || 100,
        apkUrl: trimmed,
        playStoreUrl: playStoreUrl.trim(),
        releaseNotes: releaseNotes.trim(),
        forceUpdate,
      });
      const updated = resp.data?.data as DeliveryAppReleaseInfo | undefined;
      if (resp.data?.success) {
        const nextUrl = updated?.apkUrl || trimmed;
        setApkUrl(nextUrl);
        setSavedUrl(nextUrl);
        setUpdatedAt(updated?.updatedAt || new Date().toISOString());
        setNotice({
          type: 'success',
          text: `Rider APK v${updated?.versionName || versionName} (Build ${updated?.versionCode || versionCode}) updated in database.`,
        });
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setNotice({
        type: 'error',
        text: axiosErr.response?.data?.error?.message || 'Failed to update Rider APK link.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ mb: 0.75 }}>
          <AndroidIcon sx={{ color: '#10B981', fontSize: 30 }} />
          <Typography variant="h4" sx={{ fontWeight: 900, letterSpacing: '-0.02em' }}>
            Rider APK Release &amp; Notes
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Manage the latest Android Rider APK version, download URL, and release notes shown inside the in-app update dialog.
        </Typography>
      </Box>

      <Paper
        elevation={0}
        sx={{
          maxWidth: 760,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
        }}
      >
        {isLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 3 }}>
            <CircularProgress size={22} sx={{ color: '#FF7900' }} />
            <Typography variant="body2" color="text.secondary">
              Loading stored APK release settings...
            </Typography>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleUpdate}>
            <Stack spacing={2.25}>
              {notice && (
                <Alert severity={notice.type} onClose={() => setNotice(null)}>
                  {notice.text}
                </Alert>
              )}

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  type="button"
                  variant="outlined"
                  size="small"
                  startIcon={isSyncingGitHub ? <CircularProgress size={14} /> : <SyncIcon />}
                  onClick={handleSyncGitHub}
                  disabled={isSyncingGitHub || isUpdating}
                  sx={{ fontWeight: 700, textTransform: 'none' }}
                >
                  {isSyncingGitHub ? 'Fetching...' : 'Fetch Latest from GitHub'}
                </Button>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    required
                    size="small"
                    label="Version Name"
                    placeholder="1.0.3"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    required
                    size="small"
                    type="number"
                    label="Version Code (Build)"
                    placeholder="103"
                    value={versionCode}
                    onChange={(e) => setVersionCode(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    required
                    size="small"
                    type="number"
                    label="Min Supported Build"
                    placeholder="100"
                    value={minSupportedVersionCode}
                    onChange={(e) => setMinSupportedVersionCode(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
              </Grid>

              <TextField
                fullWidth
                required
                type="url"
                label="Rider APK Download Link"
                placeholder="https://github.com/ornateinteriord/e-comm/releases/download/1.0.3/EShopyRider-1.0.3.apk"
                value={apkUrl}
                onChange={(e) => setApkUrl(e.target.value)}
                disabled={isUpdating}
              />

              <TextField
                fullWidth
                size="small"
                type="url"
                label="Google Play Store URL (Optional)"
                placeholder="https://play.google.com/store/apps/details?id=biz.eshopy.delivery"
                value={playStoreUrl}
                onChange={(e) => setPlayStoreUrl(e.target.value)}
                disabled={isUpdating}
              />

              <TextField
                fullWidth
                multiline
                minRows={4}
                label="Release Notes (What's New & Fixed)"
                placeholder="- Fixed bell sound&#10;- Added in-app background APK updater"
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                disabled={isUpdating}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={forceUpdate}
                    onChange={(e) => setForceUpdate(e.target.checked)}
                    disabled={isUpdating}
                  />
                }
                label="Force update (block older app versions until updated)"
              />

              <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                <Button
                  type="submit"
                  variant="contained"
                  disabled={isUpdating}
                  startIcon={isUpdating ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  sx={{
                    bgcolor: '#FF7900',
                    fontWeight: 800,
                    px: 3,
                    py: 1,
                    '&:hover': { bgcolor: '#E85D04' },
                  }}
                >
                  {isUpdating ? 'Updating...' : 'Update Release'}
                </Button>

                {savedUrl && (
                  <Button
                    component="a"
                    href={savedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outlined"
                    size="small"
                    endIcon={<OpenIcon fontSize="small" />}
                    sx={{ fontWeight: 700, textTransform: 'none' }}
                  >
                    Test Current Link
                  </Button>
                )}
              </Stack>

              {updatedAt && (
                <Typography variant="caption" color="text.secondary">
                  Last updated in DB: {new Date(updatedAt).toLocaleString()}
                </Typography>
              )}
            </Stack>
          </Box>
        )}
      </Paper>
    </Box>
  );
}
