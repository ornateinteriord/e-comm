import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
  type SxProps,
  type Theme,
} from '@mui/material';

export interface PaginatedColumn<T> {
  id: string;
  label: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  minWidth?: number | string;
  headerSx?: SxProps<Theme>;
  cellSx?: SxProps<Theme>;
  render: (row: T, index: number) => React.ReactNode;
}

export interface TablePaginationBarProps {
  count: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (newPage: number) => void;
  onRowsPerPageChange: (newRowsPerPage: number) => void;
  rowsPerPageOptions?: number[];
}

export function TablePaginationBar({
  count,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  rowsPerPageOptions = [10, 25, 50, 100],
}: TablePaginationBarProps) {
  const safePage = count === 0 ? 0 : Math.min(page, Math.max(0, Math.ceil(count / rowsPerPage) - 1));

  return (
    <TablePagination
      component="div"
      count={count}
      page={safePage}
      rowsPerPage={rowsPerPage}
      rowsPerPageOptions={rowsPerPageOptions}
      onPageChange={(_e, newPage) => onPageChange(newPage)}
      onRowsPerPageChange={(e) => {
        onRowsPerPageChange(parseInt(e.target.value, 10));
        onPageChange(0);
      }}
      showFirstButton
      showLastButton
      sx={{
        borderTop: '1px solid #E2E8F0',
        bgcolor: '#F8FAFC',
        '& .MuiTablePagination-toolbar': {
          minHeight: 48,
          px: 2,
          flexWrap: 'wrap',
        },
        '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': {
          fontSize: '0.8rem',
          fontWeight: 600,
          color: '#475569',
        },
      }}
    />
  );
}

export function usePagination<T>(rows: T[], defaultRowsPerPage = 10) {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(rows.length / rowsPerPage) - 1);
    if (page > maxPage) {
      setPage(0);
    }
  }, [rows.length, rowsPerPage, page]);

  const paginatedRows = useMemo(() => {
    const start = page * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  }, [rows, page, rowsPerPage]);

  return {
    page,
    setPage,
    rowsPerPage,
    setRowsPerPage,
    paginatedRows,
    totalCount: rows.length,
  };
}

export interface PaginatedTableProps<T> {
  rows: T[];
  columns: PaginatedColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  isLoading?: boolean;
  emptyState?: React.ReactNode;
  emptyMessage?: string;
  defaultRowsPerPage?: number;
  rowsPerPageOptions?: number[];
  size?: 'small' | 'medium';
  stickyHeader?: boolean;
  tableSx?: SxProps<Theme>;
  headRowSx?: SxProps<Theme>;
  paperSx?: SxProps<Theme>;
  rowSx?: (row: T, index: number) => SxProps<Theme> | undefined;
  onRowClick?: (row: T) => void;
  renderExpandedRow?: (row: T) => React.ReactNode;
  // Optional controlled / server-side pagination
  serverSide?: boolean;
  totalCount?: number;
  page?: number;
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
}

export default function PaginatedTable<T>({
  rows,
  columns,
  getRowKey,
  isLoading = false,
  emptyState,
  emptyMessage = 'No records found.',
  defaultRowsPerPage = 10,
  rowsPerPageOptions = [10, 25, 50, 100],
  size = 'small',
  stickyHeader = false,
  tableSx,
  headRowSx,
  paperSx,
  rowSx,
  onRowClick,
  renderExpandedRow,
  serverSide = false,
  totalCount,
  page: controlledPage,
  rowsPerPage: controlledRowsPerPage,
  onPageChange,
  onRowsPerPageChange,
}: PaginatedTableProps<T>) {
  const clientPagination = usePagination(rows, defaultRowsPerPage);

  const page = serverSide ? (controlledPage ?? 0) : clientPagination.page;
  const rowsPerPage = serverSide ? (controlledRowsPerPage ?? defaultRowsPerPage) : clientPagination.rowsPerPage;
  const count = serverSide ? (totalCount ?? rows.length) : rows.length;
  const displayedRows = serverSide ? rows : clientPagination.paginatedRows;

  const handlePageChange = (newPage: number) => {
    if (serverSide && onPageChange) {
      onPageChange(newPage);
    } else {
      clientPagination.setPage(newPage);
    }
  };

  const handleRowsPerPageChange = (newLimit: number) => {
    if (serverSide && onRowsPerPageChange) {
      onRowsPerPageChange(newLimit);
    } else {
      clientPagination.setRowsPerPage(newLimit);
    }
  };

  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: '8px',
        border: '1px solid #E2E8F0',
        bgcolor: '#FFFFFF',
        overflow: 'hidden',
        ...paperSx,
      }}
    >
      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress sx={{ color: '#FF7900' }} />
        </Box>
      ) : rows.length === 0 ? (
        emptyState || (
          <Box sx={{ py: 7, textAlign: 'center', px: 2 }}>
            <Typography variant="body2" color="text.secondary" fontWeight={600}>
              {emptyMessage}
            </Typography>
          </Box>
        )
      ) : (
        <>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size={size} stickyHeader={stickyHeader} sx={tableSx}>
              <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                <TableRow sx={headRowSx}>
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      align={col.align}
                      sx={{
                        fontWeight: 800,
                        color: '#475569',
                        minWidth: col.minWidth,
                        whiteSpace: 'nowrap',
                        ...col.headerSx,
                      }}
                    >
                      {col.label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {displayedRows.map((row, idx) => {
                  const rowKey = getRowKey(row, idx);
                  const expanded = renderExpandedRow ? renderExpandedRow(row) : null;
                  return (
                    <React.Fragment key={rowKey}>
                      <TableRow
                        hover
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        sx={{
                          cursor: onRowClick ? 'pointer' : 'default',
                          '&:last-child td': { border: 0 },
                          ...(rowSx ? rowSx(row, idx) : {}),
                        }}
                      >
                        {columns.map((col) => (
                          <TableCell key={col.id} align={col.align} sx={col.cellSx}>
                            {col.render(row, idx)}
                          </TableCell>
                        ))}
                      </TableRow>
                      {expanded}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePaginationBar
            count={count}
            page={page}
            rowsPerPage={rowsPerPage}
            onPageChange={handlePageChange}
            onRowsPerPageChange={handleRowsPerPageChange}
            rowsPerPageOptions={rowsPerPageOptions}
          />
        </>
      )}
    </Paper>
  );
}
