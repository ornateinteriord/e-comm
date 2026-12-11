import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  Grid,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AccountBalance as BankIcon,
  CheckCircle as ApproveIcon,
  Close as RejectIcon,
  ContentCopy as CopyIcon,
  CurrencyRupee as PaidIcon,
  QrCode2 as UpiIcon,
} from '@mui/icons-material';
import type { DeliveryWithdrawalRequest, DeliveryWithdrawalStatus } from '@ornate/types';
import api from '../../api/client';
import FilterOptions from '../FilterOptions';
import { TablePaginationBar, usePagination } from '../PaginatedTable';
import {
  buildDateQueryParams,
  DEFAULT_DATE_FILTER,
  exportRowsToCsv,
  matchesDateFilter,
  matchesSearch,
  useDebouncedValue,
  type DateFilterValue,
} from '../../utils/tableFilters';

interface WithdrawalsResponse {
  items: DeliveryWithdrawalRequest[];
  summary: {
    pendingCount: number;
    pendingPaise: number;
    approvedCount: number;
    approvedPaise: number;
    paidCount: number;
    paidPaise: number;
    rejectedCount: number;
  };
}

const formatRupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS_CFG: Record<
  DeliveryWithdrawalStatus,
  { label: string; color: 'warning' | 'info' | 'success' | 'error' | 'default' }
> = {
  pending: { label: 'PENDING', color: 'warning' },
  approved: { label: 'APPROVED', color: 'info' },
  paid: { label: 'PAID', color: 'success' },
  rejected: { label: 'REJECTED', color: 'error' },
  cancelled: { label: 'CANCELLED', color: 'default' },
};

