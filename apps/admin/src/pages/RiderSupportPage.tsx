import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  AddPhotoAlternate as PhotoIcon,
  CheckCircle as ResolveIcon,
  Close as CloseIcon,
  MarkUnreadChatAlt as UnreadIcon,
  OpenInNew as OpenIcon,
  Refresh as RefreshIcon,
  Send as SendIcon,
  SupportAgent as SupportIcon,
  Visibility as ViewIcon,
} from '@mui/icons-material';
import type {
  RiderSupportCategory,
  RiderSupportCounts,
  RiderSupportPriority,
  RiderSupportStatus,
  RiderSupportTicket,
} from '@ornate/types';
import api from '../api/client';
import FilterOptions from '../components/FilterOptions';
import { TablePaginationBar, usePagination } from '../components/PaginatedTable';
import {
  buildDateQueryParams,
  DEFAULT_DATE_FILTER,
  matchesDateFilter,
  matchesSearch,
  useDebouncedValue,
  type DateFilterValue,
} from '../utils/tableFilters';

const CATEGORY_LABELS: Record<RiderSupportCategory, string> = {
  order_delivery: 'Order / Delivery Issue',
  payout_cod: 'Earnings / Payout / COD',
  profile_kyc_change: 'Profile / Bank / KYC Update',
  app_technical: 'App Bug / Bell / GPS / Update',
  safety_incident: 'Safety / Emergency',
  general: 'General Query',
};

const STATUS_META: Record<
  RiderSupportStatus,
  { label: string; color: 'warning' | 'info' | 'error' | 'success' | 'default' }
> = {
  open: { label: 'Open', color: 'warning' },
  in_progress: { label: 'In Progress', color: 'info' },
  waiting_on_rider: { label: 'Waiting on Rider', color: 'error' },
  resolved: { label: 'Resolved', color: 'success' },
  closed: { label: 'Closed', color: 'default' },
};

const PRIORITY_COLORS: Record<RiderSupportPriority, 'default' | 'info' | 'warning' | 'error'> = {
  low: 'default',
  normal: 'info',
  high: 'warning',
  urgent: 'error',
};

