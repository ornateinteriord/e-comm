import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Button, Chip, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, MenuItem, CircularProgress, IconButton, Grid,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import api from '../api/client';
import type { Coupon } from '@ornate/types';
import FilterOptions from '../components/FilterOptions';
import {
  DEFAULT_DATE_FILTER,
  matchesDateFilter,
  matchesSearch,
  type DateFilterValue,
} from '../utils/tableFilters';

export default function CouponsPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState(10);
  const [minOrder, setMinOrder] = useState(500);
  const [maxDiscount, setMaxDiscount] = useState(500);

  // Filter states
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [validityFilter, setValidityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');

  const { data: coupons = [], isLoading, isFetching, refetch } = useQuery<Coupon[]>({
    queryKey: ['admin-coupons-list'],
    queryFn: async () => {
      const { data } = await api.get('/admin/coupons');
      return Array.isArray(data.data) ? data.data : [];
    },
  });

  const filteredCoupons = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000;

    const filtered = coupons.filter((c) => {
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'inactive' && c.isActive) return false;
      if (typeFilter !== 'all' && c.type !== typeFilter) return false;

      if (validityFilter !== 'all') {
        const validToMs = c.validTo ? new Date(c.validTo).getTime() : Infinity;
        const validFromMs = c.validFrom ? new Date(c.validFrom).getTime() : 0;
        if (validityFilter === 'valid_now' && (nowMs < validFromMs || nowMs > validToMs)) return false;
        if (validityFilter === 'expiring_soon' && (validToMs < nowMs || validToMs > sevenDaysMs)) return false;
        if (validityFilter === 'expired' && validToMs >= nowMs) return false;
      }

      const dateTarget = (c as any).createdAt || c.validFrom || c.validTo;
      if (!matchesDateFilter(dateTarget, dateFilter)) return false;

      return matchesSearch(search, [
        c.code,
        c.type,
        c.value,
      ]);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'code_asc') {
        return a.code.localeCompare(b.code);
      }
      if (sortBy === 'expiry_asc') {
        return new Date(a.validTo || 0).getTime() - new Date(b.validTo || 0).getTime();
      }
      if (sortBy === 'value_desc') {
        return Number(b.value || 0) - Number(a.value || 0);
      }
      const tA = new Date((a as any).createdAt || a.validFrom || 0).getTime();
      const tB = new Date((b as any).createdAt || b.validFrom || 0).getTime();
      return sortBy === 'oldest' ? tA - tB : tB - tA;
    });
  }, [coupons, statusFilter, typeFilter, validityFilter, dateFilter, search, sortBy]);

  const createMutation = useMutation({
    mutationFn: async () => {
      await api.post('/admin/coupons', {
        code: code.toUpperCase(),
        type,
        value: Number(value),
        minOrderValue: Number(minOrder) * 100, // converted to paise
        maxDiscountAmount: type === 'percentage' ? Number(maxDiscount) * 100 : undefined,
        validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        isActive: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons-list'] });
      setDialogOpen(false);
      setCode('');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/coupons/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons-list'] });
    },
  });

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" fontWeight={900} letterSpacing="-0.02em">
            Coupons & Promotions
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure promotional discount vouchers, cart minimums, and usage limits
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setDialogOpen(true)}
          sx={{ borderRadius: '6px', fontWeight: 700 }}
        >
          Create Promo Code
        </Button>
      </Box>

      <FilterOptions
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search coupon code or discount type..."
        filters={[
          {
            key: 'status',
            label: 'Status',
            type: 'chips',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ],
          },
          {
            key: 'type',
            label: 'Discount Type',
            type: 'select',
            value: typeFilter,
            onChange: setTypeFilter,
            minWidth: 160,
            options: [
              { value: 'all', label: 'All Types' },
              { value: 'percentage', label: 'Percentage (%)' },
              { value: 'fixed', label: 'Fixed (₹)' },
            ],
          },
          {
            key: 'validity',
            label: 'Validity',
            type: 'select',
            value: validityFilter,
            onChange: setValidityFilter,
            minWidth: 170,
            options: [
              { value: 'all', label: 'All Validity' },
              { value: 'valid_now', label: 'Currently Valid' },
              { value: 'expiring_soon', label: 'Expiring in 7 Days' },
              { value: 'expired', label: 'Expired' },
            ],
          },
        ]}
        dateFilter={{
          label: 'Created',
          value: dateFilter,
          onChange: setDateFilter,
        }}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { value: 'newest', label: 'Newest First' },
            { value: 'oldest', label: 'Oldest First' },
            { value: 'code_asc', label: 'Code: A → Z' },
            { value: 'expiry_asc', label: 'Expiring Soonest' },
            { value: 'value_desc', label: 'Highest Discount' },
          ],
        }}
        totalCount={coupons.length}
        filteredCount={filteredCoupons.length}
        itemLabel="coupons"
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
      />

      <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        ) : filteredCoupons.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {coupons.length === 0 ? 'No coupons created yet.' : 'No coupons match the current filters.'}
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Code</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Discount Type</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Discount Value</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Min Order (₹)</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Max Cap (₹)</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 800, textAlign: 'right' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCoupons.map((c) => (
                  <TableRow key={c.id || (c as any)._id} hover>
                    <TableCell>
                      <Chip label={c.code} color="primary" sx={{ fontWeight: 900 }} />
                    </TableCell>
                    <TableCell sx={{ textTransform: 'uppercase', fontWeight: 600 }}>{c.type}</TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>
                      {c.type === 'percentage' ? `${c.value}% OFF` : `₹${(c.value / 100).toFixed(0)} OFF`}
                    </TableCell>
                    <TableCell>₹{((c.minOrderValue / 100)).toFixed(0)}</TableCell>
                    <TableCell>
                      {c.maxDiscountAmount ? `₹${(c.maxDiscountAmount / 100).toFixed(0)}` : 'No Cap'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={c.isActive ? 'ACTIVE' : 'INACTIVE'}
                        size="small"
                        color={c.isActive ? 'success' : 'default'}
                        sx={{ fontWeight: 800, fontSize: 10 }}
                      />
                    </TableCell>
                    <TableCell sx={{ textAlign: 'right' }}>
                      <IconButton size="small" color="error" onClick={() => deleteMutation.mutate(c.id || (c as any)._id)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Create Promotional Coupon</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Coupon Code (e.g. SUMMER30)"
                required
                fullWidth
                size="small"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                select
                label="Discount Type"
                fullWidth
                size="small"
                value={type}
                onChange={(e) => setType(e.target.value as any)}
              >
                <MenuItem value="percentage">Percentage (%)</MenuItem>
                <MenuItem value="fixed">Fixed Amount (₹)</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label={type === 'percentage' ? 'Percentage (%)' : 'Amount (₹)'}
                type="number"
                required
                fullWidth
                size="small"
                value={value}
                onChange={(e) => setValue(Number(e.target.value))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Min Order (₹)"
                type="number"
                required
                fullWidth
                size="small"
                value={minOrder}
                onChange={(e) => setMinOrder(Number(e.target.value))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Max Discount Cap (₹)"
                type="number"
                disabled={type === 'fixed'}
                fullWidth
                size="small"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(Number(e.target.value))}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => createMutation.mutate()}
            disabled={!code || createMutation.isPending}
            sx={{ fontWeight: 700 }}
          >
            Create Coupon
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
