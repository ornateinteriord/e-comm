import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  Android as AndroidIcon,
  Save as SaveIcon,
  OpenInNew as OpenIcon,
} from '@mui/icons-material';
import type { DeliveryAppReleaseInfo } from '@ornate/types';
import api from '../api/client';

export default function RiderApkPage() {
  const [apkUrl, setApkUrl] = useState('');
  const [savedUrl, setSavedUrl] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadRelease = async () => {
      setIsLoading(true);
      try {
        const resp = await api.get('/admin/delivery-app-release');
        const info = resp.data?.data as DeliveryAppReleaseInfo | undefined;
        if (active && info) {
          setApkUrl(info.apkUrl || '');
          setSavedUrl(info.apkUrl || '');
          setUpdatedAt(info.updatedAt);
        }
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
        if (active) {
          setNotice({
            type: 'error',
            text: axiosErr.response?.data?.error?.message || 'Failed to load Rider APK link from database.',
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
        apkUrl: trimmed,
      });
      const updated = resp.data?.data as DeliveryAppReleaseInfo | undefined;
      if (resp.data?.success) {
        const nextUrl = updated?.apkUrl || trimmed;
        setApkUrl(nextUrl);
        setSavedUrl(nextUrl);
        setUpdatedAt(updated?.updatedAt || new Date().toISOString());
        setNotice({
          type: 'success',
          text: 'Rider APK link updated in database.',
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
            Rider APK Link
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          Manage the Android Rider APK download URL stored in the database. Both the Web Storefront and Delivery App fetch this link when loaded initially.
        </Typography>
      </Box>

      <Paper
        elevation={0}
        sx={{
          maxWidth: 720,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
        }}
      >
        {isLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 3 }}>
            <CircularProgress size={22} sx={{ color: '#FF7900' }} />
            <Typography variant="body2" color="text.secondary">
              Loading stored APK link...
            </Typography>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleUpdate}>
            <Stack spacing={2.5}>
              {notice && (
                <Alert severity={notice.type} onClose={() => setNotice(null)}>
                  {notice.text}
                </Alert>
              )}

              <TextField
                fullWidth
                required
                type="url"
                label="Rider APK Download Link"
                placeholder="https://github.com/ornateinteriord/e-comm/releases/download/1.0.1/app-debug.apk"
                value={apkUrl}
                onChange={(e) => setApkUrl(e.target.value)}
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
                  {isUpdating ? 'Updating...' : 'Update'}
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