export default function RiderSupportPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');

  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [editStatus, setEditStatus] = useState<RiderSupportStatus>('open');
  const [editPriority, setEditPriority] = useState<RiderSupportPriority>('normal');
  const [resolutionNote, setResolutionNote] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const { data, isLoading, isFetching, refetch } = useQuery<{
    items: RiderSupportTicket[];
    counts: RiderSupportCounts;
  }>({
    queryKey: ['admin-rider-support', statusFilter, categoryFilter, priorityFilter, unreadOnly, debouncedSearch, dateFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (categoryFilter !== 'all') params.append('category', categoryFilter);
      if (priorityFilter !== 'all') params.append('priority', priorityFilter);
      if (unreadOnly) params.append('unreadOnly', 'true');
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      buildDateQueryParams(params, dateFilter);
      const resp = await api.get(`/admin/delivery-support?${params.toString()}`);
      return resp.data.data;
    },
    refetchInterval: 25_000,
  });

  const { data: activeTicket, isLoading: isTicketLoading } = useQuery<RiderSupportTicket>({
    queryKey: ['admin-rider-support-ticket', activeTicketId],
    queryFn: async () => {
      const resp = await api.get(`/admin/delivery-support/${activeTicketId}`);
      const t = resp.data.data as RiderSupportTicket;
      setEditStatus(t.status);
      setEditPriority(t.priority);
      setResolutionNote(t.resolutionNote || '');
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support'] });
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support-unread'] });
      return t;
    },
    enabled: Boolean(activeTicketId),
  });

  const updateMetaMutation = useMutation({
    mutationFn: async (payload: { status: RiderSupportStatus; priority: RiderSupportPriority; resolutionNote: string }) => {
      const resp = await api.patch(`/admin/delivery-support/${activeTicketId}`, payload);
      return resp.data.data as RiderSupportTicket;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin-rider-support-ticket', activeTicketId], updated);
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support'] });
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support-unread'] });
      setToast({ open: true, message: 'Ticket status & metadata updated.', severity: 'success' });
    },
    onError: (err: any) => {
      setToast({
        open: true,
        message: err?.response?.data?.error?.message || 'Failed to update ticket.',
        severity: 'error',
      });
    },
  });

  const replyMutation = useMutation({
    mutationFn: async (opts: { targetStatus?: RiderSupportStatus }) => {
      const formData = new FormData();
      if (replyText.trim()) formData.append('message', replyText.trim());
      if (opts.targetStatus) formData.append('status', opts.targetStatus);
      if (opts.targetStatus === 'resolved' && resolutionNote.trim()) {
        formData.append('resolutionNote', resolutionNote.trim());
      } else if (opts.targetStatus === 'resolved' && replyText.trim()) {
        formData.append('resolutionNote', replyText.trim());
      }
      replyFiles.slice(0, 3).forEach((f) => formData.append('attachments', f));

      const resp = await api.post(`/admin/delivery-support/${activeTicketId}/messages`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return resp.data.data as RiderSupportTicket;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin-rider-support-ticket', activeTicketId], updated);
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support'] });
      queryClient.invalidateQueries({ queryKey: ['admin-rider-support-unread'] });
      setEditStatus(updated.status);
      setEditPriority(updated.priority);
      setResolutionNote(updated.resolutionNote || '');
      setReplyText('');
      setReplyFiles([]);
      setToast({ open: true, message: 'Reply sent to rider.', severity: 'success' });
    },
    onError: (err: any) => {
      setToast({
        open: true,
        message: err?.response?.data?.error?.message || 'Failed to send reply.',
        severity: 'error',
      });
    },
  });

  const handleOpenTicket = (ticket: RiderSupportTicket) => {
    setEditStatus(ticket.status);
    setEditPriority(ticket.priority);
    setResolutionNote(ticket.resolutionNote || '');
    setReplyText('');
    setReplyFiles([]);
    setActiveTicketId(ticket.id);
  };

  const counts = data?.counts || {
    total: 0,
    open: 0,
    in_progress: 0,
    waiting_on_rider: 0,
    resolved: 0,
    closed: 0,
    unread: 0,
  };
  const items = data?.items || [];

  const filteredItems = useMemo(() => {
    const PRIORITY_WEIGHT: Record<string, number> = { urgent: 4, high: 3, normal: 2, low: 1 };
    const filtered = items.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (unreadOnly && !t.hasUnreadRiderMessage) return false;
      if (!matchesDateFilter(t.lastMessageAt || t.createdAt, dateFilter)) return false;

      return matchesSearch(search, [
        t.ticketNumber,
        t.partnerName,
        t.partnerCode,
        t.partnerMobile,
        t.subject,
        t.relatedOrderNumber,
        CATEGORY_LABELS[t.category],
      ]);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.lastMessageAt || a.createdAt || 0).getTime() - new Date(b.lastMessageAt || b.createdAt || 0).getTime();
      }
      if (sortBy === 'priority_desc') {
        return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      }
      return new Date(b.lastMessageAt || b.createdAt || 0).getTime() - new Date(a.lastMessageAt || a.createdAt || 0).getTime();
    });
  }, [items, statusFilter, categoryFilter, priorityFilter, unreadOnly, dateFilter, search, sortBy]);

  const ticketsPagination = usePagination(filteredItems, 10);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 1.5 }}>
        <Box>
          <Typography variant="h4" fontWeight={900} letterSpacing="-0.02em">
            Rider Support &amp; Queries
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage delivery partner issues, payout disputes, app bugs, and locked profile / KYC correction requests
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={isFetching ? <CircularProgress size={16} /> : <RefreshIcon />}
          onClick={() => refetch()}
          disabled={isFetching}
          sx={{ fontWeight: 700, borderRadius: 2 }}
        >
          Refresh
        </Button>
      </Box>

      {/* KPI Strip */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'Open Queue', val: counts.open, color: '#D97706', bg: 'rgba(245, 158, 11, 0.1)' },
          { label: 'In Progress', val: counts.in_progress, color: '#2563EB', bg: 'rgba(59, 130, 246, 0.1)' },
          { label: 'Waiting on Rider', val: counts.waiting_on_rider, color: '#DC2626', bg: 'rgba(239, 68, 68, 0.1)' },
          { label: 'Resolved / Closed', val: counts.resolved + counts.closed, color: '#059669', bg: 'rgba(16, 185, 129, 0.1)' },
          { label: 'Unread Replies', val: counts.unread, color: '#FF7900', bg: 'rgba(255, 121, 0, 0.12)' },
        ].map((kpi) => (
          <Grid item xs={6} sm={4} md={2.4} key={kpi.label}>
            <Card elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
              <CardContent sx={{ py: 1.75 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                  {kpi.label}
                </Typography>
                <Typography variant="h5" fontWeight={900} sx={{ color: kpi.color, mt: 0.25 }}>
                  {kpi.val}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Filters */}
      <FilterOptions
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search ticket #, rider ID, name, mobile, order #..."
        filters={[
          {
            key: 'status',
            label: 'Status',
            type: 'select',
            value: statusFilter,
            onChange: setStatusFilter,
            minWidth: 160,
            options: [
              { value: 'all', label: 'All Statuses' },
              { value: 'open', label: 'Open' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'waiting_on_rider', label: 'Waiting on Rider' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'closed', label: 'Closed' },
            ],
          },
          {
            key: 'category',
            label: 'Category',
            type: 'select',
            value: categoryFilter,
            onChange: setCategoryFilter,
            minWidth: 200,
            options: [
              { value: 'all', label: 'All Categories' },
              ...(Object.keys(CATEGORY_LABELS) as RiderSupportCategory[]).map((cat) => ({
                value: cat,
                label: CATEGORY_LABELS[cat],
              })),
            ],
          },
          {
            key: 'priority',
            label: 'Priority',
            type: 'select',
            value: priorityFilter,
            onChange: setPriorityFilter,
            minWidth: 145,
            options: [
              { value: 'all', label: 'All Priorities' },
              { value: 'urgent', label: 'Urgent' },
              { value: 'high', label: 'High' },
              { value: 'normal', label: 'Normal' },
              { value: 'low', label: 'Low' },
            ],
          },
          {
            key: 'unread',
            label: 'Unread Only',
            type: 'toggle',
            value: unreadOnly,
            onChange: setUnreadOnly,
            icon: <UnreadIcon fontSize="small" />,
            count: counts.unread,
          },
        ]}
        dateFilter={{
          label: 'Last Activity',
          value: dateFilter,
          onChange: setDateFilter,
        }}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { value: 'newest', label: 'Latest Activity' },
            { value: 'oldest', label: 'Oldest Activity' },
            { value: 'priority_desc', label: 'Highest Priority' },
          ],
        }}
        totalCount={items.length}
        filteredCount={filteredItems.length}
        itemLabel="tickets"
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
      />

      {/* Tickets Table */}
      <Paper elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 2.5, overflow: 'hidden' }}>
        {isLoading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <CircularProgress />
          </Box>
        ) : filteredItems.length === 0 ? (
          <Box sx={{ py: 8, textAlign: 'center' }}>
            <SupportIcon sx={{ fontSize: 48, color: '#CBD5E1', mb: 1 }} />
            <Typography variant="h6" fontWeight={700}>
              No matching rider support queries
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Queries raised from the E-Shopy Rider Android App appear here immediately.
            </Typography>
          </Box>
        ) : (
          <>
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Ticket #</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Rider</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Subject &amp; Category</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Priority</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Last Activity</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 800 }}>
                    Action
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ticketsPagination.paginatedRows.map((ticket) => {
                  const st = STATUS_META[ticket.status] || STATUS_META.open;
                  return (
                    <TableRow
                      key={ticket.id}
                      hover
                      onClick={() => handleOpenTicket(ticket)}
                      sx={{
                        cursor: 'pointer',
                        bgcolor: ticket.hasUnreadRiderMessage ? 'rgba(255, 121, 0, 0.06)' : 'inherit',
                      }}
                    >
                      <TableCell>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Typography variant="body2" fontWeight={800}>
                            {ticket.ticketNumber}
                          </Typography>
                          {ticket.hasUnreadRiderMessage && (
                            <Chip size="small" label="NEW" color="warning" sx={{ height: 18, fontSize: 10, fontWeight: 800 }} />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={700}>
                          {ticket.partnerName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {ticket.partnerCode} • {ticket.partnerMobile}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 340 }}>
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {ticket.subject}
                        </Typography>
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.25 }}>
                          <Typography variant="caption" color="text.secondary">
                            {CATEGORY_LABELS[ticket.category]}
                          </Typography>
                          {ticket.relatedOrderNumber && (
                            <Chip size="small" variant="outlined" label={ticket.relatedOrderNumber} sx={{ height: 18, fontSize: 10 }} />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={ticket.priority.toUpperCase()}
                          color={PRIORITY_COLORS[ticket.priority]}
                          variant={ticket.priority === 'low' ? 'outlined' : 'filled'}
                          sx={{ fontWeight: 800, fontSize: 10 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={st.label} color={st.color} sx={{ fontWeight: 800, fontSize: 11 }} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(ticket.lastMessageAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<ViewIcon />}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenTicket(ticket);
                          }}
                        >
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePaginationBar
            count={ticketsPagination.totalCount}
            page={ticketsPagination.page}
            rowsPerPage={ticketsPagination.rowsPerPage}
            onPageChange={ticketsPagination.setPage}
            onRowsPerPageChange={ticketsPagination.setRowsPerPage}
          />
          </>
        )}
      </Paper>

      {/* Ticket Detail & Resolution Dialog */}
      <Dialog
        open={Boolean(activeTicketId)}
        onClose={() => setActiveTicketId(null)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        <DialogTitle sx={{ fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <SupportIcon color="primary" />
            <span>{activeTicket ? `${activeTicket.ticketNumber} — ${activeTicket.subject}` : 'Loading Ticket...'}</span>
          </Stack>
          <IconButton size="small" onClick={() => setActiveTicketId(null)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {isTicketLoading || !activeTicket ? (
            <Box sx={{ py: 6, textAlign: 'center' }}>
              <CircularProgress />
            </Box>
          ) : (
            <Stack spacing={2.25}>
              {/* Rider & Order Context Strip */}
              <Paper elevation={0} sx={{ p: 1.75, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 2 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5}>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={800}>
                      {activeTicket.partnerName} ({activeTicket.partnerCode})
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Mobile: {activeTicket.partnerMobile}
                      {activeTicket.partnerSnapshot
                        ? ` • Vehicle: ${(activeTicket.partnerSnapshot.vehicleType || 'bike').toUpperCase()} (${activeTicket.partnerSnapshot.vehicleNumber || '-'}) • KYC: ${(activeTicket.partnerSnapshot.kycStatus || 'unverified').toUpperCase()}`
                        : ''}
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    endIcon={<OpenIcon fontSize="small" />}
                    onClick={() => {
                      const code = activeTicket.partnerCode;
                      setActiveTicketId(null);
                      navigate(`/delivery-partners?partnerId=${encodeURIComponent(code)}`);
                    }}
                    sx={{ fontWeight: 700 }}
                  >
                    Open / Edit Partner in Fleet
                  </Button>
                </Stack>

                {(activeTicket.relatedOrderNumber || activeTicket.requestedFieldChange?.fieldGroup) && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1.25 }}>
                    {activeTicket.relatedOrderNumber && (
                      <Chip size="small" color="primary" label={`Order: ${activeTicket.relatedOrderNumber}`} />
                    )}
                    {activeTicket.requestedFieldChange?.fieldGroup && (
                      <Chip
                        size="small"
                        color="warning"
                        label={`Requested Edit (${activeTicket.requestedFieldChange.fieldGroup}): ${
                          activeTicket.requestedFieldChange.requestedValue || 'See description'
                        }`}
                      />
                    )}
                  </Stack>
                )}
              </Paper>

              {/* Status / Priority Controls */}
              <Grid container spacing={1.5} alignItems="center">
                <Grid item xs={12} sm={3.5}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as RiderSupportStatus)}
                  >
                    <MenuItem value="open">Open</MenuItem>
                    <MenuItem value="in_progress">In Progress</MenuItem>
                    <MenuItem value="waiting_on_rider">Waiting on Rider</MenuItem>
                    <MenuItem value="resolved">Resolved</MenuItem>
                    <MenuItem value="closed">Closed</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Priority"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as RiderSupportPriority)}
                  >
                    <MenuItem value="low">Low</MenuItem>
                    <MenuItem value="normal">Normal</MenuItem>
                    <MenuItem value="high">High</MenuItem>
                    <MenuItem value="urgent">Urgent</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={3.5}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Resolution Note"
                    placeholder="Shown on resolved ticket..."
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12} sm={2}>
                  <Button
                    fullWidth
                    variant="outlined"
                    disabled={updateMetaMutation.isPending}
                    onClick={() =>
                      updateMetaMutation.mutate({
                        status: editStatus,
                        priority: editPriority,
                        resolutionNote,
                      })
                    }
                    sx={{ fontWeight: 700, height: 40 }}
                  >
                    Save
                  </Button>
                </Grid>
              </Grid>

              {/* Messages Timeline */}
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  border: '1px solid #e2e8f0',
                  borderRadius: 2,
                  maxHeight: 340,
                  overflowY: 'auto',
                  bgcolor: '#fafafa',
                }}
              >
                <Stack spacing={1.5}>
                  {activeTicket.messages.map((msg, i) => {
                    if (msg.senderRole === 'system') {
                      return (
                        <Divider key={msg.id || i}>
                          <Typography variant="caption" color="text.secondary">
                            {msg.message}
                          </Typography>
                        </Divider>
                      );
                    }
                    const isAdmin = msg.senderRole === 'admin';
                    return (
                      <Box
                        key={msg.id || i}
                        sx={{
                          alignSelf: isAdmin ? 'flex-end' : 'flex-start',
                          maxWidth: '82%',
                          p: 1.5,
                          borderRadius: 2,
                          bgcolor: isAdmin ? '#EFF6FF' : '#FFFFFF',
                          border: `1px solid ${isAdmin ? '#BFDBFE' : '#E2E8F0'}`,
                        }}
                      >
                        <Stack direction="row" spacing={2} justifyContent="space-between" sx={{ mb: 0.5 }}>
                          <Typography variant="caption" fontWeight={800} color={isAdmin ? 'primary.dark' : '#C2410C'}>
                            {isAdmin ? `${msg.senderName} (Support)` : `${msg.senderName} (Rider)`}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(msg.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                          {msg.message}
                        </Typography>
                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
                            {msg.attachments.map((att, idx) => (
                              <Box
                                key={`${att.url}-${idx}`}
                                component="img"
                                src={att.url}
                                alt={att.name || 'Attachment'}
                                onClick={() => setPreviewImageUrl(att.url)}
                                sx={{
                                  width: 68,
                                  height: 68,
                                  objectFit: 'cover',
                                  borderRadius: 1.5,
                                  border: '1px solid #cbd5e1',
                                  cursor: 'pointer',
                                }}
                              />
                            ))}
                          </Stack>
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              </Paper>

              {/* Reply Input */}
              <Box sx={{ p: 1.75, border: '1px solid #e2e8f0', borderRadius: 2, bgcolor: '#ffffff' }}>
                <TextField
                  fullWidth
                  multiline
                  minRows={2}
                  placeholder="Write reply to rider..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  sx={{ mb: 1.25 }}
                />
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Button
                    component="label"
                    size="small"
                    variant="outlined"
                    startIcon={<PhotoIcon />}
                    disabled={replyFiles.length >= 3}
                  >
                    Attach ({replyFiles.length}/3)
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => {
                        if (!e.target.files) return;
                        const picked = Array.from(e.target.files).filter((f) => f.type.startsWith('image/'));
                        setReplyFiles((prev) => [...prev, ...picked].slice(0, 3));
                      }}
                    />
                  </Button>

                  <Stack direction="row" spacing={1} flexWrap="wrap">
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={replyMutation.isPending || (!replyText.trim() && replyFiles.length === 0)}
                      onClick={() => replyMutation.mutate({ targetStatus: 'waiting_on_rider' })}
                    >
                      Reply &amp; Ask Rider
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="success"
                      startIcon={<ResolveIcon />}
                      disabled={replyMutation.isPending || (!replyText.trim() && replyFiles.length === 0)}
                      onClick={() => replyMutation.mutate({ targetStatus: 'resolved' })}
                    >
                      Reply &amp; Resolve
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      endIcon={<SendIcon />}
                      disabled={replyMutation.isPending || (!replyText.trim() && replyFiles.length === 0)}
                      onClick={() => replyMutation.mutate({})}
                    >
                      {replyMutation.isPending ? 'Sending...' : 'Send Reply'}
                    </Button>
                  </Stack>
                </Stack>
                {replyFiles.length > 0 && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
                    {replyFiles.map((f, idx) => (
                      <Chip
                        key={`${f.name}-${idx}`}
                        size="small"
                        label={f.name}
                        onDelete={() => setReplyFiles((prev) => prev.filter((_, i) => i !== idx))}
                      />
                    ))}
                  </Stack>
                )}
              </Box>
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setActiveTicketId(null)}>Close Window</Button>
        </DialogActions>
      </Dialog>

      {/* Attachment Lightbox */}
      <Dialog open={Boolean(previewImageUrl)} onClose={() => setPreviewImageUrl(null)} maxWidth="md" fullWidth>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 1 }}>
          <IconButton onClick={() => setPreviewImageUrl(null)}>
            <CloseIcon />
          </IconButton>
        </Box>
        <DialogContent sx={{ pt: 0, textAlign: 'center' }}>
          {previewImageUrl && (
            <Box
              component="img"
              src={previewImageUrl}
              alt="Support attachment"
              sx={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 2 }}
            />
          )}
        </DialogContent>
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
