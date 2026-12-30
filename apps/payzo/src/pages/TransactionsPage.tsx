import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { AlertCircle, Receipt, RefreshCw, RotateCcw } from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { DisputeDialog } from '@/components/transactions/DisputeDialog';
import { ReceiptDialog } from '@/components/transactions/ReceiptDialog';
import {
  useDisputesQuery,
  useOrdersQuery,
  useSyncDisputeMutation,
  useSyncOrderStatusMutation,
} from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';
import { PayzoOrderStatus, RechargeOrder } from '@/types/payzo';

const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

export const TransactionsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [filter, setFilter] = useState<'ALL' | PayzoOrderStatus | 'DISPUTES'>('ALL');
  const [selectedReceipt, setSelectedReceipt] = useState<RechargeOrder | null>(null);
  const [disputeOrder, setDisputeOrder] = useState<RechargeOrder | null>(null);

  const ordersQuery = useOrdersQuery(filter !== 'ALL' && filter !== 'DISPUTES' ? { status: filter } : undefined);
  const disputesQuery = useDisputesQuery();
  const syncStatusMutation = useSyncOrderStatusMutation();
  const syncDisputeMutation = useSyncDisputeMutation();

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);
  const disputes = useMemo(() => disputesQuery.data ?? [], [disputesQuery.data]);

  if (!user) {
    return (
      <Box className="payzo-page-shell">
        <Container maxWidth="sm" sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="h6" mb={2}>
            Sign in to view your Passbook &amp; Receipts
          </Typography>
          <Button component={RouterLink} to="/login" variant="contained" color="secondary">
            Sign In
          </Button>
        </Container>
      </Box>
    );
  }

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={2}>
          Passbook &amp; Transactions
        </Typography>

        <Tabs
          value={filter}
          onChange={(_, v) => setFilter(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ mb: 3, borderBottom: '1px solid #E2E8F0' }}
        >
          <Tab value="ALL" label="All" />
          <Tab value="SUCCESS" label="Success" />
          <Tab value="PENDING" label="Pending" />
          <Tab value="FAILED" label="Failed" />
          <Tab value="REFUNDED" label="Refunded" />
          <Tab value="DISPUTES" label={`Disputes (${disputes.length})`} />
        </Tabs>

        {filter === 'DISPUTES' ? (
          <Stack spacing={2}>
            {disputesQuery.isLoading && <CircularProgress size={24} />}
            {!disputesQuery.isLoading && disputes.length === 0 && (
              <Alert severity="info">No disputes raised yet.</Alert>
            )}
            {disputes.map((d) => (
              <Card key={d.disputeId}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="subtitle1" fontWeight={800}>
                        #{d.disputeId}
                      </Typography>
                      <Chip
                        size="small"
                        label={d.status.toUpperCase()}
                        color={
                          d.status === 'refunded'
                            ? 'success'
                            : d.status === 'open'
                              ? 'warning'
                              : 'error'
                        }
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Order #{d.orderId}
                    </Typography>
                  </Stack>
                  <Typography variant="body2">{d.reason}</Typography>
                  {d.providerReply && (
                    <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                      Operator Reply: {d.providerReply}
                    </Typography>
                  )}
                  {d.status === 'open' && (
                    <Button
                      size="small"
                      variant="outlined"
                      sx={{ mt: 1.5 }}
                      startIcon={<RefreshCw size={14} />}
                      disabled={syncDisputeMutation.isPending}
                      onClick={() => void syncDisputeMutation.mutateAsync(d.orderId)}
                    >
                      Refresh Dispute Status
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </Stack>
        ) : (
          <Stack spacing={2}>
            {ordersQuery.isLoading && <CircularProgress size={24} />}
            {!ordersQuery.isLoading && orders.length === 0 && (
              <Alert severity="info">No transactions found for this filter.</Alert>
            )}
            {orders.map((tx) => {
              const within10Days = Date.now() - new Date(tx.createdAt).getTime() <= TEN_DAYS_MS;
              return (
                <Card key={tx.orderId}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', sm: 'center' }}
                      gap={1}
                      mb={1}
                    >
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <Typography variant="subtitle1" fontWeight={800}>
                          #{tx.orderId}
                        </Typography>
                        <Chip size="small" label={tx.categoryLabel} />
                        <Chip
                          size="small"
                          label={tx.status}
                          color={
                            tx.status === 'SUCCESS'
                              ? 'success'
                              : tx.status === 'PENDING' || tx.status === 'INITIATED' || tx.status === 'DISPUTE_OPEN'
                                ? 'warning'
                                : 'error'
                          }
                        />
                      </Stack>
                      <Typography variant="h6" fontWeight={800}>
                        ₹{tx.amountRupees}
                      </Typography>
                    </Stack>

                    <Typography variant="body2">
                      {tx.operatorName} ({tx.operatorCode}) · {tx.accountNumber}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                      {new Date(tx.createdAt).toLocaleString()} · {tx.paymentMethod.toUpperCase()}
                      {tx.opid ? ` · OPID: ${tx.opid}` : ''}
                    </Typography>

                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Receipt size={15} />}
                        onClick={() => setSelectedReceipt(tx)}
                      >
                        Receipt
                      </Button>

                      {(tx.status === 'PENDING' || tx.status === 'INITIATED') && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<RefreshCw size={15} />}
                          disabled={syncStatusMutation.isPending}
                          onClick={() => void syncStatusMutation.mutateAsync(tx.orderId)}
                        >
                          Sync Status
                        </Button>
                      )}

                      {tx.status === 'SUCCESS' && within10Days && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<AlertCircle size={15} />}
                          onClick={() => setDisputeOrder(tx)}
                        >
                          Raise Dispute
                        </Button>
                      )}

                      <Button
                        size="small"
                        variant="contained"
                        color="secondary"
                        startIcon={<RotateCcw size={15} />}
                        onClick={() => navigate(tx.orderType === 'recharge' ? '/recharge' : '/bills')}
                      >
                        Repeat
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        )}

        <ReceiptDialog order={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
        <DisputeDialog order={disputeOrder} onClose={() => setDisputeOrder(null)} />
      </Container>
    </Box>
  );
};
