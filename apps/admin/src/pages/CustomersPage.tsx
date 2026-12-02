import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, CircularProgress,
} from '@mui/material';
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

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [orderActivityFilter, setOrderActivityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');

  const { data: customersData, isLoading, isFetching, refetch } = useQuery<{ items: any[]; total?: number; pagination?: { total?: number } }>({
    queryKey: ['admin-customers-list', debouncedSearch, dateFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      buildDateQueryParams(params, dateFilter);
      const { data } = await api.get(`/admin/customers?${params.toString()}`);
      return data.data;
    },
  });

  const allCustomers = customersData?.items || [];

  const filteredCustomers = useMemo(() => {
    const filtered = allCustomers.filter((cust) => {
      const ordersCount = Number(cust.totalOrders || 0);
      if (orderActivityFilter === 'has_orders' && ordersCount <= 0) return false;
      if (orderActivityFilter === 'no_orders' && ordersCount > 0) return false;
      if (orderActivityFilter === 'repeat' && ordersCount < 2) return false;
      if (!matchesDateFilter(cust.createdAt, dateFilter)) return false;

      return matchesSearch(search, [
        cust.customerId,
        cust.customer_id,
        cust.name,
        cust.fullName,
        cust.email,
        cust.phone,
        cust.mobileNumber,
      ]);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      if (sortBy === 'spent_desc') {
        return Number(b.totalSpent || 0) - Number(a.totalSpent || 0);
      }
      if (sortBy === 'orders_desc') {
        return Number(b.totalOrders || 0) - Number(a.totalOrders || 0);
      }
      if (sortBy === 'name_asc') {
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [allCustomers, orderActivityFilter, dateFilter, search, sortBy]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      'customers',
      [
        { header: 'Customer ID', value: (c) => c.customerId || c.customer_id || 'N/A' },
        { header: 'Name', value: (c) => c.name || c.fullName || '' },
        { header: 'Email', value: (c) => c.email || '' },
        { header: 'Phone', value: (c) => c.phone || c.mobileNumber || '' },
        { header: 'Orders Placed', value: (c) => Number(c.totalOrders || 0) },
        { header: 'Total Spent (INR)', value: (c) => ((c.totalSpent || 0) / 100).toFixed(2) },
        { header: 'Registered On', value: (c) => (c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '') },
      ],
      filteredCustomers,
    );
  };

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" fontWeight={900} letterSpacing="-0.02em">
          Customer Directory
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Customer accounts, purchase histories, and contact profiles
        </Typography>
      </Box>

      <FilterOptions
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search customer ID, name, email, phone..."
        filters={[
          {
            key: 'activity',
            label: 'Orders',
            type: 'chips',
            value: orderActivityFilter,
            onChange: setOrderActivityFilter,
            options: [
              { value: 'all', label: 'All' },
              { value: 'has_orders', label: 'Has Orders' },
              { value: 'repeat', label: 'Repeat Buyers (2+)' },
              { value: 'no_orders', label: 'No Orders' },
            ],
          },
        ]}
        dateFilter={{
          label: 'Registered',
          value: dateFilter,
          onChange: setDateFilter,
        }}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { value: 'newest', label: 'Newest Registered' },
            { value: 'oldest', label: 'Oldest Registered' },
            { value: 'spent_desc', label: 'Highest Spent' },
            { value: 'orders_desc', label: 'Most Orders' },
            { value: 'name_asc', label: 'Name: A → Z' },
          ],
        }}
        totalCount={customersData?.pagination?.total ?? customersData?.total ?? allCustomers.length}
        filteredCount={filteredCustomers.length}
        itemLabel="customers"
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
        onExportCsv={handleExportCsv}
        exportDisabled={filteredCustomers.length === 0}
      />

      <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        ) : filteredCustomers.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {allCustomers.length === 0 ? 'No registered customers yet.' : 'No customers match the current filters.'}
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Customer ID</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Customer Name</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Email Address</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Phone Number</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Orders Placed</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Total Spent (₹)</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Registered On</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredCustomers.map((cust) => (
                  <TableRow key={cust._id || cust.id} hover>
                    <TableCell sx={{ fontWeight: 800, fontFamily: 'monospace', color: '#0f172a' }}>
                      <Chip
                        label={cust.customerId || cust.customer_id || 'N/A'}
                        size="small"
                        sx={{ fontWeight: 800, fontFamily: 'monospace', bgcolor: '#f1f5f9', color: '#1e293b' }}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>{cust.name || cust.fullName}</TableCell>
                    <TableCell>{cust.email}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{cust.phone || cust.mobileNumber || 'N/A'}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{cust.totalOrders || 0}</TableCell>
                    <TableCell sx={{ fontWeight: 800, color: 'primary.main' }}>
                      ₹{(((cust.totalSpent || 0) / 100)).toFixed(0)}
                    </TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>
                      {new Date(cust.createdAt).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>
  );
}
