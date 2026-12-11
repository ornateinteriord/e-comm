import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Android as AndroidIcon,
  CloudSync as SyncIcon,
  History as HistoryIcon,
  OpenInNew as OpenIcon,
  Restore as RollbackIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import type { DeliveryAppReleaseHistoryItem, DeliveryAppReleaseInfo } from '@ornate/types';
import api from '../api/client';
import FilterOptions from '../components/FilterOptions';
import { TablePaginationBar, usePagination } from '../components/PaginatedTable';
import {
  DEFAULT_DATE_FILTER,
  matchesDateFilter,
  matchesSearch,
  type DateFilterValue,
} from '../utils/tableFilters';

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

  const [history, setHistory] = useState<DeliveryAppReleaseHistoryItem[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyKindFilter, setHistoryKindFilter] = useState('all');
  const [activeOnlyFilter, setActiveOnlyFilter] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [historySort, setHistorySort] = useState('newest');
  const [rollbackTarget, setRollbackTarget] = useState<DeliveryAppReleaseHistoryItem | null>(null);
  const [isRollingBack, setIsRollingBack] = useState(false);

  const [savedUrl, setSavedUrl] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSyncingGitHub, setIsSyncingGitHub] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const applyReleaseToForm = useCallback((info?: DeliveryAppReleaseInfo | null) => {
    if (!info) return;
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
  }, []);

  const loadReleaseAndHistory = useCallback(
    async (forceGitHubSync = false) => {
      try {
        const resp = await api.get(
          `/admin/delivery-app-release/history${forceGitHubSync ? '?sync=true' : ''}`,
        );
        const payload = resp.data?.data as
          | { current?: DeliveryAppReleaseInfo; history?: DeliveryAppReleaseHistoryItem[] }
          | undefined;
        if (payload?.current) {
          applyReleaseToForm(payload.current);
        }
        if (Array.isArray(payload?.history)) {
          setHistory(payload.history);
        }
      } catch (err: unknown) {
        const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
        setNotice({
          type: 'error',
          text: axiosErr.response?.data?.error?.message || 'Failed to load Rider APK & OTA release history.',
        });
      }
    },
    [applyReleaseToForm],
  );

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    loadReleaseAndHistory(false).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadReleaseAndHistory]);

  const handleSyncGitHub = async () => {
    setNotice(null);
    setIsSyncingGitHub(true);
    try {
      await loadReleaseAndHistory(true);
      setNotice({
        type: 'info',
        text: 'Synced latest APK and OTA releases from GitHub into history.',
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
        applyReleaseToForm(updated);
        await loadReleaseAndHistory(false);
        setNotice({
          type: 'success',
          text: `Rider release v${updated?.versionName || versionName} (Build ${updated?.versionCode || versionCode})${updated?.webBuild ? ` + OTA #${updated.webBuild}` : ''} saved.`,
        });
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setNotice({
        type: 'error',
        text: axiosErr.response?.data?.error?.message || 'Failed to update Rider release.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setNotice(null);
    setIsRollingBack(true);
    try {
      const resp = await api.post('/admin/delivery-app-release/rollback', {
        historyId: rollbackTarget.id,
        releaseKey: rollbackTarget.releaseKey,
      });
      const payload = resp.data?.data as
        | { current?: DeliveryAppReleaseInfo; history?: DeliveryAppReleaseHistoryItem[] }
        | undefined;
      if (payload?.current) {
        applyReleaseToForm(payload.current);
      }
      if (Array.isArray(payload?.history)) {
        setHistory(payload.history);
      }
      setNotice({
        type: 'success',
        text: resp.data?.message || 'Rolled back successfully.',
      });
      setRollbackTarget(null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setNotice({
        type: 'error',
        text: axiosErr.response?.data?.error?.message || 'Rollback failed.',
      });
    } finally {
      setIsRollingBack(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const filtered = history.filter((row) => {
      if (historyKindFilter !== 'all' && row.kind !== historyKindFilter) return false;
      if (activeOnlyFilter && !row.isCurrentActive) return false;
      if (!matchesDateFilter(row.createdAt, historyDateFilter)) return false;

      return matchesSearch(historySearch, [
        row.kind,
        row.versionName,
        row.versionCode,
        row.webVersion,
        row.webBuild,
        row.githubTag,
        row.releaseNotes,
        row.publishedBy,
      ]);
    });

    return [...filtered].sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return historySort === 'oldest' ? tA - tB : tB - tA;
    });
  }, [history, historyKindFilter, activeOnlyFilter, historyDateFilter, historySearch, historySort]);

  const historyPagination = usePagination(filteredHistory, 10);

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
          Manage active Android APK &amp; silent OTA bundles, view every historical release, and roll back to a previous version in one click.
        </Typography>
      </Box>

      {notice && (
        <Alert severity={notice.type} onClose={() => setNotice(null)} sx={{ mb: 2.5, maxWidth: 1080 }}>
          {notice.text}
        </Alert>
      )}

      {/* Release History Table */}
      <Paper
        elevation={0}
        sx={{
          maxWidth: 1080,
          mb: 3,
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            px: { xs: 2, sm: 3 },
            py: 2,
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
            bgcolor: '#F8FAFC',
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1}>
            <HistoryIcon sx={{ color: '#FF7900' }} />
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                All Releases History ({history.length})
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Every GitHub APK, OTA web bundle, and rollback event. Rolling back an OTA pushes it immediately to all riders.
              </Typography>
            </Box>
          </Stack>
          <Button
            type="button"
            variant="outlined"
            size="small"
            startIcon={isSyncingGitHub ? <CircularProgress size={14} /> : <SyncIcon />}
            onClick={handleSyncGitHub}
            disabled={isSyncingGitHub || isLoading}
            sx={{ fontWeight: 700, textTransform: 'none', bgcolor: '#FFFFFF' }}
          >
            {isSyncingGitHub ? 'Syncing GitHub...' : 'Sync from GitHub'}
          </Button>
        </Box>

        <FilterOptions
          variant="embedded"
          search={historySearch}
          onSearchChange={setHistorySearch}
          searchPlaceholder="Search version, tag, release notes, publisher..."
          filters={[
            {
              key: 'kind',
              label: 'Release Type',
              type: 'chips',
              value: historyKindFilter,
              onChange: setHistoryKindFilter,
              options: [
                { value: 'all', label: 'All' },
                { value: 'apk', label: 'APK' },
                { value: 'ota', label: 'OTA' },
                { value: 'rollback', label: 'Rollback' },
              ],
            },
            {
              key: 'activeOnly',
              label: 'Current Active Only',
              type: 'toggle',
              value: activeOnlyFilter,
              onChange: setActiveOnlyFilter,
            },
          ]}
          dateFilter={{
            label: 'Published',
            value: historyDateFilter,
            onChange: setHistoryDateFilter,
          }}
          sort={{
            value: historySort,
            onChange: setHistorySort,
            options: [
              { value: 'newest', label: 'Newest First' },
              { value: 'oldest', label: 'Oldest First' },
            ],
          }}
          totalCount={history.length}
          filteredCount={filteredHistory.length}
          itemLabel="releases"
        />

        {isLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 3 }}>
            <CircularProgress size={22} sx={{ color: '#FF7900' }} />
            <Typography variant="body2" color="text.secondary">
              Loading release history...
            </Typography>
          </Box>
        ) : filteredHistory.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {history.length === 0
                ? 'No releases recorded yet. Click "Sync from GitHub" above to import existing releases.'
                : 'No releases match the current filters.'}
            </Typography>
          </Box>
        ) : (
          <>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                  <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Version</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Release Notes</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Published</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 800 }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {historyPagination.paginatedRows.map((row) => {
                  const isOta = row.kind === 'ota' || (row.kind === 'rollback' && Boolean(row.webBundleUrl));
                  const downloadLink = row.webBundleUrl || row.apkUrl;
                  return (
                    <TableRow
                      key={row.id}
                      sx={{
                        bgcolor: row.isCurrentActive ? '#ECFDF5' : undefined,
                        '&:last-child td': { borderBottom: 0 },
                      }}
                    >
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Chip
                            size="small"
                            label={row.kind.toUpperCase()}
                            sx={{
                              fontWeight: 800,
                              fontSize: '0.68rem',
                              bgcolor:
                                row.kind === 'ota'
                                  ? '#D1FAE5'
                                  : row.kind === 'rollback'
                                    ? '#FEF3C7'
                                    : '#DBEAFE',
                              color:
                                row.kind === 'ota'
                                  ? '#065F46'
                                  : row.kind === 'rollback'
                                    ? '#92400E'
                                    : '#1E40AF',
                            }}
                          />
                          {row.isCurrentActive && (
                            <Chip
                              size="small"
                              label="ACTIVE"
                              color="success"
                              sx={{ fontWeight: 800, fontSize: '0.65rem' }}
                            />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 800 }}>
                          {isOta
                            ? row.webVersion || `${row.versionName}+${row.webBuild || 0}`
                            : `v${row.versionName}`}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {isOta
                            ? `OTA Build #${row.webBuild || 0} • min APK ${row.minNativeVersionCode || row.versionCode}`
                            : `APK Build ${row.versionCode}`}
                          {row.githubTag ? ` • ${row.githubTag}` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 360 }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          {row.releaseNotes || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" display="block" sx={{ fontWeight: 600 }}>
                          {new Date(row.createdAt).toLocaleString()}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {row.publishedBy || 'system'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.75} justifyContent="flex-end" alignItems="center">
                          {downloadLink && (
                            <Tooltip title="Download / Inspect Artifact">
                              <IconButton
                                size="small"
                                component="a"
                                href={downloadLink}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <OpenIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {row.kind !== 'rollback' && (
                            <Button
                              size="small"
                              variant={row.isCurrentActive ? 'outlined' : 'contained'}
                              color="warning"
                              disabled={Boolean(row.isCurrentActive) || isRollingBack}
                              startIcon={<RollbackIcon fontSize="small" />}
                              onClick={() => setRollbackTarget(row)}
                              sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
                            >
                              {row.isCurrentActive ? 'Current' : 'Rollback'}
                            </Button>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePaginationBar
            count={historyPagination.totalCount}
            page={historyPagination.page}
            rowsPerPage={historyPagination.rowsPerPage}
            onPageChange={historyPagination.setPage}
            onRowsPerPageChange={historyPagination.setRowsPerPage}
          />
          </>
        )}
      </Paper>

      {/* Manual Edit / Override Card */}
      <Paper
        elevation={0}
        sx={{
          maxWidth: 1080,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 2.5,
          border: '1px solid #E2E8F0',
        }}
      >
        {isLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
            <CircularProgress size={20} sx={{ color: '#FF7900' }} />
            <Typography variant="body2" color="text.secondary">
              Loading current active configuration...
            </Typography>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleUpdate}>
            <Stack spacing={2.25}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#0F172A' }}>
                Current Active Release Settings
              </Typography>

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
                size="small"
                label="Rider APK Download Link (Cloudflare R2)"
                placeholder="https://pub-2672d8e5cfda4a9193da020fa13dc9ac.r2.dev/E-Shopy-Rider.apk"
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
                size="small"
                label="Release Notes (What's New & Fixed)"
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
                  Active OTA Web Bundle (Silent Update — No APK Reinstall)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Devices with Build &ge; Min Native Build download and auto-apply this bundle in the background.
                </Typography>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    label="OTA Web Version"
                    placeholder="1.0.4+2"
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
                  {isUpdating ? 'Updating...' : 'Save Active Release'}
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

      {/* Rollback Confirmation Dialog */}
      <Dialog
        open={Boolean(rollbackTarget)}
        onClose={isRollingBack ? undefined : () => setRollbackTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>Confirm Rollback</DialogTitle>
        <DialogContent dividers>
          {rollbackTarget && (
            <Stack spacing={1.25}>
              <Typography variant="body2">
                Roll back active Rider release to{' '}
                <strong>
                  {rollbackTarget.webBundleUrl
                    ? rollbackTarget.webVersion || `${rollbackTarget.versionName}+${rollbackTarget.webBuild}`
                    : `v${rollbackTarget.versionName} (Build ${rollbackTarget.versionCode})`}
                </strong>
                ?
              </Typography>
              {rollbackTarget.webBundleUrl ? (
                <Alert severity="info">
                  A new monotonic OTA build number will be issued pointing to this bundle so all active rider phones automatically download &amp; switch back to it.
                </Alert>
              ) : (
                <Alert severity="warning">
                  Rolling back an APK target clears active OTA fields and sets the APK release target to v
                  {rollbackTarget.versionName}.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setRollbackTarget(null)} disabled={isRollingBack}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="warning"
            disabled={isRollingBack}
            onClick={handleConfirmRollback}
            startIcon={isRollingBack ? <CircularProgress size={16} color="inherit" /> : <RollbackIcon />}
          >
            {isRollingBack ? 'Rolling Back...' : 'Confirm Rollback'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
