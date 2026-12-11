import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, IconButton, CircularProgress, Tooltip,
} from '@mui/material';
import { Receipt as InvoiceIcon } from '@mui/icons-material';
import api from '../api/client';
import InvoiceViewerDialog from '../components/InvoiceViewerDialog';
import type { Invoice } from '@ornate/types';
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

export default function InvoicesPage() {
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [amountTier, setAmountTier] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');

  const { data: invoicesData, isLoading, isFetching, refetch } = useQuery<{ items: Invoice[]; total?: number; pagination?: { total?: number } }>({
    queryKey: ['admin-invoices-list', debouncedSearch, dateFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      buildDateQueryParams(params, dateFilter);
      const { data } = await api.get(`/admin/invoices?${params.toString()}`);
      return data.data;
    },
  });

  const allInvoices = invoicesData?.items || [];

  const filteredInvoices = useMemo(() => {
    const filtered = allInvoices.filter((inv) => {
      const totalRupees = Number(inv.grandTotal || 0) / 100;
      if (amountTier === 'under_1000' && totalRupees >= 1000) return false;
      if (amountTier === '1000_5000' && (totalRupees < 1000 || totalRupees > 5000)) return false;
      if (amountTier === 'above_5000' && totalRupees <= 5000) return false;

      if (!matchesDateFilter(inv.invoiceDate || inv.createdAt, dateFilter)) return false;

      return matchesSearch(search, [
        inv.invoiceNumber,
        inv.orderNumber,
        inv.customerDetails?.name,
        inv.customerDetails?.email,
        inv.customerDetails?.phone,
        inv.sellerDetails?.gstin,
        inv.paymentReference,
      ]);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'oldest') {
        return new Date(a.invoiceDate || a.createdAt || 0).getTime() - new Date(b.invoiceDate || b.createdAt || 0).getTime();
      }
      if (sortBy === 'amount_desc') {
        return Number(b.grandTotal || 0) - Number(a.grandTotal || 0);
      }
      if (sortBy === 'amount_asc') {
        return Number(a.grandTotal || 0) - Number(b.grandTotal || 0);
      }
      return new Date(b.invoiceDate || b.createdAt || 0).getTime() - new Date(a.invoiceDate || a.createdAt || 0).getTime();
    });
  }, [allInvoices, amountTier, dateFilter, search, sortBy]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      'tax-invoices',
      [
        { header: 'Invoice #', value: (inv) => inv.invoiceNumber },
        { header: 'Order #', value: (inv) => inv.orderNumber },
        { header: 'Invoice Date', value: (inv) => new Date(inv.invoiceDate || inv.createdAt).toLocaleDateString('en-IN') },
        { header: 'Customer Name', value: (inv) => inv.customerDetails?.name || '-' },
        { header: 'GSTIN', value: (inv) => inv.sellerDetails?.gstin || '-' },
        { header: 'Total Tax (INR)', value: (inv) => ((inv.totalTax || 0) / 100).toFixed(2) },
        { header: 'Grand Total (INR)', value: (inv) => ((inv.grandTotal || 0) / 100).toFixed(2) },
      ],
      filteredInvoices,
    );
  };

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" fontWeight={900} letterSpacing="-0.02em">
          Tax Invoices
        </Typography>
        <Typography variant="body2" color="text.secondary">
          GST-compliant tax invoices, line-item tax breakdowns (CGST + SGST), and billing archives
        </Typography>
      </Box>

      <FilterOptions
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice #, order #, customer, GSTIN..."
        filters={[
          {
            key: 'amountTier',
            label: 'Amount',
            type: 'select',
            value: amountTier,
            onChange: setAmountTier,
            minWidth: 165,
            options: [
              { value: 'all', label: 'All Amounts' },
              { value: 'under_1000', label: 'Under ₹1,000' },
              { value: '1000_5000', label: '₹1,000 – ₹5,000' },
              { value: 'above_5000', label: 'Above ₹5,000' },
            ],
          },
        ]}
        dateFilter={{
          label: 'Invoice Date',
          value: dateFilter,
          onChange: setDateFilter,
        }}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { value: 'newest', label: 'Newest First' },
            { value: 'oldest', label: 'Oldest First' },
            { value: 'amount_desc', label: 'Grand Total: High → Low' },
            { value: 'amount_asc', label: 'Grand Total: Low → High' },
          ],
        }}
        totalCount={invoicesData?.pagination?.total ?? invoicesData?.total ?? allInvoices.length}
        filteredCount={filteredInvoices.length}
        itemLabel="invoices"
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
        onExportCsv={handleExportCsv}
        exportDisabled={filteredInvoices.length === 0}
      />

      <PaginatedTable
        rows={filteredInvoices}
        getRowKey={(inv) => String(inv.id || inv.invoiceNumber)}
        isLoading={isLoading}
        size="medium"
        emptyMessage={allInvoices.length === 0 ? 'No invoices generated yet.' : 'No invoices match the current filters.'}
        columns={[
          {
            id: 'invoiceNumber',
            label: 'Invoice #',
            cellSx: { fontWeight: 800 },
            render: (inv) => inv.invoiceNumber,
          },
          {
            id: 'orderNumber',
            label: 'Order #',
            cellSx: { color: 'text.secondary' },
            render: (inv) => inv.orderNumber,
          },
          {
            id: 'date',
            label: 'Date',
            render: (inv) => new Date(inv.invoiceDate).toLocaleDateString(),
          },
          {
            id: 'customer',
            label: 'Customer Name',
            cellSx: { fontWeight: 600 },
            render: (inv) => inv.customerDetails?.name || '-',
          },
          {
            id: 'gstin',
            label: 'GSTIN',
            cellSx: { color: 'text.secondary' },
            render: (inv) => inv.sellerDetails?.gstin || '-',
          },
          {
            id: 'tax',
            label: 'Total Tax (₹)',
            cellSx: { color: 'text.secondary' },
            render: (inv) => `₹${(inv.totalTax / 100).toFixed(2)}`,
          },
          {
            id: 'grandTotal',
            label: 'Grand Total (₹)',
            cellSx: { fontWeight: 900, color: 'primary.main' },
            render: (inv) => `₹${(inv.grandTotal / 100).toFixed(2)}`,
          },
          {
            id: 'actions',
            label: 'Actions',
            align: 'right',
            render: (inv) => (
              <Tooltip title="View & Print Official Tax Invoice">
                <IconButton size="small" color="primary" onClick={() => setSelectedInvoice(inv)}>
                  <InvoiceIcon />
                </IconButton>
              </Tooltip>
            ),
          },
        ]}
      />

      {/* In-app Official Tax Invoice Viewer Dialog with Download / Print PDF */}
      <InvoiceViewerDialog
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
        invoiceIdentifier={selectedInvoice?.invoiceNumber || selectedInvoice?.id || selectedInvoice?.orderNumber || null}
        orderNumber={selectedInvoice?.orderNumber}
      />
    </Box>
  );
}
