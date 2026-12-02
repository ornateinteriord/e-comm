import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  IconButton,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import {
  AccountTree as TreeIcon,
  KeyboardArrowDown as ExpandDownIcon,
  KeyboardArrowRight as ExpandRightIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import api from '../api/client';
import LevelTokenCoinBadge from '../components/members-overview/LevelTokenCoinBadge';
import LevelTokenTreeView from '../components/members-overview/LevelTokenTreeView';
import CommissionTreeView from '../components/members-overview/CommissionTreeView';
import FilterOptions from '../components/FilterOptions';
import {
  buildDateQueryParams,
  DEFAULT_DATE_FILTER,
  exportRowsToCsv,
  matchesDateFilter,
  useDebouncedValue,
  type DateFilterValue,
} from '../utils/tableFilters';
import type {
  CommissionOverviewOrderItem,
  MemberOverviewItem,
  PaginationMeta,
} from '@ornate/types';

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const DISPLAY = '"Plus Jakarta Sans", "Inter", sans-serif';

interface MembersOverviewListResponse {
  items: MemberOverviewItem[];
  pagination: PaginationMeta;
  summary: {
    totalMembers: number;
    customerReferredCount: number;
    vendorReferredCount: number;
    membersWithGrowthCount: number;
    recordedEventsCount: number;
  };
}

interface CommissionsOverviewListResponse {
  items: CommissionOverviewOrderItem[];
  pagination: PaginationMeta;
  summary: {
    totalOrders: number;
    processedOrdersCount: number;
    paidOrdersCount: number;
    totalSalesRupees: number;
    totalCreditedCommissionRupees: number;
    totalCreditedRecords: number;
  };
}

function fmt(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function MembersOverviewPage() {
  const [activeTab, setActiveTab] = useState<'level-token' | 'commission'>('level-token');

  // Tab 1 state
  const [memberSearch, setMemberSearch] = useState('');
  const debouncedMemberSearch = useDebouncedValue(memberSearch, 300);
  const [memberFilter, setMemberFilter] = useState<'all' | 'customer_referred' | 'vendor_referred' | 'with_growth' | 'no_growth'>('all');
  const [memberDateFilter, setMemberDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [memberSort, setMemberSort] = useState('newest');
  const [memberPage, setMemberPage] = useState(1);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);

  // Tab 2 state
  const [commSearch, setCommSearch] = useState('');
  const debouncedCommSearch = useDebouncedValue(commSearch, 300);
  const [commStatusFilter, setCommStatusFilter] = useState<'all' | 'processed' | 'paid_pending' | 'unpaid' | 'zero_margin'>('all');
  const [commDateFilter, setCommDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [commSort, setCommSort] = useState('newest');
  const [commPage, setCommPage] = useState(1);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  useEffect(() => {
    setMemberPage(1);
  }, [debouncedMemberSearch, memberFilter, memberDateFilter, memberSort]);

  useEffect(() => {
    setCommPage(1);
  }, [debouncedCommSearch, commStatusFilter, commDateFilter, commSort]);

  const membersQuery = useQuery<MembersOverviewListResponse>({
    queryKey: ['admin-members-overview-list', memberPage, debouncedMemberSearch, memberFilter, memberDateFilter, memberSort],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(memberPage),
        limit: '15',
        filter: memberFilter,
        sort: memberSort,
      });
      if (debouncedMemberSearch.trim()) {
        params.set('search', debouncedMemberSearch.trim());
      }
      buildDateQueryParams(params, memberDateFilter);
      const { data } = await api.get(`/admin/customers/members-overview?${params.toString()}`);
      return data.data;
    },
  });

  const commissionsQuery = useQuery<CommissionsOverviewListResponse>({
    queryKey: ['admin-commissions-overview-list', commPage, debouncedCommSearch, commStatusFilter, commDateFilter, commSort],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(commPage),
        limit: '15',
        status: commStatusFilter,
        sort: commSort,
      });
      if (debouncedCommSearch.trim()) {
        params.set('search', debouncedCommSearch.trim());
      }
      buildDateQueryParams(params, commDateFilter);
      const { data } = await api.get(`/admin/orders/commissions-overview?${params.toString()}`);
      return data.data;
    },
    enabled: activeTab === 'commission',
  });

  const visibleMembers = useMemo(() => {
    const raw = membersQuery.data?.items || [];
    return raw.filter((m) => matchesDateFilter(m.createdAt, memberDateFilter));
  }, [membersQuery.data?.items, memberDateFilter]);

  const visibleCommissions = useMemo(() => {
    const raw = commissionsQuery.data?.items || [];
    return raw.filter((o) => matchesDateFilter(o.createdAt, commDateFilter));
  }, [commissionsQuery.data?.items, commDateFilter]);

  const toggleMemberTree = (id: string) => {
    setExpandedMemberId((prev) => (prev === id ? null : id));
  };

  const toggleOrderTree = (id: string) => {
    setExpandedOrderId((prev) => (prev === id ? null : id));
  };

  const memberSummary = membersQuery.data?.summary;
  const commSummary = commissionsQuery.data?.summary;

  return (
    <Box sx={{ width: '100%' }}>
      {/* Clean Header + Tabs */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 2,
          mb: 2.5,
        }}
      >
        <Typography
          variant="h5"
          sx={{ fontFamily: DISPLAY, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}
        >
          Members Overview
        </Typography>

        <Paper
          elevation={0}
          sx={{
            p: 0.4,
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            bgcolor: '#ffffff',
            maxWidth: '100%',
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, val) => setActiveTab(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 36,
              '& .MuiTabs-indicator': {
                height: '100%',
                borderRadius: '6px',
                bgcolor: '#0f172a',
                zIndex: 0,
              },
              '& .MuiTab-root': {
                minHeight: 36,
                px: 2,
                zIndex: 1,
                textTransform: 'none',
                fontWeight: 800,
                fontSize: '0.84rem',
                color: '#475569',
                borderRadius: '6px',
                '&.Mui-selected': {
                  color: '#ffffff',
                },
              },
            }}
          >
            <Tab
              value="level-token"
              label={`1. Level & Token${memberSummary ? ` (${memberSummary.totalMembers})` : ''}`}
            />
            <Tab
              value="commission"
              label={`2. Commission${commSummary ? ` (${commSummary.totalOrders})` : ''}`}
            />
          </Tabs>
        </Paper>
      </Box>

      {/* ============================================================
          TAB 1: LEVEL & TOKEN
         ============================================================ */}
      {activeTab === 'level-token' && (
        <Box>
          <FilterOptions
            mb={2}
            search={memberSearch}
            onSearchChange={setMemberSearch}
            searchPlaceholder="Search mobile number, member ID, user ID, email..."
            filters={[
              {
                key: 'referralType',
                label: 'Referral',
                type: 'chips',
                value: memberFilter,
                onChange: (val) => setMemberFilter(val as any),
                options: [
                  { value: 'all', label: 'All', count: memberSummary?.totalMembers },
                  { value: 'customer_referred', label: 'Member Referred', count: memberSummary?.customerReferredCount },
                  { value: 'vendor_referred', label: 'Vendor Referred', count: memberSummary?.vendorReferredCount },
                  { value: 'with_growth', label: 'With Growth', count: memberSummary?.membersWithGrowthCount },
                  { value: 'no_growth', label: 'Level 0' },
                ],
              },
            ]}
            dateFilter={{
              label: 'Joined',
              value: memberDateFilter,
              onChange: setMemberDateFilter,
            }}
            sort={{
              value: memberSort,
              onChange: setMemberSort,
              options: [
                { value: 'newest', label: 'Newest Joined' },
                { value: 'oldest', label: 'Oldest Joined' },
                { value: 'level_desc', label: 'Highest Level' },
                { value: 'token_desc', label: 'Most Tokens' },
              ],
            }}
            totalCount={membersQuery.data?.pagination.total}
            filteredCount={visibleMembers.length}
            itemLabel="members on page"
            onRefresh={() => membersQuery.refetch()}
            isRefreshing={membersQuery.isFetching}
            onExportCsv={() =>
              exportRowsToCsv(
                `members-overview-page-${memberPage}`,
                [
                  { header: 'Member ID', value: (m) => m.customerId },
                  { header: 'Name', value: (m) => m.name },
                  { header: 'Mobile', value: (m) => m.mobileNumber || '' },
                  { header: 'Email', value: (m) => m.email },
                  { header: 'Level', value: (m) => m.level },
                  { header: 'Token', value: (m) => m.token },
                  { header: 'Referred By', value: (m) => (m.referrer ? `${m.referrer.name} (${m.referrer.code})` : '') },
                  { header: 'Vendor', value: (m) => (m.vendor ? `${m.vendor.vendorName} (${m.vendor.vendorId})` : '') },
                  { header: 'Joined On', value: (m) => new Date(m.createdAt).toLocaleDateString('en-IN') },
                ],
                visibleMembers,
              )
            }
            exportDisabled={visibleMembers.length === 0}
          />

          {/* Members Table */}
          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', bgcolor: '#ffffff', overflow: 'hidden' }}>
            {membersQuery.isLoading ? (
              <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={26} sx={{ color: '#FF7900' }} />
              </Box>
            ) : membersQuery.isError ? (
              <Box sx={{ p: 3 }}>
                <Alert
                  severity="error"
                  action={
                    <Button size="small" startIcon={<RefreshIcon />} onClick={() => membersQuery.refetch()}>
                      Retry
                    </Button>
                  }
                >
                  {(membersQuery.error as any)?.response?.data?.error?.message || 'Failed to load members.'}
                </Alert>
              </Box>
            ) : visibleMembers.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  No members found.
                </Typography>
              </Box>
            ) : (
              <>
                <TableContainer sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                      <TableRow>
                        <TableCell sx={{ width: 40 }} />
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Member ID</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Member</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Level &amp; Token</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Referred By</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Vendor</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4, textAlign: 'right' }}>Tree View</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {visibleMembers.map((member) => {
                        const isExpanded = expandedMemberId === member.id;
                        return (
                          <React.Fragment key={member.id}>
                            <TableRow
                              hover
                              onClick={() => toggleMemberTree(member.id)}
                              sx={{
                                cursor: 'pointer',
                                bgcolor: isExpanded ? '#fff7ed' : 'inherit',
                                '& td': { borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9', py: 1.25 },
                              }}
                            >
                              <TableCell>
                                <IconButton
                                  size="small"
                                  aria-label={isExpanded ? 'Collapse tree' : 'Expand tree'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleMemberTree(member.id);
                                  }}
                                >
                                  {isExpanded ? (
                                    <ExpandDownIcon fontSize="small" sx={{ color: '#ea580c' }} />
                                  ) : (
                                    <ExpandRightIcon fontSize="small" sx={{ color: '#64748b' }} />
                                  )}
                                </IconButton>
                              </TableCell>

                              <TableCell>
                                <Chip
                                  label={member.customerId}
                                  size="small"
                                  sx={{
                                    fontFamily: MONO,
                                    fontWeight: 800,
                                    fontSize: '0.73rem',
                                    bgcolor: '#0f172a',
                                    color: '#ffffff',
                                  }}
                                />
                                <Typography variant="caption" sx={{ display: 'block', mt: 0.25, color: '#94a3b8', fontSize: '0.68rem' }}>
                                  {new Date(member.createdAt).toLocaleDateString('en-IN')}
                                </Typography>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" fontWeight={800} color="#0f172a">
                                  {member.name}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO, color: '#475569' }}>
                                  {member.mobileNumber || '—'}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', color: '#64748b' }}>
                                  {member.email}
                                </Typography>
                              </TableCell>

                              <TableCell>
                                <Stack direction="row" spacing={1.5} alignItems="center">
                                  <LevelTokenCoinBadge variant="level" value={member.level} size={30} label="LEVEL" />
                                  <LevelTokenCoinBadge variant="token" value={member.token} size={30} label="TOKENS" />
                                </Stack>
                              </TableCell>

                              <TableCell>
                                {member.referrer ? (
                                  <Box>
                                    <Typography variant="body2" fontWeight={700} color="#0f172a">
                                      {member.referrer.name}
                                    </Typography>
                                    <Typography variant="caption" sx={{ fontFamily: MONO, color: '#64748b' }}>
                                      {member.referrer.code} · {member.referrer.type === 'vendor' ? 'Vendor' : 'Member'}
                                    </Typography>
                                  </Box>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">—</Typography>
                                )}
                              </TableCell>

                              <TableCell>
                                {member.vendor ? (
                                  <Box>
                                    <Typography variant="body2" fontWeight={700} color="#0f172a">
                                      {member.vendor.vendorName}
                                    </Typography>
                                    <Typography variant="caption" sx={{ fontFamily: MONO, color: '#4338ca' }}>
                                      {member.vendor.vendorId}
                                      {member.vendor.liveToken !== null ? ` · ${member.vendor.liveToken} Tok` : ''}
                                    </Typography>
                                  </Box>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">—</Typography>
                                )}
                              </TableCell>

                              <TableCell sx={{ textAlign: 'right' }}>
                                <Button
                                  size="small"
                                  variant={isExpanded ? 'contained' : 'outlined'}
                                  startIcon={<TreeIcon fontSize="small" />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleMemberTree(member.id);
                                  }}
                                  sx={{
                                    borderRadius: '6px',
                                    fontWeight: 800,
                                    fontSize: '0.73rem',
                                    bgcolor: isExpanded ? '#FF7900' : 'transparent',
                                    borderColor: isExpanded ? '#FF7900' : '#cbd5e1',
                                    color: isExpanded ? '#ffffff' : '#0f172a',
                                    '&:hover': {
                                      bgcolor: isExpanded ? '#e85d04' : '#f1f5f9',
                                    },
                                  }}
                                >
                                  {isExpanded ? 'Hide' : 'Tree View'}
                                </Button>
                              </TableCell>
                            </TableRow>

                            <TableRow>
                              <TableCell colSpan={7} sx={{ p: 0, borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none' }}>
                                <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                  <LevelTokenTreeView memberId={member.id} />
                                </Collapse>
                              </TableCell>
                            </TableRow>
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>

                <Box
                  sx={{
                    p: 1.5,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    bgcolor: '#f8fafc',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    Page {membersQuery.data.pagination.page} of {Math.max(1, membersQuery.data.pagination.totalPages)} ·{' '}
                    {membersQuery.data.pagination.total} members
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={!membersQuery.data.pagination.hasPrevPage}
                      onClick={() => setMemberPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={!membersQuery.data.pagination.hasNextPage}
                      onClick={() => setMemberPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </Stack>
                </Box>
              </>
            )}
          </Paper>
        </Box>
      )}

      {/* ============================================================
          TAB 2: COMMISSION
         ============================================================ */}
      {activeTab === 'commission' && (
        <Box>
          <FilterOptions
            mb={2}
            search={commSearch}
            onSearchChange={setCommSearch}
            searchPlaceholder="Search order #, product, mobile, member ID, email..."
            filters={[
              {
                key: 'commStatus',
                label: 'Commission Status',
                type: 'chips',
                value: commStatusFilter,
                onChange: (val) => setCommStatusFilter(val as any),
                options: [
                  { value: 'all', label: 'All', count: commSummary?.totalOrders },
                  { value: 'processed', label: 'Credited', count: commSummary?.processedOrdersCount },
                  { value: 'paid_pending', label: 'Pending' },
                  { value: 'unpaid', label: 'Unpaid' },
                  { value: 'zero_margin', label: 'Zero Margin' },
                ],
              },
            ]}
            dateFilter={{
              label: 'Order Date',
              value: commDateFilter,
              onChange: setCommDateFilter,
            }}
            sort={{
              value: commSort,
              onChange: setCommSort,
              options: [
                { value: 'newest', label: 'Newest First' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'amount_desc', label: 'Order Total: High → Low' },
                { value: 'commission_desc', label: 'Commission: High → Low' },
              ],
            }}
            totalCount={commissionsQuery.data?.pagination.total}
            filteredCount={visibleCommissions.length}
            itemLabel="orders on page"
            onRefresh={() => commissionsQuery.refetch()}
            isRefreshing={commissionsQuery.isFetching}
            onExportCsv={() =>
              exportRowsToCsv(
                `commissions-overview-page-${commPage}`,
                [
                  { header: 'Order #', value: (o) => o.orderNumber },
                  { header: 'Date', value: (o) => new Date(o.createdAt).toLocaleDateString('en-IN') },
                  { header: 'Payment Status', value: (o) => o.paymentStatus },
                  { header: 'Member', value: (o) => `${o.customer.name} (${o.customer.customerId})` },
                  { header: 'Grand Total (INR)', value: (o) => o.pricing.grandTotalRupees.toFixed(2) },
                  { header: 'Margin (INR)', value: (o) => o.marginRupees.toFixed(2) },
                  { header: 'Commission Distributed (INR)', value: (o) => o.totalDistributedRupees.toFixed(2) },
                  { header: 'Credited Count', value: (o) => o.creditedCount },
                ],
                visibleCommissions,
              )
            }
            exportDisabled={visibleCommissions.length === 0}
          />

          {/* Commission Orders Table */}
          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', bgcolor: '#ffffff', overflow: 'hidden' }}>
            {commissionsQuery.isLoading ? (
              <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={26} sx={{ color: '#FF7900' }} />
              </Box>
            ) : commissionsQuery.isError ? (
              <Box sx={{ p: 3 }}>
                <Alert
                  severity="error"
                  action={
                    <Button size="small" startIcon={<RefreshIcon />} onClick={() => commissionsQuery.refetch()}>
                      Retry
                    </Button>
                  }
                >
                  {(commissionsQuery.error as any)?.response?.data?.error?.message || 'Failed to load commissions.'}
                </Alert>
              </Box>
            ) : visibleCommissions.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  No orders found.
                </Typography>
              </Box>
            ) : (
              <>
                <TableContainer sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                      <TableRow>
                        <TableCell sx={{ width: 40 }} />
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Order #</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Member</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Purchased Products</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Total / Margin</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4 }}>Commission</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.4, textAlign: 'right' }}>Tree View</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {visibleCommissions.map((order) => {
                        const isExpanded = expandedOrderId === order.id;

                        return (
                          <React.Fragment key={order.id}>
                            <TableRow
                              hover
                              onClick={() => toggleOrderTree(order.id)}
                              sx={{
                                cursor: 'pointer',
                                bgcolor: isExpanded ? '#fff7ed' : 'inherit',
                                '& td': { borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9', verticalAlign: 'top', py: 1.25 },
                              }}
                            >
                              <TableCell>
                                <IconButton
                                  size="small"
                                  aria-label={isExpanded ? 'Collapse tree' : 'Expand tree'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleOrderTree(order.id);
                                  }}
                                >
                                  {isExpanded ? (
                                    <ExpandDownIcon fontSize="small" sx={{ color: '#ea580c' }} />
                                  ) : (
                                    <ExpandRightIcon fontSize="small" sx={{ color: '#64748b' }} />
                                  )}
                                </IconButton>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 800, color: '#0f172a' }}>
                                  {order.orderNumber}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block">
                                  {new Date(order.createdAt).toLocaleDateString('en-IN')}
                                </Typography>
                                <Chip
                                  label={order.paymentStatus.toUpperCase()}
                                  size="small"
                                  sx={{
                                    mt: 0.4,
                                    height: 18,
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    bgcolor: order.paymentStatus === 'paid' ? '#dcfce7' : '#fef3c7',
                                    color: order.paymentStatus === 'paid' ? '#15803d' : '#b45309',
                                  }}
                                />
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" fontWeight={800} color="#0f172a">
                                  {order.customer.name}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO, color: '#64748b' }}>
                                  {order.customer.customerId}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO, color: '#64748b' }}>
                                  {order.customer.mobileNumber || order.customer.email}
                                </Typography>
                              </TableCell>

                              <TableCell sx={{ minWidth: 230 }}>
                                <Stack spacing={0.5}>
                                  {order.items.map((item, idx) => (
                                    <Box key={`${item.productId}-${item.sku}-${idx}`} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
                                      <Typography variant="caption" fontWeight={700} color="#0f172a">
                                        {item.name} × {item.quantity}
                                      </Typography>
                                      <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 800, color: '#334155', flexShrink: 0 }}>
                                        {fmt(item.lineTotalRupees)}
                                      </Typography>
                                    </Box>
                                  ))}
                                </Stack>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 800, color: '#0f172a' }}>
                                  {fmt(order.pricing.grandTotalRupees)}
                                </Typography>
                                <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 700, color: '#059669' }}>
                                  Margin: {fmt(order.marginRupees)}
                                </Typography>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 800, color: '#059669' }}>
                                  {fmt(order.totalDistributedRupees)}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {order.creditedCount} paid
                                  {order.skippedCount ? ` · ${order.skippedCount} skipped` : ''}
                                </Typography>
                              </TableCell>

                              <TableCell sx={{ textAlign: 'right' }}>
                                <Button
                                  size="small"
                                  variant={isExpanded ? 'contained' : 'outlined'}
                                  startIcon={<TreeIcon fontSize="small" />}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleOrderTree(order.id);
                                  }}
                                  sx={{
                                    borderRadius: '6px',
                                    fontWeight: 800,
                                    fontSize: '0.73rem',
                                    bgcolor: isExpanded ? '#FF7900' : 'transparent',
                                    borderColor: isExpanded ? '#FF7900' : '#cbd5e1',
                                    color: isExpanded ? '#ffffff' : '#0f172a',
                                    '&:hover': {
                                      bgcolor: isExpanded ? '#e85d04' : '#f1f5f9',
                                    },
                                  }}
                                >
                                  {isExpanded ? 'Hide' : 'Tree View'}
                                </Button>
                              </TableCell>
                            </TableRow>

                            <TableRow>
                              <TableCell colSpan={7} sx={{ p: 0, borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none' }}>
                                <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                  <CommissionTreeView orderId={order.id} />
                                </Collapse>
                              </TableCell>
                            </TableRow>
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>

                <Box
                  sx={{
                    p: 1.5,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    bgcolor: '#f8fafc',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    Page {commissionsQuery.data.pagination.page} of {Math.max(1, commissionsQuery.data.pagination.totalPages)} ·{' '}
                    {commissionsQuery.data.pagination.total} orders
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={!commissionsQuery.data.pagination.hasPrevPage}
                      onClick={() => setCommPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={!commissionsQuery.data.pagination.hasNextPage}
                      onClick={() => setCommPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </Stack>
                </Box>
              </>
            )}
          </Paper>
        </Box>
      )}
    </Box>
  );
}
