import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableHead,
  TableRow, TableContainer, Button, Chip, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, CircularProgress, Stack, Tabs, Tab,
} from '@mui/material';
import {
  Tune as AdjustIcon,
  Warning as AlertIcon,
} from '@mui/icons-material';
import api from '../api/client';
import FilterOptions from '../components/FilterOptions';
import {
  buildDateQueryParams,
  DEFAULT_DATE_FILTER,
  exportRowsToCsv,
  matchesDateFilter,
  matchesSearch,
  useDebouncedValue,
  type DateFilterValue,
} from '../utils/tableFilters';

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(0);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [delta, setDelta] = useState(10);
  const [reason, setReason] = useState('Stock restock received');

  // Tab 0 (Current Stock Levels) filters
  const [invSearch, setInvSearch] = useState('');
  const debouncedInvSearch = useDebouncedValue(invSearch, 300);
  const [invAlertFilter, setInvAlertFilter] = useState('all');
  const [invReservedFilter, setInvReservedFilter] = useState('all');
  const [invDateFilter, setInvDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [invSortBy, setInvSortBy] = useState('available_asc');

  // Tab 1 (Stock Movement Audit Trail) filters
  const [movSearch, setMovSearch] = useState('');
  const debouncedMovSearch = useDebouncedValue(movSearch, 300);
  const [movTypeFilter, setMovTypeFilter] = useState('all');
  const [movDirectionFilter, setMovDirectionFilter] = useState('all');
  const [movDateFilter, setMovDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [movSortBy, setMovSortBy] = useState('newest');

  const { data: invData, isLoading, isFetching: isFetchingInv, refetch: refetchInv } = useQuery<{ items: any[]; total?: number; pagination?: { total?: number } }>({
    queryKey: ['admin-inventory-list', debouncedInvSearch, invDateFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (debouncedInvSearch.trim()) params.set('search', debouncedInvSearch.trim());
      buildDateQueryParams(params, invDateFilter);
      const { data } = await api.get(`/admin/inventory?${params.toString()}`);
      return data.data;
    },
  });

  const { data: movementsData, isLoading: isLoadingMov, isFetching: isFetchingMov, refetch: refetchMov } = useQuery<{ items: any[]; total?: number; pagination?: { total?: number } }>({
    queryKey: ['admin-movements-list', debouncedMovSearch, movTypeFilter, movDateFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (debouncedMovSearch.trim()) params.set('search', debouncedMovSearch.trim());
      if (movTypeFilter !== 'all') params.set('type', movTypeFilter);
      buildDateQueryParams(params, movDateFilter);
      const { data } = await api.get(`/admin/inventory/movements?${params.toString()}`);
      return data.data;
    },
    enabled: tab === 1,
  });

  const allInventory = invData?.items || [];
  const filteredInventory = useMemo(() => {
    const filtered = allInventory.filter((item) => {
      const threshold = Number(item.lowStockThreshold || 5);
      const qty = Number(item.quantity || 0);
      const avail = Number(item.available || 0);
      const reserved = Number(item.reserved || 0);

      if (invAlertFilter === 'low_stock' && qty > threshold) return false;
      if (invAlertFilter === 'out_of_stock' && avail > 0) return false;
      if (invAlertFilter === 'optimal' && qty <= threshold) return false;

      if (invReservedFilter === 'has_reserved' && reserved <= 0) return false;
      if (invReservedFilter === 'no_reserved' && reserved > 0) return false;

      if (!matchesDateFilter(item.updatedAt || item.createdAt, invDateFilter)) return false;

      return matchesSearch(invSearch, [item.productName, item.sku, item.productId]);
    });

    return [...filtered].sort((a, b) => {
      if (invSortBy === 'available_desc') return Number(b.available || 0) - Number(a.available || 0);
      if (invSortBy === 'quantity_asc') return Number(a.quantity || 0) - Number(b.quantity || 0);
      if (invSortBy === 'name_asc') return String(a.productName || '').localeCompare(String(b.productName || ''));
      if (invSortBy === 'newest') {
        return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
      }
      return Number(a.available || 0) - Number(b.available || 0);
    });
  }, [allInventory, invAlertFilter, invReservedFilter, invDateFilter, invSearch, invSortBy]);

  const allMovements = movementsData?.items || [];
  const filteredMovements = useMemo(() => {
    const filtered = allMovements.filter((mov) => {
      if (movTypeFilter !== 'all' && mov.type !== movTypeFilter) return false;
      if (movDirectionFilter === 'in' && Number(mov.delta || 0) <= 0) return false;
      if (movDirectionFilter === 'out' && Number(mov.delta || 0) >= 0) return false;
      if (!matchesDateFilter(mov.createdAt, movDateFilter)) return false;

      return matchesSearch(movSearch, [mov.sku, mov.type, mov.reason, mov.performedBy]);
    });

    return [...filtered].sort((a, b) => {
      if (movSortBy === 'oldest') {
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      if (movSortBy === 'delta_desc') return Number(b.delta || 0) - Number(a.delta || 0);
      if (movSortBy === 'delta_asc') return Number(a.delta || 0) - Number(b.delta || 0);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [allMovements, movTypeFilter, movDirectionFilter, movDateFilter, movSearch, movSortBy]);

  const adjustMutation = useMutation({
    mutationFn: async () => {
      if (!selectedItem) return;
      await api.post('/admin/inventory/adjust', {
        productId: selectedItem.productId,
        variantId: selectedItem.variantId,
        delta: Number(delta),
        reason,
        type: Number(delta) > 0 ? 'restock' : 'adjustment',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-movements-list'] });
      setSelectedItem(null);
    },
  });

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" fontWeight={800} sx={{ color: '#0f172a', letterSpacing: '-0.02em' }}>
          Inventory Control
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Real-time stock monitoring, reserve balances, restock adjustments, and audit ledger.
        </Typography>
      </Box>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5 }}>
        <Tab label="Current Stock Levels" sx={{ fontWeight: 700 }} />
        <Tab label="Stock Movement Audit Trail" sx={{ fontWeight: 700 }} />
      </Tabs>

      {tab === 0 && (
        <Box>
          <FilterOptions
            search={invSearch}
            onSearchChange={setInvSearch}
            searchPlaceholder="Search product name or SKU..."
            filters={[
              {
                key: 'alert',
                label: 'Stock Level',
                type: 'chips',
                value: invAlertFilter,
                onChange: setInvAlertFilter,
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'low_stock', label: 'Low Stock' },
                  { value: 'out_of_stock', label: 'Out of Stock' },
                  { value: 'optimal', label: 'Optimal' },
                ],
              },
              {
                key: 'reserved',
                label: 'Reserved',
                type: 'select',
                value: invReservedFilter,
                onChange: setInvReservedFilter,
                minWidth: 155,
                options: [
                  { value: 'all', label: 'All Stock' },
                  { value: 'has_reserved', label: 'Has Reserved' },
                  { value: 'no_reserved', label: 'No Reserved' },
                ],
              },
            ]}
            dateFilter={{
              label: 'Last Updated',
              value: invDateFilter,
              onChange: setInvDateFilter,
            }}
            sort={{
              value: invSortBy,
              onChange: setInvSortBy,
              options: [
                { value: 'available_asc', label: 'Available: Low → High' },
                { value: 'available_desc', label: 'Available: High → Low' },
                { value: 'quantity_asc', label: 'On-Hand: Low → High' },
                { value: 'name_asc', label: 'Product Name: A → Z' },
                { value: 'newest', label: 'Recently Updated' },
              ],
            }}
            totalCount={invData?.pagination?.total ?? invData?.total ?? allInventory.length}
            filteredCount={filteredInventory.length}
            itemLabel="SKUs"
            onRefresh={() => refetchInv()}
            isRefreshing={isFetchingInv}
            onExportCsv={() =>
              exportRowsToCsv(
                'inventory-stock',
                [
                  { header: 'Product Name', value: (r) => r.productName },
                  { header: 'SKU', value: (r) => r.sku },
                  { header: 'On-Hand Qty', value: (r) => r.quantity },
                  { header: 'Reserved', value: (r) => r.reserved },
                  { header: 'Available', value: (r) => r.available },
                  { header: 'Low Stock Threshold', value: (r) => r.lowStockThreshold || 5 },
                ],
                filteredInventory,
              )
            }
            exportDisabled={filteredInventory.length === 0}
          />

          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            {isLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                <CircularProgress />
              </Box>
            ) : filteredInventory.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  {allInventory.length === 0 ? 'No inventory items tracked yet.' : 'No inventory items match the selected filters.'}
                </Typography>
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#f8fafc' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 800 }}>Product Name</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>SKU</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>On-Hand Qty</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Reserved</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Available to Sell</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Alert Level</TableCell>
                      <TableCell sx={{ fontWeight: 800, textAlign: 'right' }}>Action</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredInventory.map((item) => (
                      <TableRow key={item._id || item.id} hover>
                        <TableCell sx={{ fontWeight: 800 }}>{item.productName}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{item.sku}</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>{item.quantity}</TableCell>
                        <TableCell sx={{ color: 'warning.main', fontWeight: 700 }}>{item.reserved}</TableCell>
                        <TableCell sx={{ fontWeight: 800, color: item.available <= 5 ? 'error.main' : 'success.main' }}>
                          {item.available}
                        </TableCell>
                        <TableCell>
                          {item.quantity <= (item.lowStockThreshold || 5) ? (
                            <Chip
                              icon={<AlertIcon sx={{ fontSize: 16 }} />}
                              label="LOW STOCK"
                              size="small"
                              color="error"
                              sx={{ fontWeight: 800, fontSize: 10 }}
                            />
                          ) : (
                            <Chip label="OPTIMAL" size="small" color="success" sx={{ fontWeight: 800, fontSize: 10 }} />
                          )}
                        </TableCell>
                        <TableCell sx={{ textAlign: 'right' }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<AdjustIcon />}
                            onClick={() => {
                              setSelectedItem(item);
                              setDelta(10);
                              setReason('Restock order received');
                            }}
                            sx={{ borderRadius: 1, fontWeight: 700 }}
                          >
                            Adjust Stock
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Box>
      )}

      {tab === 1 && (
        <Box>
          <FilterOptions
            search={movSearch}
            onSearchChange={setMovSearch}
            searchPlaceholder="Search SKU, reason, performed by..."
            filters={[
              {
                key: 'type',
                label: 'Movement Type',
                type: 'select',
                value: movTypeFilter,
                onChange: setMovTypeFilter,
                minWidth: 165,
                options: [
                  { value: 'all', label: 'All Types' },
                  { value: 'restock', label: 'Restock' },
                  { value: 'sale', label: 'Sale' },
                  { value: 'adjustment', label: 'Adjustment' },
                  { value: 'reservation', label: 'Reservation' },
                  { value: 'release', label: 'Release' },
                  { value: 'return', label: 'Return' },
                ],
              },
              {
                key: 'direction',
                label: 'Direction',
                type: 'chips',
                value: movDirectionFilter,
                onChange: setMovDirectionFilter,
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'in', label: 'Stock In (+)' },
                  { value: 'out', label: 'Stock Out (-)' },
                ],
              },
            ]}
            dateFilter={{
              label: 'Movement Date',
              value: movDateFilter,
              onChange: setMovDateFilter,
            }}
            sort={{
              value: movSortBy,
              onChange: setMovSortBy,
              options: [
                { value: 'newest', label: 'Newest First' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'delta_desc', label: 'Largest Addition' },
                { value: 'delta_asc', label: 'Largest Deduction' },
              ],
            }}
            totalCount={movementsData?.pagination?.total ?? movementsData?.total ?? allMovements.length}
            filteredCount={filteredMovements.length}
            itemLabel="movements"
            onRefresh={() => refetchMov()}
            isRefreshing={isFetchingMov}
            onExportCsv={() =>
              exportRowsToCsv(
                'inventory-movements',
                [
                  { header: 'Date', value: (m) => new Date(m.createdAt).toLocaleString('en-IN') },
                  { header: 'SKU', value: (m) => m.sku },
                  { header: 'Type', value: (m) => m.type },
                  { header: 'Delta', value: (m) => m.delta },
                  { header: 'Balance After', value: (m) => m.balanceAfter },
                  { header: 'Reason', value: (m) => m.reason || '-' },
                  { header: 'Performed By', value: (m) => m.performedBy },
                ],
                filteredMovements,
              )
            }
            exportDisabled={filteredMovements.length === 0}
          />

          <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            {isLoadingMov ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                <CircularProgress />
              </Box>
            ) : filteredMovements.length === 0 ? (
              <Box sx={{ py: 6, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  {allMovements.length === 0 ? 'No stock movements recorded yet.' : 'No stock movements match the selected filters.'}
                </Typography>
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#f8fafc' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>SKU</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Adjustment (Delta)</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Balance After</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Reason / Ref</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Performed By</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredMovements.map((mov) => (
                      <TableRow key={mov._id || mov.id} hover>
                        <TableCell>{new Date(mov.createdAt).toLocaleString()}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{mov.sku}</TableCell>
                        <TableCell>
                          <Chip label={mov.type?.toUpperCase()} size="small" sx={{ fontWeight: 800, fontSize: 10 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 800, color: mov.delta > 0 ? 'success.main' : 'error.main' }}>
                          {mov.delta > 0 ? `+${mov.delta}` : mov.delta}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{mov.balanceAfter}</TableCell>
                        <TableCell>{mov.reason || '-'}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{mov.performedBy}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Box>
      )}

      {/* Adjust Stock Dialog */}
      <Dialog open={Boolean(selectedItem)} onClose={() => setSelectedItem(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          Adjust Stock: {selectedItem?.productName}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Current Available: <strong>{selectedItem?.available}</strong> (Total on-hand: {selectedItem?.quantity})
            </Typography>

            <TextField
              label="Quantity Delta (+ for restock, - for audit deduction)"
              type="number"
              required
              fullWidth
              size="small"
              value={delta}
              onChange={(e) => setDelta(Number(e.target.value))}
            />

            <TextField
              label="Reason for Adjustment"
              fullWidth
              size="small"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. New shipment arrived"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setSelectedItem(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => adjustMutation.mutate()}
            disabled={adjustMutation.isPending}
            sx={{ fontWeight: 700 }}
          >
            {adjustMutation.isPending ? 'Updating…' : 'Apply Adjustment'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
