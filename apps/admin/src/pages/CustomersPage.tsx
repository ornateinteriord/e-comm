import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, CircularProgress,
} from '@mui/material';
import api from '../api/client';
import FilterOptions from '../components/FilterOptions';
import PaginatedTable from '../components/PaginatedTable';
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

      <PaginatedTable
        rows={filteredCustomers}
        getRowKey={(cust) => String(cust._id || cust.id)}
        isLoading={isLoading}
        size="medium"
        emptyMessage={allCustomers.length === 0 ? 'No registered customers yet.' : 'No customers match the current filters.'}
        columns={[
          {
            id: 'customerId',
            label: 'Customer ID',
            render: (cust) => (
              <Chip
                label={cust.customerId || cust.customer_id || 'N/A'}
                size="small"
                sx={{ fontWeight: 800, fontFamily: 'monospace', bgcolor: '#f1f5f9', color: '#1e293b' }}
              />
            ),
          },
          {
            id: 'name',
            label: 'Customer Name',
            cellSx: { fontWeight: 800 },
            render: (cust) => cust.name || cust.fullName,
          },
          {
            id: 'email',
            label: 'Email Address',
            render: (cust) => cust.email,
          },
          {
            id: 'phone',
            label: 'Phone Number',
            cellSx: { color: 'text.secondary' },
            render: (cust) => cust.phone || cust.mobileNumber || 'N/A',
          },
          {
            id: 'orders',
            label: 'Orders Placed',
            cellSx: { fontWeight: 700 },
            render: (cust) => cust.totalOrders || 0,
          },
          {
            id: 'spent',
            label: 'Total Spent (₹)',
            cellSx: { fontWeight: 800, color: 'primary.main' },
            render: (cust) => `₹${((cust.totalSpent || 0) / 100).toFixed(0)}`,
          },
          {
            id: 'createdAt',
            label: 'Registered On',
            cellSx: { color: 'text.secondary' },
            render: (cust) => new Date(cust.createdAt).toLocaleDateString(),
          },
        ]}
      />
    </Box>
  );
}