export default function RiderWithdrawalsPanel({ initialPartnerId = '' }: { initialPartnerId?: string }) {
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<'all' | DeliveryWithdrawalStatus>('all');
  const [search, setSearch] = useState(initialPartnerId);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');
  const [actionTarget, setActionTarget] = useState<{
    item: DeliveryWithdrawalRequest;
    action: 'approve' | 'mark_paid' | 'reject';
  } | null>(null);
  const [transactionRef, setTransactionRef] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const { data, isLoading, isFetching, isError, refetch } = useQuery<WithdrawalsResponse>({
    queryKey: ['admin-rider-withdrawals', statusTab, debouncedSearch, methodFilter, dateFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusTab !== 'all') params.set('status', statusTab);
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (methodFilter !== 'all') params.set('payoutMethod', methodFilter);
      buildDateQueryParams(params, dateFilter);
      const resp = await api.get(`/admin/delivery/withdrawals?${params.toString()}`);
      return resp.data.data;
    },
    refetchInterval: 30_000,
  });

  const processMutation = useMutation({
    mutationFn: async () => {
      if (!actionTarget) return null;
      const resp = await api.patch(`/admin/delivery/withdrawals/${actionTarget.item.id}`, {
        action: actionTarget.action,
        transactionRef: transactionRef.trim() || undefined,
        adminNote: adminNote.trim() || undefined,
      });
      return resp.data as { success: boolean; message?: string };
    },
    onSuccess: (payload) => {
      queryClient.invalidateQueries({ queryKey: ['admin-rider-withdrawals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-rider-withdrawals-pending'] });
      setActionTarget(null);
      setTransactionRef('');
      setAdminNote('');
      setActionError(null);
      setToast({
        open: true,
        message: payload?.message || 'Withdrawal status updated.',
        severity: 'success',
      });
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } }; message?: string };
      setActionError(
        axiosErr.response?.data?.error?.message || axiosErr.message || 'Failed to update withdrawal.',
      );
    },
  });

  const handleCopy = async (label: string, value?: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setToast({ open: true, message: `${label} copied`, severity: 'success' });
    } catch {
      // Ignore clipboard failure
    }
  };

  const openActionModal = (item: DeliveryWithdrawalRequest, action: 'approve' | 'mark_paid' | 'reject') => {
    setActionError(null);
    setTransactionRef('');
    setAdminNote('');
    setActionTarget({ item, action });
  };

  const summary = data?.summary;
  const items = data?.items || [];

  const filteredItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (statusTab !== 'all' && item.status !== statusTab) return false;
      if (methodFilter !== 'all' && item.payoutMethod !== methodFilter) return false;
      if (!matchesDateFilter(item.requestedAt || item.createdAt, dateFilter)) return false;
      return matchesSearch(search, [
        item.requestCode,
        item.partnerId,
        item.partnerName,
        item.partnerPhone,
        item.transactionRef,
        item.bankDetailsSnapshot?.upiId,
        item.bankDetailsSnapshot?.accountHolderName,
        item.bankDetailsSnapshot?.accountNumber,
      ]);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.requestedAt || a.createdAt || 0).getTime() - new Date(b.requestedAt || b.createdAt || 0).getTime();
      }
      if (sortBy === 'amount_desc') return Number(b.amountPaise || 0) - Number(a.amountPaise || 0);
      if (sortBy === 'amount_asc') return Number(a.amountPaise || 0) - Number(b.amountPaise || 0);
      return new Date(b.requestedAt || b.createdAt || 0).getTime() - new Date(a.requestedAt || a.createdAt || 0).getTime();
    });
  }, [items, statusTab, methodFilter, dateFilter, search, sortBy]);

  const withdrawalsPagination = usePagination(filteredItems, 10);

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderLeft: '3px solid #F59E0B', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              PENDING REQUESTS ({summary?.pendingCount ?? 0})
            </Typography>
            <Typography variant="h5" fontWeight={900} color="warning.dark">
              {formatRupees(summary?.pendingPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderLeft: '3px solid #2563EB', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              APPROVED ({summary?.approvedCount ?? 0})
            </Typography>
            <Typography variant="h5" fontWeight={900} color="info.dark">
              {formatRupees(summary?.approvedPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderLeft: '3px solid #10B981', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              PAID OUT ({summary?.paidCount ?? 0})
            </Typography>
            <Typography variant="h5" fontWeight={900} color="success.dark">
              {formatRupees(summary?.paidPaise ?? 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>
              REJECTED
            </Typography>
            <Typography variant="h5" fontWeight={900} color="text.secondary">
              {summary?.rejectedCount ?? 0}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      <Paper elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ px: 2, pt: 1, borderBottom: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
          <Tabs
            value={statusTab}
            onChange={(_e, val) => setStatusTab(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, fontWeight: 700, fontSize: '0.8rem' } }}
          >
            <Tab label="All" value="all" />
            <Tab label={`Pending (${summary?.pendingCount ?? 0})`} value="pending" />
            <Tab label={`Approved (${summary?.approvedCount ?? 0})`} value="approved" />
            <Tab label="Paid" value="paid" />
            <Tab label="Rejected" value="rejected" />
          </Tabs>
        </Box>

        <FilterOptions
          variant="embedded"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search request code, rider ID, name, phone, UTR..."
          filters={[
            {
              key: 'payoutMethod',
              label: 'Payout Method',
              type: 'select',
              value: methodFilter,
              onChange: setMethodFilter,
              minWidth: 165,
              options: [
                { value: 'all', label: 'All Methods' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'upi', label: 'UPI' },
              ],
            },
          ]}
          dateFilter={{
            label: 'Requested Date',
            value: dateFilter,
            onChange: setDateFilter,
          }}
          sort={{
            value: sortBy,
            onChange: setSortBy,
            options: [
              { value: 'newest', label: 'Newest First' },
              { value: 'oldest', label: 'Oldest First' },
              { value: 'amount_desc', label: 'Amount: High → Low' },
              { value: 'amount_asc', label: 'Amount: Low → High' },
            ],
          }}
          totalCount={items.length}
          filteredCount={filteredItems.length}
          itemLabel="withdrawals"
          onRefresh={() => refetch()}
          isRefreshing={isFetching}
          onExportCsv={() =>
            exportRowsToCsv(
              'rider-withdrawals',
              [
                { header: 'Request Code', value: (w) => w.requestCode },
                { header: 'Requested At', value: (w) => new Date(w.requestedAt).toLocaleString('en-IN') },
                { header: 'Partner ID', value: (w) => w.partnerId },
                { header: 'Partner Name', value: (w) => w.partnerName },
                { header: 'Amount (INR)', value: (w) => (w.amountPaise / 100).toFixed(2) },
                { header: 'Method', value: (w) => w.payoutMethod },
                { header: 'Status', value: (w) => w.status },
                { header: 'UTR / Ref', value: (w) => w.transactionRef || '' },
              ],
              filteredItems,
            )
          }
          exportDisabled={filteredItems.length === 0}
        />

        {isError ? (
          <Alert severity="error" sx={{ m: 2 }}>
            Failed to load rider withdrawal requests. Try refreshing.
          </Alert>
        ) : isLoading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <CircularProgress />
          </Box>
        ) : filteredItems.length === 0 ? (
          <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} color="text.secondary">
              No withdrawal requests match the current filter
            </Typography>
          </Box>
        ) : (
          <>
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Request</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Rider</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Amount</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Payout Destination (Bank / UPI)</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Status / UTR</TableCell>
                  <TableCell sx={{ fontWeight: 800, textAlign: 'right' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {withdrawalsPagination.paginatedRows.map((item) => {
                  const cfg = STATUS_CFG[item.status] || STATUS_CFG.pending;
                  const bank = item.bankDetailsSnapshot || {};
                  return (
                    <TableRow key={item.id} hover>
                      <TableCell>
                        <Typography variant="subtitle2" fontWeight={800}>
                          {item.requestCode}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {new Date(item.requestedAt).toLocaleString('en-IN')}
                        </Typography>
                        {item.riderNote && (
                          <Typography variant="caption" sx={{ color: '#475569', fontStyle: 'italic' }}>
                            “{item.riderNote}”
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="subtitle2" fontWeight={800}>
                          {item.partnerName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {item.partnerId} {item.partnerPhone ? `• ${item.partnerPhone}` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="subtitle1" fontWeight={900} color="#0f172a">
                          {formatRupees(item.amountPaise)}
                        </Typography>
                        <Chip
                          size="small"
                          icon={item.payoutMethod === 'upi' ? <UpiIcon sx={{ fontSize: '13px !important' }} /> : <BankIcon sx={{ fontSize: '13px !important' }} />}
                          label={item.payoutMethod === 'upi' ? 'UPI' : 'BANK TRANSFER'}
                          variant="outlined"
                          sx={{ height: 20, fontSize: 10, fontWeight: 800, mt: 0.4 }}
                        />
                      </TableCell>
                      <TableCell>
                        {item.payoutMethod === 'upi' ? (
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Typography variant="body2" fontWeight={700}>
                              {bank.upiId || '—'}
                            </Typography>
                            {bank.upiId && (
                              <Tooltip title="Copy UPI ID">
                                <IconButton size="small" onClick={() => handleCopy('UPI ID', bank.upiId)}>
                                  <CopyIcon sx={{ fontSize: 14 }} />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Stack>
                        ) : (
                          <Box>
                            <Typography variant="body2" fontWeight={800}>
                              {bank.accountHolderName || '—'}
                            </Typography>
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                                A/C: {bank.accountNumber || '—'}
                              </Typography>
                              {bank.accountNumber && (
                                <Tooltip title="Copy Account Number">
                                  <IconButton size="small" onClick={() => handleCopy('Account Number', bank.accountNumber)}>
                                    <CopyIcon sx={{ fontSize: 13 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Stack>
                            <Stack direction="row" spacing={0.5} alignItems="center">
                              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                                IFSC: {bank.ifscCode || '—'}
                              </Typography>
                              {bank.ifscCode && (
                                <Tooltip title="Copy IFSC">
                                  <IconButton size="small" onClick={() => handleCopy('IFSC Code', bank.ifscCode)}>
                                    <CopyIcon sx={{ fontSize: 13 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Stack>
                          </Box>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={cfg.color}
                          label={cfg.label}
                          sx={{ fontWeight: 800, fontSize: 10 }}
                        />
                        {item.transactionRef && (
                          <Typography variant="caption" display="block" sx={{ mt: 0.5, fontWeight: 700, color: '#047857' }}>
                            UTR: {item.transactionRef}
                          </Typography>
                        )}
                        {item.adminNote && (
                          <Typography variant="caption" display="block" sx={{ color: '#475569', mt: 0.25 }}>
                            {item.adminNote}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ textAlign: 'right' }}>
                        <Stack direction="row" spacing={0.75} justifyContent="flex-end">
                          {item.status === 'pending' && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="info"
                              startIcon={<ApproveIcon sx={{ fontSize: '15px !important' }} />}
                              onClick={() => openActionModal(item, 'approve')}
                              sx={{ fontSize: '0.72rem', fontWeight: 700 }}
                            >
                              Approve
                            </Button>
                          )}
                          {(item.status === 'pending' || item.status === 'approved') && (
                            <>
                              <Button
                                size="small"
                                variant="contained"
                                color="success"
                                startIcon={<PaidIcon sx={{ fontSize: '15px !important' }} />}
                                onClick={() => openActionModal(item, 'mark_paid')}
                                sx={{ fontSize: '0.72rem', fontWeight: 800 }}
                              >
                                Mark Paid
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                startIcon={<RejectIcon sx={{ fontSize: '15px !important' }} />}
                                onClick={() => openActionModal(item, 'reject')}
                                sx={{ fontSize: '0.72rem', fontWeight: 700 }}
                              >
                                Reject
                              </Button>
                            </>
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
            count={withdrawalsPagination.totalCount}
            page={withdrawalsPagination.page}
            rowsPerPage={withdrawalsPagination.rowsPerPage}
            onPageChange={withdrawalsPagination.setPage}
            onRowsPerPageChange={withdrawalsPagination.setRowsPerPage}
          />
          </>
        )}
      </Paper>

      {/* Action Modal */}
      <Dialog
        open={Boolean(actionTarget)}
        onClose={() => !processMutation.isPending && setActionTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          {actionTarget?.action === 'mark_paid'
            ? `Record Payout — ${actionTarget.item.requestCode}`
            : actionTarget?.action === 'approve'
              ? `Approve Request — ${actionTarget.item.requestCode}`
              : `Reject Request — ${actionTarget?.item.requestCode}`}
        </DialogTitle>
        <DialogContent dividers>
          {actionTarget && (
            <Stack spacing={2}>
              {actionError && <Alert severity="error">{actionError}</Alert>}
              <Alert severity={actionTarget.action === 'reject' ? 'warning' : 'info'}>
                Rider: <strong>{actionTarget.item.partnerName}</strong> ({actionTarget.item.partnerId}) • Amount:{' '}
                <strong>{formatRupees(actionTarget.item.amountPaise)}</strong>
              </Alert>

              {actionTarget.action === 'mark_paid' && (
                <TextField
                  fullWidth
                  required
                  size="small"
                  label="UTR / Bank / UPI Transaction Reference"
                  placeholder="e.g. UTR432198765432"
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  autoFocus
                />
              )}

              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                required={actionTarget.action === 'reject'}
                label={actionTarget.action === 'reject' ? 'Rejection Reason (Shown to Rider)' : 'Admin Note (Optional)'}
                placeholder={
                  actionTarget.action === 'reject'
                    ? 'e.g. Bank account IFSC mismatch — please contact support'
                    : 'Optional payout remarks'
                }
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setActionTarget(null)} disabled={processMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color={actionTarget?.action === 'reject' ? 'error' : actionTarget?.action === 'mark_paid' ? 'success' : 'primary'}
            disabled={processMutation.isPending}
            onClick={() => processMutation.mutate()}
            sx={{ fontWeight: 800 }}
          >
            {processMutation.isPending
              ? 'Saving...'
              : actionTarget?.action === 'mark_paid'
                ? 'Confirm Paid'
                : actionTarget?.action === 'approve'
                  ? 'Approve Request'
                  : 'Reject Request'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={3500}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast((t) => ({ ...t, open: false }))}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
