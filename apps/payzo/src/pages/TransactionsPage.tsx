import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { Receipt, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { usePayzoStore } from '@/store/usePayzoStore';
import { PayzoTransaction, TransactionStatus } from '@/types/payzo';

export const TransactionsPage: React.FC = () => {
  const navigate = useNavigate();
  const { transactions } = usePayzoStore();
  const [filter, setFilter] = useState<'all' | TransactionStatus>('all');
  const [selected, setSelected] = useState<PayzoTransaction | null>(null);

  const filtered = transactions.filter((t) => (filter === 'all' ? true : t.status === filter));

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={2}>
          Transaction History
        </Typography>

        <Tabs value={filter} onChange={(_, v) => setFilter(v)} sx={{ mb: 3, borderBottom: '1px solid #E2E8F0' }}>
          <Tab value="all" label={`All (${transactions.length})`} />
          <Tab value="success" label="Success" />
          <Tab value="pending" label="Pending" />
          <Tab value="failed" label="Failed" />
        </Tabs>

        <Stack spacing={2}>
          {filtered.map((tx) => (
            <Card key={tx.id}>
              <CardContent sx={{ p: 2.5 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={1} mb={1}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="subtitle1" fontWeight={800}>#{tx.id}</Typography>
                    <Chip size="small" label={tx.categoryLabel} />
                    <Chip
                      size="small"
                      label={tx.status.toUpperCase()}
                      color={tx.status === 'success' ? 'success' : tx.status === 'pending' ? 'warning' : 'error'}
                    />
                  </Stack>
                  <Typography variant="h6" fontWeight={800}>₹{tx.finalAmount}</Typography>
                </Stack>
                <Typography variant="body2">{tx.billerOrOperator} · {tx.accountNumber}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                  {new Date(tx.createdAt).toLocaleString()} · {tx.paymentMethod.toUpperCase()} (Simulated)
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button size="small" variant="outlined" startIcon={<Receipt size={15} />} onClick={() => setSelected(tx)}>
                    Receipt
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="secondary"
                    startIcon={<RotateCcw size={15} />}
                    onClick={() => navigate(tx.type === 'recharge' ? '/recharge' : '/bills')}
                  >
                    Repeat
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>

        <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} fullWidth maxWidth="xs">
          {selected && (
            <>
              <DialogTitle fontWeight={800}>Simulated Receipt #{selected.id}</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={1}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Amount</Typography><Typography variant="body2">₹{selected.amount}</Typography></Stack>
                  {selected.discount > 0 && <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="success.main">Promo ({selected.promoApplied})</Typography><Typography variant="body2" color="success.main">-₹{selected.discount}</Typography></Stack>}
                  <Divider />
                  <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={800}>Paid (Simulated)</Typography><Typography variant="subtitle1" fontWeight={800}>₹{selected.finalAmount}</Typography></Stack>
                </Stack>
              </DialogContent>
              <DialogActions><Button onClick={() => setSelected(null)}>Close</Button></DialogActions>
            </>
          )}
        </Dialog>
      </Container>
    </Box>
  );
};
