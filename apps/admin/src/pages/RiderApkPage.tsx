import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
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
  const [versionName, setVersionName] = useState('1.0.4');
  const [versionCode, setVersionCode] = useState('104');
  const [minSupportedVersionCode, setMinSupportedVersionCode] = useState('100');
  const [apkUrl, setApkUrl] = useState('');
  const [playStoreUrl, setPlayStoreUrl] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [forceUpdate, setForceUpdate] = useState(false);

  // OTA Web Bundle fields
  const [webVersion, setWebVersion] = useState('');
  const [webBuild, setWebBuild] = useState('0');
  const [webBundleUrl, setWebBundleUrl] = useState('');
  const [minNativeVersionCode, setMinNativeVersionCode] = useState('104');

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
          setVersionName(info.versionName || '1.0.4');
          setVersionCode(String(info.versionCode ?? 104));
          setMinSupportedVersionCode(String(info.minSupportedVersionCode ?? 100));
          setApkUrl(info.apkUrl || '');
          setPlayStoreUrl(info.playStoreUrl || '');
          setReleaseNotes(info.releaseNotes || '');
          setForceUpdate(Boolean(info.forceUpdate));
          setWebVersion(info.webVersion || '');
          setWebBuild(String(info.webBuild ?? 0));
          setWebBundleUrl(info.webBundleUrl || '');
          setMinNativeVersionCode(String(info.minNativeVersionCode ?? info.versionCode ?? 104));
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
      const resp = await fetch('https://api.github.com/repos/ornateinteriord/e-comm/releases?per_page=10', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!resp.ok) {
        throw new Error(`GitHub API returned HTTP ${resp.status}`);
      }
      const list = (await resp.json()) as Array<{
        tag_name?: string;
        body?: string;
        draft?: boolean;
        prerelease?: boolean;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      }>;

      const latestApk = list.find(
        (r) => !r.draft && !r.prerelease && r.assets?.some((a) => a.name?.toLowerCase().endsWith('.apk')),
      );
      if (latestApk) {
        const tag = (latestApk.tag_name || '').trim().replace(/^v/i, '').replace(/^rider-v/i, '');
        const match = tag.match(/^(\d+)\.(\d+)\.(\d+)/);
        const apkAsset = latestApk.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
        if (match) {
          setVersionName(`${match[1]}.${match[2]}.${match[3]}`);
          setVersionCode(String(Number(match[1]) * 100 + Number(match[2]) * 10 + Number(match[3])));
        }
        if (apkAsset?.browser_download_url) {
          setApkUrl(apkAsset.browser_download_url);
        }
        if (latestApk.body) {
          setReleaseNotes(latestApk.body.trim());
        }
      }

      const latestOta = list.find(
        (r) => !r.draft && !r.prerelease && r.assets?.some((a) => a.name?.toLowerCase().endsWith('.zip')),
      );
      if (latestOta) {
        const zipAsset = latestOta.assets?.find((a) => a.name?.toLowerCase().endsWith('.zip'));
        const meta = (latestOta.body || '').match(
          /<!--\s*ota:minNative=(\d+);webBuild=(\d+);webVersion=([^\s>]+)\s*-->/i,
        );
        if (zipAsset?.browser_download_url) {
          setWebBundleUrl(zipAsset.browser_download_url);
        }
        if (meta) {
          setMinNativeVersionCode(meta[1]);
          setWebBuild(meta[2]);
          setWebVersion(meta[3]);
        }
      }

      setNotice({
        type: 'info',
        text: 'Fetched latest APK and OTA release info from GitHub. Click Update Release to save.',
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

    if (webBundleUrl.trim() && !/^https?:\/\//i.test(webBundleUrl.trim())) {
      setNotice({
        type: 'error',
        text: 'OTA Web Bundle URL must start with http:// or https://',
      });
      return;
    }

    setIsUpdating(true);
    try {
      const resp = await api.put('/admin/delivery-app-release', {
        versionName: versionName.trim(),
        versionCode: Number(versionCode) || 104,
        minSupportedVersionCode: Number(minSupportedVersionCode) || 100,
        apkUrl: trimmed,
        playStoreUrl: playStoreUrl.trim(),
        releaseNotes: releaseNotes.trim(),
        forceUpdate,
        webVersion: webVersion.trim(),
        webBuild: Number(webBuild) || 0,
        webBundleUrl: webBundleUrl.trim(),
        minNativeVersionCode: Number(minNativeVersionCode) || Number(versionCode) || 104,
      });
      const updated = resp.data?.data as DeliveryAppReleaseInfo | undefined;
      if (resp.data?.success) {
        const nextUrl = updated?.apkUrl || trimmed;
        setApkUrl(nextUrl);
        setSavedUrl(nextUrl);
        setUpdatedAt(updated?.updatedAt || new Date().toISOString());
        setNotice({
          type: 'success',
          text: `Rider release v${updated?.versionName || versionName} (Build ${updated?.versionCode || versionCode})${updated?.webBuild ? ` + OTA #${updated.webBuild}` : ''} updated in database.`,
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
            Rider APK &amp; OTA Releases
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Manage native Android APK releases (for native Java/Manifest changes) and silent Over-The-Air (OTA) web bundles (for React/UI/JS fixes).
        </Typography>
      </Box>

      <Paper
        elevation={0}
        sx={{
          maxWidth: 780,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
        }}
      >
        {isLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 3 }}>
            <CircularProgress size={22} sx={{ color: '#FF7900' }} />
            <Typography variant="body2" color="text.secondary">
              Loading stored APK &amp; OTA release settings...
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

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A' }}>
                  Native Android APK Release
                </Typography>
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
                    label="APK Version Name"
                    placeholder="1.0.4"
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
                    label="APK Version Code"
                    placeholder="104"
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
                placeholder="https://github.com/ornateinteriord/e-comm/releases/download/1.0.4/EShopyRider-1.0.4.apk"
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
                minRows={3}
                label="Release Notes (What's New & Fixed)"
                placeholder="- Fixed UI issue&#10;- Added OTA updates"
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
                label="Force APK update (block older app versions until updated)"
              />

              <Divider />

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A', mb: 0.25 }}>
                  OTA Web Bundle (Silent React/UI Update — No APK Reinstall)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  For React/Vite-only changes, upload a zipped dist/ bundle and bump Web Build. Devices with Build &ge; Min Native Build download and apply it automatically.
                </Typography>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="OTA Web Version"
                    placeholder="1.0.4+1"
                    value={webVersion}
                    onChange={(e) => setWebVersion(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="OTA Web Build #"
                    placeholder="0"
                    value={webBuild}
                    onChange={(e) => setWebBuild(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Min Native APK Build"
                    placeholder="104"
                    value={minNativeVersionCode}
                    onChange={(e) => setMinNativeVersionCode(e.target.value)}
                    disabled={isUpdating}
                  />
                </Grid>
              </Grid>

              <TextField
                fullWidth
                size="small"
                type="url"
                label="OTA Web Bundle Zip URL (Optional)"
                placeholder="https://github.com/ornateinteriord/e-comm/releases/download/ota-104-b1/rider-web-1.0.4+1.zip"
                value={webBundleUrl}
                onChange={(e) => setWebBundleUrl(e.target.value)}
                disabled={isUpdating}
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
                    Test APK Link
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
