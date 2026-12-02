import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Grid,
  IconButton,
  InputAdornment,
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
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AccountTree as TreeIcon,
  Clear as ClearIcon,
  CurrencyRupee as RupeeIcon,
  KeyboardArrowDown as ExpandDownIcon,
  KeyboardArrowRight as ExpandRightIcon,
  People as MembersIcon,
  Refresh as RefreshIcon,
  Search as SearchIcon,
  ShoppingBag as OrderIcon,
  Storefront as VendorIcon,
  TrendingUp as GrowthIcon,
  Verified as VerifiedIcon,
} from '@mui/icons-material';
import api from '../api/client';
import LevelTokenTreeView from '../components/members-overview/LevelTokenTreeView';
import CommissionTreeView from '../components/members-overview/CommissionTreeView';
import type {
  CommissionOverviewOrderItem,
  MemberOverviewItem,
  PaginationMeta,
} from '@ornate/types';

const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const DISPLAY_FONT = '"Plus Jakarta Sans", "Inter", sans-serif';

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

function fmtRupees(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export default function MembersOverviewPage() {
  const [activeTab, setActiveTab] = useState<'level-token' | 'commission'>('level-token');

  // ---- Tab 1: Level & Token state ----
  const [memberSearch, setMemberSearch] = useState('');
  const debouncedMemberSearch = useDebouncedValue(memberSearch, 300);
  const [memberFilter, setMemberFilter] = useState<'all' | 'customer_referred' | 'vendor_referred' | 'with_growth'>('all');
  const [memberPage, setMemberPage] = useState(1);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [hasAutoExpandedMember, setHasAutoExpandedMember] = useState(false);

  // ---- Tab 2: Commission state ----
  const [commSearch, setCommSearch] = useState('');
  const debouncedCommSearch = useDebouncedValue(commSearch, 300);
  const [commStatusFilter, setCommStatusFilter] = useState<'all' | 'processed' | 'paid_pending' | 'unpaid' | 'zero_margin'>('all');
  const [commPage, setCommPage] = useState(1);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [hasAutoExpandedOrder, setHasAutoExpandedOrder] = useState(false);

  // Reset to page 1 when search or filter changes
  useEffect(() => {
    setMemberPage(1);
  }, [debouncedMemberSearch, memberFilter]);

  useEffect(() => {
    setCommPage(1);
  }, [debouncedCommSearch, commStatusFilter]);

  // Query Tab 1
  const membersQuery = useQuery<MembersOverviewListResponse>({
    queryKey: ['admin-members-overview-list', memberPage, debouncedMemberSearch, memberFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(memberPage),
        limit: '15',
        filter: memberFilter,
      });
      if (debouncedMemberSearch.trim()) {
        params.set('search', debouncedMemberSearch.trim());
      }
      const { data } = await api.get(`/admin/customers/members-overview?${params.toString()}`);
      return data.data;
    },
  });

  // Query Tab 2
  const commissionsQuery = useQuery<CommissionsOverviewListResponse>({
    queryKey: ['admin-commissions-overview-list', commPage, debouncedCommSearch, commStatusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(commPage),
        limit: '15',
        status: commStatusFilter,
      });
      if (debouncedCommSearch.trim()) {
        params.set('search', debouncedCommSearch.trim());
      }
      const { data } = await api.get(`/admin/orders/commissions-overview?${params.toString()}`);
      return data.data;
    },
    enabled: activeTab === 'commission',
  });

  // Auto-expand newest member on initial arrival so the visual tree is immediately discoverable
  useEffect(() => {
    const items = membersQuery.data?.items;
    if (!hasAutoExpandedMember && items && items.length > 0 && !expandedMemberId) {
      setExpandedMemberId(items[0].id);
      setHasAutoExpandedMember(true);
    }
  }, [membersQuery.data, hasAutoExpandedMember, expandedMemberId]);

  useEffect(() => {
    const items = commissionsQuery.data?.items;
    if (activeTab === 'commission' && !hasAutoExpandedOrder && items && items.length > 0 && !expandedOrderId) {
      setExpandedOrderId(items[0].id);
      setHasAutoExpandedOrder(true);
    }
  }, [activeTab, commissionsQuery.data, hasAutoExpandedOrder, expandedOrderId]);

  const toggleMemberTree = (id: string) => {
    setHasAutoExpandedMember(true);
    setExpandedMemberId((prev) => (prev === id ? null : id));
  };

  const toggleOrderTree = (id: string) => {
    setHasAutoExpandedOrder(true);
    setExpandedOrderId((prev) => (prev === id ? null : id));
  };

  const memberSummary = membersQuery.data?.summary;
  const commSummary = commissionsQuery.data?.summary;

  return (
    <Box sx={{ width: '100%' }}>
      {/* Page Title & Architectural Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          flexDirection: { xs: 'column', md: 'row' },
          gap: 2,
          mb: 2.5,
        }}
      >
        <Box>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box
              sx={{
                p: 0.9,
                borderRadius: '8px',
                bgcolor: '#0f172a',
                color: '#FF7900',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <TreeIcon fontSize="small" />
            </Box>
            <Typography
              variant="h5"
              sx={{ fontFamily: DISPLAY_FONT, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.025em' }}
            >
              Members Overview
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Visual referral lineage, Level &amp; Token +1 progression trees across members and vendors, and order margin commission cascades.
          </Typography>
        </Box>

        {/* Primary Tab Switcher Pill */}
        <Paper
          elevation={0}
          sx={{
            p: 0.5,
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
              minHeight: 38,
              '& .MuiTabs-indicator': {
                height: '100%',
                borderRadius: '6px',
                bgcolor: '#0f172a',
                zIndex: 0,
              },
              '& .MuiTab-root': {
                minHeight: 38,
                px: 2.25,
                zIndex: 1,
                textTransform: 'none',
                fontWeight: 800,
                fontSize: '0.84rem',
                color: '#475569',
                borderRadius: '6px',
                transition: 'color 0.15s ease',
                '&.Mui-selected': {
                  color: '#ffffff',
                },
              },
            }}
          >
            <Tab
              value="level-token"
              icon={<GrowthIcon sx={{ fontSize: 17 }} />}
              iconPosition="start"
              label={`1. Level & Token${memberSummary ? ` (${memberSummary.totalMembers})` : ''}`}
            />
            <Tab
              value="commission"
              icon={<RupeeIcon sx={{ fontSize: 17 }} />}
              iconPosition="start"
              label={`2. Commission${commSummary ? ` (${commSummary.totalOrders})` : ''}`}
            />
          </Tabs>
        </Paper>
      </Box>

      {/* ============================================================
          TAB 1: LEVEL & TOKEN OVERVIEW
         ============================================================ */}
      {activeTab === 'level-token' && (
        <Box>
          {/* KPI Summary Strip */}
          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            {[
              {
                label: 'TOTAL MEMBERS',
                value: memberSummary?.totalMembers ?? '—',
                sub: 'Ordered newest registrations on top',
                icon: <MembersIcon sx={{ fontSize: 20, color: '#0f172a' }} />,
                bg: '#f1f5f9',
                border: '#cbd5e1',
              },
              {
                label: 'CUSTOMER REFERRED',
                value: memberSummary?.customerReferredCount ?? '—',
                sub: 'Triggers Member (+1 Lvl & +1 Tok) then Vendor (+1 Tok)',
                icon: <TreeIcon sx={{ fontSize: 20, color: '#059669' }} />,
                bg: '#ecfdf5',
                border: '#a7f3d0',
              },
              {
                label: 'VENDOR REFERRED',
                value: memberSummary?.vendorReferredCount ?? '—',
                sub: 'Direct vendor & introducer hierarchy (+1 Tok each)',
                icon: <VendorIcon sx={{ fontSize: 20, color: '#4f46e5' }} />,
                bg: '#eef2ff',
                border: '#c7d2fe',
              },
              {
                label: 'MEMBERS WITH GROWTH',
                value: memberSummary?.membersWithGrowthCount ?? '—',
                sub: 'Members holding Level ≥ 1 or Token ≥ 1',
                icon: <GrowthIcon sx={{ fontSize: 20, color: '#ea580c' }} />,
                bg: '#fff7ed',
                border: '#fed7aa',
              },
            ].map((kpi) => (
              <Grid item xs={12} sm={6} lg={3} key={kpi.label}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    bgcolor: '#ffffff',
                    height: '100%',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#64748b', letterSpacing: '0.04em' }}>
                      {kpi.label}
                    </Typography>
                    <Box sx={{ p: 0.75, borderRadius: '6px', bgcolor: kpi.bg, border: `1px solid ${kpi.border}` }}>
                      {kpi.icon}
                    </Box>
                  </Stack>
                  <Typography
                    variant="h5"
                    sx={{ fontFamily: DISPLAY_FONT, fontWeight: 900, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {kpi.value}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {kpi.sub}
                  </Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>

          {/* Propagation Mechanics Visual Legend */}
          <Paper
            elevation={0}
            sx={{
              p: 1.5,
              mb: 2,
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              bgcolor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1.5,
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip
                label="HOW IT PROPAGATES"
                size="small"
                sx={{ fontWeight: 900, fontSize: '0.68rem', bgcolor: '#0f172a', color: '#ffffff' }}
              />
              <Chip
                label="New Member Joins"
                size="small"
                sx={{ fontWeight: 700, fontSize: '0.72rem', bgcolor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa' }}
              />
              <Typography variant="caption" fontWeight={900} color="#64748b">→</Typography>
              <Chip
                label="1. Customer Uplines: Level +1 & Token +1"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0' }}
              />
              <Typography variant="caption" fontWeight={900} color="#64748b">→</Typography>
              <Chip
                label="2. Vendor Hierarchy: Token +1 Only (No Level)"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#eef2ff', color: '#3730a3', border: '1px solid #c7d2fe' }}
              />
              <Typography variant="caption" fontWeight={900} color="#64748b">→</Typography>
              <Chip
                label="Max 20 Tokens / Signup"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#f1f5f9', color: '#334155' }}
              />
            </Stack>

            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              Click any member row or &ldquo;Open Tree View&rdquo; to inspect Previous → +1 → After transitions
            </Typography>
          </Paper>

          {/* Search & Filter Toolbar */}
          <Paper
            elevation={0}
            sx={{
              p: 1.75,
              mb: 2,
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              bgcolor: '#ffffff',
            }}
          >
            <Stack
              direction={{ xs: 'column', lg: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'stretch', lg: 'center' }}
              justifyContent="space-between"
            >
              <TextField
                size="small"
                placeholder="Search by Mobile Number, Member ID / User ID, Email, Name, Referrer, or Vendor..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                sx={{ flex: 1, maxWidth: { lg: 560 } }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: '#64748b' }} />
                    </InputAdornment>
                  ),
                  endAdornment: memberSearch ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="Clear member search" onClick={() => setMemberSearch('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />

              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap alignItems="center">
                {[
                  { key: 'all', label: 'All Members' },
                  { key: 'customer_referred', label: 'Member Referred' },
                  { key: 'vendor_referred', label: 'Vendor Referred' },
                  { key: 'with_growth', label: 'Level / Token > 0' },
                ].map((f) => (
                  <Chip
                    key={f.key}
                    clickable
                    label={f.label}
                    size="small"
                    onClick={() => setMemberFilter(f.key as any)}
                    sx={{
                      fontWeight: 800,
                      fontSize: '0.73rem',
                      bgcolor: memberFilter === f.key ? '#FF7900' : '#f1f5f9',
                      color: memberFilter === f.key ? '#ffffff' : '#334155',
                    }}
                  />
                ))}
                <Tooltip title="Refresh list">
                  <IconButton size="small" onClick={() => membersQuery.refetch()} aria-label="Refresh members list">
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
          </Paper>

          {/* Members Table (Newest on Top) */}
          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', bgcolor: '#ffffff', overflow: 'hidden' }}>
            {membersQuery.isLoading ? (
              <Box sx={{ py: 8, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1.5 }}>
                <CircularProgress size={26} sx={{ color: '#FF7900' }} />
                <Typography variant="body2" color="text.secondary" fontWeight={600}>
                  Loading members directory...
                </Typography>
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
                  {(membersQuery.error as any)?.response?.data?.error?.message || 'Failed to fetch members overview.'}
                </Alert>
              </Box>
            ) : !membersQuery.data?.items || membersQuery.data.items.length === 0 ? (
              <Box sx={{ py: 7, px: 3, textAlign: 'center' }}>
                <Typography variant="subtitle1" fontWeight={800} color="#0f172a">
                  No members match your search
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                  Try searching with a different mobile number, Member ID, User ID, or email address.
                </Typography>
                {(memberSearch || memberFilter !== 'all') && (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => {
                      setMemberSearch('');
                      setMemberFilter('all');
                    }}
                  >
                    Clear Search & Filters
                  </Button>
                )}
              </Box>
            ) : (
              <>
                <TableContainer sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                      <TableRow>
                        <TableCell sx={{ width: 42 }} />
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Member ID / User ID</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Member Details</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Current Level &amp; Token</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Referred By</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Vendor Details</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5, textAlign: 'right' }}>Tree View</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {membersQuery.data.items.map((member, idx) => {
                        const isExpanded = expandedMemberId === member.id;
                        const isNewestOnFirstPage = memberPage === 1 && idx === 0 && !debouncedMemberSearch;

                        return (
                          <React.Fragment key={member.id}>
                            <TableRow
                              hover
                              onClick={() => toggleMemberTree(member.id)}
                              sx={{
                                cursor: 'pointer',
                                bgcolor: isExpanded ? '#fff7ed' : 'inherit',
                                '& td': { borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9' },
                              }}
                            >
                              <TableCell>
                                <IconButton
                                  size="small"
                                  aria-label={isExpanded ? 'Collapse member tree view' : 'Open member tree view'}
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
                                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                                  <Chip
                                    label={member.customerId}
                                    size="small"
                                    sx={{
                                      fontFamily: MONO_FONT,
                                      fontWeight: 900,
                                      fontSize: '0.74rem',
                                      bgcolor: '#0f172a',
                                      color: '#ffffff',
                                    }}
                                  />
                                  {isNewestOnFirstPage && (
                                    <Chip
                                      label="NEWEST"
                                      size="small"
                                      sx={{
                                        height: 18,
                                        fontSize: '0.62rem',
                                        fontWeight: 900,
                                        bgcolor: '#FF7900',
                                        color: '#ffffff',
                                      }}
                                    />
                                  )}
                                </Stack>
                                <Typography
                                  variant="caption"
                                  sx={{ display: 'block', mt: 0.35, fontFamily: MONO_FONT, color: '#64748b', fontSize: '0.68rem' }}
                                >
                                  UID: {member.userId}
                                </Typography>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" fontWeight={800} color="#0f172a">
                                  {member.name}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO_FONT, color: '#334155', fontSize: '0.73rem' }}>
                                  {member.mobileNumber || 'No mobile'}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontSize: '0.72rem' }}>
                                  {member.email}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', color: '#94a3b8', fontSize: '0.68rem' }}>
                                  Joined {new Date(member.createdAt).toLocaleString('en-IN')}
                                </Typography>
                              </TableCell>

                              <TableCell>
                                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                                  <Chip
                                    label={`Level ${member.level}`}
                                    size="small"
                                    sx={{
                                      fontFamily: MONO_FONT,
                                      fontWeight: 800,
                                      fontSize: '0.72rem',
                                      bgcolor: member.level > 0 ? '#ecfdf5' : '#f1f5f9',
                                      color: member.level > 0 ? '#047857' : '#475569',
                                      border: '1px solid',
                                      borderColor: member.level > 0 ? '#a7f3d0' : '#cbd5e1',
                                    }}
                                  />
                                  <Chip
                                    label={`${member.token} Tok`}
                                    size="small"
                                    sx={{
                                      fontFamily: MONO_FONT,
                                      fontWeight: 800,
                                      fontSize: '0.72rem',
                                      bgcolor: member.token > 0 ? '#fff7ed' : '#f1f5f9',
                                      color: member.token > 0 ? '#c2410c' : '#475569',
                                      border: '1px solid',
                                      borderColor: member.token > 0 ? '#fed7aa' : '#cbd5e1',
                                    }}
                                  />
                                </Stack>
                                {member.directReferralsCount > 0 && (
                                  <Typography variant="caption" sx={{ display: 'block', mt: 0.4, color: '#059669', fontWeight: 700, fontSize: '0.7rem' }}>
                                    Referred {member.directReferralsCount} member{member.directReferralsCount === 1 ? '' : 's'}
                                  </Typography>
                                )}
                              </TableCell>

                              <TableCell>
                                {member.referrer ? (
                                  <Box>
                                    <Stack direction="row" spacing={0.6} alignItems="center" flexWrap="wrap" useFlexGap>
                                      <Chip
                                        label={member.referrer.type === 'vendor' ? 'Vendor' : 'Member'}
                                        size="small"
                                        sx={{
                                          height: 18,
                                          fontSize: '0.63rem',
                                          fontWeight: 800,
                                          bgcolor: member.referrer.type === 'vendor' ? '#e0e7ff' : '#d1fae5',
                                          color: member.referrer.type === 'vendor' ? '#3730a3' : '#065f46',
                                        }}
                                      />
                                      <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#0f172a' }}>
                                        {member.referrer.code}
                                      </Typography>
                                    </Stack>
                                    <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: '#334155', mt: 0.25 }}>
                                      {member.referrer.name}
                                    </Typography>
                                    {member.referrer.mobileNumber && (
                                      <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontFamily: MONO_FONT, fontSize: '0.69rem' }}>
                                        {member.referrer.mobileNumber}
                                      </Typography>
                                    )}
                                  </Box>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">
                                    Direct / No Referrer
                                  </Typography>
                                )}
                              </TableCell>

                              <TableCell>
                                {member.vendor ? (
                                  <Box>
                                    <Stack direction="row" spacing={0.5} alignItems="center">
                                      <VendorIcon sx={{ fontSize: 14, color: '#4f46e5' }} />
                                      <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#312e81' }}>
                                        {member.vendor.vendorId}
                                      </Typography>
                                    </Stack>
                                    <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: '#0f172a' }}>
                                      {member.vendor.vendorName}
                                    </Typography>
                                    {member.vendor.liveToken !== null && (
                                      <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO_FONT, color: '#4338ca', fontSize: '0.69rem' }}>
                                        Vendor Tokens: {member.vendor.liveToken}
                                      </Typography>
                                    )}
                                  </Box>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">
                                    No Vendor Mapped
                                  </Typography>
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
                                      borderColor: isExpanded ? '#e85d04' : '#94a3b8',
                                    },
                                  }}
                                >
                                  {isExpanded ? 'Hide Tree' : 'Open Tree View'}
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

                {/* Pagination Bar */}
                <Box
                  sx={{
                    p: 1.75,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                    bgcolor: '#f8fafc',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    Showing page {membersQuery.data.pagination.page} of {Math.max(1, membersQuery.data.pagination.totalPages)} ·{' '}
                    {membersQuery.data.pagination.total} matching member{membersQuery.data.pagination.total === 1 ? '' : 's'}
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
          TAB 2: COMMISSION OVERVIEW
         ============================================================ */}
      {activeTab === 'commission' && (
        <Box>
          {/* KPI Summary Strip */}
          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            {[
              {
                label: 'TOTAL ORDERS',
                value: commSummary?.totalOrders ?? '—',
                sub: 'All orders newest first with item breakdown',
                icon: <OrderIcon sx={{ fontSize: 20, color: '#0f172a' }} />,
                bg: '#f1f5f9',
                border: '#cbd5e1',
              },
              {
                label: 'PAID ORDERS',
                value: commSummary?.paidOrdersCount ?? '—',
                sub: `Total Paid Sales: ${commSummary ? fmtRupees(commSummary.totalSalesRupees) : '—'}`,
                icon: <VerifiedIcon sx={{ fontSize: 20, color: '#2563eb' }} />,
                bg: '#eff6ff',
                border: '#bfdbfe',
              },
              {
                label: 'COMMISSION SETTLED ORDERS',
                value: commSummary?.processedOrdersCount ?? '—',
                sub: `${commSummary?.totalCreditedRecords ?? 0} credited ledger payouts`,
                icon: <TreeIcon sx={{ fontSize: 20, color: '#059669' }} />,
                bg: '#ecfdf5',
                border: '#a7f3d0',
              },
              {
                label: 'TOTAL COMMISSION CREDITED',
                value: commSummary ? fmtRupees(commSummary.totalCreditedCommissionRupees) : '—',
                sub: 'Distributed across Direct & Level-Matched Uplines',
                icon: <RupeeIcon sx={{ fontSize: 20, color: '#ea580c' }} />,
                bg: '#fff7ed',
                border: '#fed7aa',
              },
            ].map((kpi) => (
              <Grid item xs={12} sm={6} lg={3} key={kpi.label}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    bgcolor: '#ffffff',
                    height: '100%',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#64748b', letterSpacing: '0.04em' }}>
                      {kpi.label}
                    </Typography>
                    <Box sx={{ p: 0.75, borderRadius: '6px', bgcolor: kpi.bg, border: `1px solid ${kpi.border}` }}>
                      {kpi.icon}
                    </Box>
                  </Stack>
                  <Typography
                    variant="h5"
                    sx={{ fontFamily: DISPLAY_FONT, fontWeight: 900, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {kpi.value}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {kpi.sub}
                  </Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>

          {/* Commission Rule Legend */}
          <Paper
            elevation={0}
            sx={{
              p: 1.5,
              mb: 2,
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              bgcolor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1.5,
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip
                label="MARGIN COMMISSION ENGINE"
                size="small"
                sx={{ fontWeight: 900, fontSize: '0.68rem', bgcolor: '#0f172a', color: '#ffffff' }}
              />
              <Chip
                label="Margin = Selling Price − Inward Cost"
                size="small"
                sx={{ fontWeight: 700, fontSize: '0.72rem', bgcolor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa' }}
              />
              <Chip
                label="L1 Direct Referrer: 5%"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#ecfdf5', color: '#065f46' }}
              />
              <Chip
                label="Direct Vendor Bonus: 5%"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#eef2ff', color: '#3730a3' }}
              />
              <Chip
                label="L2 Upline: 5% · L3–L20: 0.5% (Requires Member Level == Slot Level)"
                size="small"
                sx={{ fontWeight: 800, fontSize: '0.72rem', bgcolor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' }}
              />
            </Stack>
          </Paper>

          {/* Search & Status Filter Toolbar */}
          <Paper
            elevation={0}
            sx={{
              p: 1.75,
              mb: 2,
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              bgcolor: '#ffffff',
            }}
          >
            <Stack
              direction={{ xs: 'column', lg: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'stretch', lg: 'center' }}
              justifyContent="space-between"
            >
              <TextField
                size="small"
                placeholder="Search by Order #, Product Name / SKU, Customer Mobile, Member ID, Email, or Beneficiary..."
                value={commSearch}
                onChange={(e) => setCommSearch(e.target.value)}
                sx={{ flex: 1, maxWidth: { lg: 580 } }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: '#64748b' }} />
                    </InputAdornment>
                  ),
                  endAdornment: commSearch ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="Clear commission search" onClick={() => setCommSearch('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />

              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap alignItems="center">
                {[
                  { key: 'all', label: 'All Orders' },
                  { key: 'processed', label: 'Commission Credited' },
                  { key: 'paid_pending', label: 'Paid (Pending)' },
                  { key: 'unpaid', label: 'Unpaid' },
                  { key: 'zero_margin', label: 'Zero Margin' },
                ].map((f) => (
                  <Chip
                    key={f.key}
                    clickable
                    label={f.label}
                    size="small"
                    onClick={() => setCommStatusFilter(f.key as any)}
                    sx={{
                      fontWeight: 800,
                      fontSize: '0.73rem',
                      bgcolor: commStatusFilter === f.key ? '#FF7900' : '#f1f5f9',
                      color: commStatusFilter === f.key ? '#ffffff' : '#334155',
                    }}
                  />
                ))}
                <Tooltip title="Refresh orders">
                  <IconButton size="small" onClick={() => commissionsQuery.refetch()} aria-label="Refresh commissions list">
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
          </Paper>

          {/* Purchased Products & Orders Commission Table */}
          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', bgcolor: '#ffffff', overflow: 'hidden' }}>
            {commissionsQuery.isLoading ? (
              <Box sx={{ py: 8, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1.5 }}>
                <CircularProgress size={26} sx={{ color: '#FF7900' }} />
                <Typography variant="body2" color="text.secondary" fontWeight={600}>
                  Loading purchased products &amp; commission ledgers...
                </Typography>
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
                  {(commissionsQuery.error as any)?.response?.data?.error?.message || 'Failed to load commission overview.'}
                </Alert>
              </Box>
            ) : !commissionsQuery.data?.items || commissionsQuery.data.items.length === 0 ? (
              <Box sx={{ py: 7, px: 3, textAlign: 'center' }}>
                <Typography variant="subtitle1" fontWeight={800} color="#0f172a">
                  No orders found for this query
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                  Try searching by order number, product name, customer mobile, Member ID, or email.
                </Typography>
                {(commSearch || commStatusFilter !== 'all') && (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => {
                      setCommSearch('');
                      setCommStatusFilter('all');
                    }}
                  >
                    Clear Search & Filters
                  </Button>
                )}
              </Box>
            ) : (
              <>
                <TableContainer sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                      <TableRow>
                        <TableCell sx={{ width: 42 }} />
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Order &amp; Status</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Buyer / Member</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Purchased Products &amp; Amounts</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Order Total &amp; Margin</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5 }}>Commission Payouts</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: '#475569', py: 1.5, textAlign: 'right' }}>Tree View</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {commissionsQuery.data.items.map((order) => {
                        const isExpanded = expandedOrderId === order.id;

                        return (
                          <React.Fragment key={order.id}>
                            <TableRow
                              hover
                              onClick={() => toggleOrderTree(order.id)}
                              sx={{
                                cursor: 'pointer',
                                bgcolor: isExpanded ? '#fff7ed' : 'inherit',
                                '& td': { borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9', verticalAlign: 'top', py: 1.5 },
                              }}
                            >
                              <TableCell>
                                <IconButton
                                  size="small"
                                  aria-label={isExpanded ? 'Collapse commission tree view' : 'Open commission tree view'}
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
                                <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#0f172a' }}>
                                  {order.orderNumber}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontSize: '0.7rem', mb: 0.6 }}>
                                  {new Date(order.createdAt).toLocaleString('en-IN')}
                                </Typography>
                                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                  <Chip
                                    label={order.paymentStatus.toUpperCase()}
                                    size="small"
                                    sx={{
                                      height: 19,
                                      fontSize: '0.64rem',
                                      fontWeight: 800,
                                      bgcolor: order.paymentStatus === 'paid' ? '#dcfce7' : '#fef3c7',
                                      color: order.paymentStatus === 'paid' ? '#15803d' : '#b45309',
                                    }}
                                  />
                                  <Chip
                                    label={order.commissionProcessed ? 'SETTLED' : 'UNSETTLED'}
                                    size="small"
                                    sx={{
                                      height: 19,
                                      fontSize: '0.64rem',
                                      fontWeight: 800,
                                      bgcolor: order.commissionProcessed ? '#ecfdf5' : '#f1f5f9',
                                      color: order.commissionProcessed ? '#047857' : '#475569',
                                    }}
                                  />
                                </Stack>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" fontWeight={800} color="#0f172a">
                                  {order.customer.name}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO_FONT, color: '#475569', fontSize: '0.71rem' }}>
                                  ID: {order.customer.customerId}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO_FONT, color: '#64748b', fontSize: '0.7rem' }}>
                                  {order.customer.mobileNumber || order.customer.email}
                                </Typography>
                                {order.customer.referralCode && (
                                  <Typography variant="caption" sx={{ display: 'block', mt: 0.35, color: '#059669', fontWeight: 700, fontSize: '0.69rem' }}>
                                    Ref: {order.customer.referralName || order.customer.referralCode} ({order.customer.referralCode})
                                  </Typography>
                                )}
                              </TableCell>

                              {/* Every Purchased Product & Amount */}
                              <TableCell sx={{ minWidth: 280 }}>
                                <Stack spacing={0.75}>
                                  {order.items.map((item, itemIdx) => (
                                    <Box
                                      key={`${item.productId}-${item.sku}-${itemIdx}`}
                                      sx={{
                                        p: 0.9,
                                        borderRadius: '6px',
                                        bgcolor: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 1,
                                      }}
                                    >
                                      <Stack direction="row" spacing={0.85} alignItems="center" sx={{ minWidth: 0 }}>
                                        <Avatar
                                          src={item.image}
                                          variant="rounded"
                                          sx={{ width: 28, height: 28, bgcolor: '#fff7ed', color: '#ea580c', fontSize: 13 }}
                                        >
                                          {item.name?.[0] || 'P'}
                                        </Avatar>
                                        <Box sx={{ minWidth: 0 }}>
                                          <Typography variant="caption" fontWeight={800} color="#0f172a" noWrap display="block">
                                            {item.name}
                                          </Typography>
                                          <Typography variant="caption" sx={{ fontFamily: MONO_FONT, color: '#64748b', fontSize: '0.67rem' }}>
                                            {item.quantity} × {fmtRupees(item.unitApplicablePriceRupees)} (MRP {fmtRupees(item.mrpRupees)})
                                          </Typography>
                                        </Box>
                                      </Stack>

                                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                                        <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#0f172a', display: 'block' }}>
                                          {fmtRupees(item.lineTotalRupees)}
                                        </Typography>
                                        <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#059669', fontSize: '0.66rem' }}>
                                          Margin {fmtRupees(item.totalItemMarginRupees)}
                                        </Typography>
                                      </Box>
                                    </Box>
                                  ))}
                                </Stack>
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#0f172a' }}>
                                  {fmtRupees(order.pricing.grandTotalRupees)}
                                </Typography>
                                <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontSize: '0.69rem' }}>
                                  Paid via {order.paymentMethod}
                                </Typography>
                                <Chip
                                  label={`Margin: ${fmtRupees(order.marginRupees)}`}
                                  size="small"
                                  sx={{
                                    mt: 0.5,
                                    height: 20,
                                    fontFamily: MONO_FONT,
                                    fontWeight: 800,
                                    fontSize: '0.69rem',
                                    bgcolor: order.marginRupees > 0 ? '#ecfdf5' : '#fef2f2',
                                    color: order.marginRupees > 0 ? '#047857' : '#b91c1c',
                                  }}
                                />
                              </TableCell>

                              <TableCell>
                                <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#059669' }}>
                                  {fmtRupees(order.totalDistributedRupees)}
                                </Typography>
                                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.4 }}>
                                  <Chip
                                    label={`${order.creditedCount} Credited`}
                                    size="small"
                                    sx={{ height: 19, fontSize: '0.64rem', fontWeight: 800, bgcolor: '#dcfce7', color: '#15803d' }}
                                  />
                                  {order.skippedCount !== null && order.skippedCount > 0 && (
                                    <Chip
                                      label={`${order.skippedCount} Skipped`}
                                      size="small"
                                      sx={{ height: 19, fontSize: '0.64rem', fontWeight: 800, bgcolor: '#fef3c7', color: '#b45309' }}
                                    />
                                  )}
                                </Stack>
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
                                      borderColor: isExpanded ? '#e85d04' : '#94a3b8',
                                    },
                                  }}
                                >
                                  {isExpanded ? 'Hide Tree' : 'Open Tree View'}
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

                {/* Pagination Bar */}
                <Box
                  sx={{
                    p: 1.75,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                    bgcolor: '#f8fafc',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    Showing page {commissionsQuery.data.pagination.page} of {Math.max(1, commissionsQuery.data.pagination.totalPages)} ·{' '}
                    {commissionsQuery.data.pagination.total} matching order{commissionsQuery.data.pagination.total === 1 ? '' : 's'}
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
