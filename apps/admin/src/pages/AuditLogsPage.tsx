import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, CircularProgress,
} from '@mui/material';
import api from '../api/client';
import type { AuditLog } from '@ornate/types';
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

export default function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [actionFilter, setActionFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ ...DEFAULT_DATE_FILTER });
  const [sortBy, setSortBy] = useState('newest');

  const { data: logs = [], isLoading, isFetching, refetch } = useQuery<AuditLog[]>({
    queryKey: ['admin-audit-logs', debouncedSearch, actionFilter, modelFilter, dateFilter],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({ limit: '100' });
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
        if (actionFilter !== 'all') params.set('action', actionFilter);
        if (modelFilter !== 'all') params.set('targetModel', modelFilter);
        buildDateQueryParams(params, dateFilter);

        const { data } = await api.get(`/admin/audit-logs?${params.toString()}`);
        const payload = data?.data;
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload?.items)) return payload.items;
        return [];
      } catch {
        return [];
      }
    },
  });

  const actionOptions = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => l.action && set.add(l.action));
    if (actionFilter !== 'all') set.add(actionFilter);
    return [
      { value: 'all', label: 'All Actions' },
      ...Array.from(set)
        .sort()
        .map((a) => ({ value: a, label: a })),
    ];
  }, [logs, actionFilter]);

  const modelOptions = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => l.targetModel && set.add(l.targetModel));
    if (modelFilter !== 'all') set.add(modelFilter);
    return [
      { value: 'all', label: 'All Models' },
      ...Array.from(set)
        .sort()
        .map((m) => ({ value: m, label: m })),
    ];
  }, [logs, modelFilter]);

  const filteredLogs = useMemo(() => {
    const filtered = logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (modelFilter !== 'all' && log.targetModel !== modelFilter) return false;
      if (!matchesDateFilter(log.createdAt, dateFilter)) return false;
      return matchesSearch(search, [
        log.action,
        log.targetModel,
        log.targetId,
        log.actorId,
        log.actorRole,
      ]);
    });

    return [...filtered].sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return sortBy === 'oldest' ? tA - tB : tB - tA;
    });
  }, [logs, actionFilter, modelFilter, dateFilter, search, sortBy]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      'audit-logs',
      [
        { header: 'Timestamp', value: (r) => new Date(r.createdAt).toLocaleString('en-IN') },
        { header: 'Action', value: (r) => r.action },
        { header: 'Target Model', value: (r) => r.targetModel },
        { header: 'Target ID', value: (r) => r.targetId },
        { header: 'Actor', value: (r) => r.actorId || 'system' },
        { header: 'Actor Role', value: (r) => r.actorRole || '' },
      ],
      filteredLogs,
    );
  };

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" fontWeight={900} letterSpacing="-0.02em">
          System Audit Trail
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Security events, administrative role updates, and pricing modifications
        </Typography>
      </Box>

      <FilterOptions
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search action, target model, target ID, actor..."
        filters={[
          {
            key: 'action',
            label: 'Action',
            type: 'select',
            value: actionFilter,
            onChange: setActionFilter,
            minWidth: 165,
            options: actionOptions,
          },
          {
            key: 'targetModel',
            label: 'Target Model',
            type: 'select',
            value: modelFilter,
            onChange: setModelFilter,
            minWidth: 165,
            options: modelOptions,
          },
        ]}
        dateFilter={{
          label: 'Timestamp',
          value: dateFilter,
          onChange: setDateFilter,
        }}
        sort={{
          value: sortBy,
          onChange: setSortBy,
          options: [
            { value: 'newest', label: 'Newest First' },
            { value: 'oldest', label: 'Oldest First' },
          ],
        }}
        totalCount={logs.length}
        filteredCount={filteredLogs.length}
        itemLabel="audit logs"
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
        onExportCsv={handleExportCsv}
        exportDisabled={filteredLogs.length === 0}
      />

      <Paper elevation={0} sx={{ borderRadius: '8px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress />
          </Box>
        ) : filteredLogs.length === 0 ? (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              {logs.length === 0 ? 'No audit logs recorded yet.' : 'No audit logs match the selected filters.'}
            </Typography>
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Timestamp</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Action</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Target Model</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Target ID</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Actor</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredLogs.map((log, idx) => (
                  <TableRow key={log.id || (log as any)._id || idx} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(log.createdAt).toLocaleString()}</TableCell>
                    <TableCell>
                      <Chip label={log.action} size="small" color="primary" sx={{ fontWeight: 700, fontSize: 11 }} />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{log.targetModel}</TableCell>
                    <TableCell sx={{ color: 'text.secondary', fontFamily: 'monospace' }}>{log.targetId}</TableCell>
                    <TableCell sx={{ color: 'text.secondary' }}>{log.actorId || 'system'}</TableCell>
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
