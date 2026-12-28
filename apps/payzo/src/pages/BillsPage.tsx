import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { CheckCircle2, Receipt, Search, Tag } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { BILLERS } from '@/data/mockData';
import { payzoService } from '@/services/payzoService';
import { usePayzoStore } from '@/store/usePayzoStore';
import { BillCategory, FetchedBill, PaymentMethod, PayzoTransaction } from '@/types/payzo';

const BILL_CATEGORIES: { value: BillCategory; label: string }[] = [
  { value: 'electricity', label: 'Electricity' },
  { value: 'water', label: 'Water' },
  { value: 'gas', label: 'Piped Gas' },
  { value: 'broadband', label: 'Broadband' },
  { value: 'fastag', label: 'FASTag' },
  { value: 'credit_card', label: 'Credit Card' },
];

export const BillsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialCat = (searchParams.get('cat') as BillCategory) || 'electricity';
  const { addTransaction, deductWallet } = usePayzoStore();

  const [category, setCategory] = useState<BillCategory>(initialCat);
  const categoryBillers = useMemo(() => BILLERS.filter((b) => b.category === category), [category]);
  const [billerId, setBillerId] = useState(categoryBillers[0]?.id ?? BILLERS[0].id);
  const [consumerNumber, setConsumerNumber] = useState(categoryBillers[0]?.sampleConsumerId ?? '');
  const [fetchedBill, setFetchedBill] = useState<FetchedBill | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [fetching, setFetching] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PayzoTransaction | null>(null);

  const handleCategoryChange = (next: BillCategory) => {
    setCategory(next);
    const list = BILLERS.filter((b) => b.category === next);
    setBillerId(list[0]?.id ?? '');
    setConsumerNumber(list[0]?.sampleConsumerId ?? '');
    setFetchedBill(null);
    setReceipt(null);
    setError(null);
  };

  const handleFetchBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!consumerNumber.trim() || consumerNumber.trim().length < 4) {
      setError('Enter a valid consumer / account number.');
      return;
    }

    setFetching(true);
    try {
      const res = await payzoService.fetchBill(billerId, consumerNumber.trim());
      setFetchedBill(res.bill);
      setReceipt(null);
    } catch {
      setError('Unable to fetch simulated bill.');
    } finally {
      setFetching(false);
    }
  };

  const handlePayBill = async () => {
    if (!fetchedBill) return;
    setPaying(true);
    setError(null);
    try {
      const res = await payzoService.pay({
        type: 'bill',
        categoryLabel: BILL_CATEGORIES.find((c) => c.value === category)?.label ?? 'Utility Bill',
        billerOrOperator: fetchedBill.billerName,
        accountNumber: fetchedBill.consumerNumber,
        amount: fetchedBill.amount,
        paymentMethod,
        promoCode,
      });
      addTransaction(res.transaction);
      if (paymentMethod === 'wallet') deductWallet(res.transaction.finalAmount);
      setReceipt(res.transaction);
      setFetchedBill(null);
    } catch {
      setError('Simulated bill payment failed.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={1}>
          Utility Bill Payments
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Fetch your simulated bill and pay Electricity, Water, Gas, Broadband, FASTag, or Credit Card bills.
        </Typography>

        <Card>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={3}>
              {BILL_CATEGORIES.map((c) => (
                <Chip
                  key={c.value}
                  label={c.label}
                  clickable
                  onClick={() => handleCategoryChange(c.value)}
                  sx={{
                    bgcolor: category === c.value ? '#0B1B53' : '#F1F5F9',
                    color: category === c.value ? '#FFFFFF' : '#0B1B53',
                    fontWeight: 700,
                  }}
                />
              ))}
            </Stack>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {receipt && (
              <Alert icon={<CheckCircle2 size={20} />} severity="success" sx={{ mb: 3 }}>
                <Typography variant="subtitle2" fontWeight={800}>
                  Simulated Bill Paid (#{receipt.id})
                </Typography>
                <Typography variant="body2">
                  {receipt.billerOrOperator} · {receipt.accountNumber} · Paid ₹{receipt.finalAmount}
                </Typography>
              </Alert>
            )}

            <Box component="form" onSubmit={handleFetchBill}>
              <Stack spacing={2}>
                <TextField
                  select
                  fullWidth
                  label="Select Biller"
                  value={billerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setBillerId(id);
                    const found = BILLERS.find((b) => b.id === id);
                    if (found) setConsumerNumber(found.sampleConsumerId);
                    setFetchedBill(null);
                  }}
                >
                  {categoryBillers.map((b) => (
                    <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>
                  ))}
                </TextField>

                <TextField
                  fullWidth
                  label="Consumer / Account Number"
                  value={consumerNumber}
                  onChange={(e) => setConsumerNumber(e.target.value)}
                  required
                />

                <Box>
                  <Button type="submit" variant="contained" color="secondary" startIcon={<Search size={16} />} disabled={fetching}>
                    {fetching ? 'Fetching Bill...' : 'Fetch Simulated Bill'}
                  </Button>
                </Box>
              </Stack>
            </Box>

            {fetchedBill && (
              <Box sx={{ mt: 3, p: 2.5, borderRadius: 2, bgcolor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Receipt size={18} color="#0D6EFD" />
                    <Typography variant="subtitle1" fontWeight={800}>
                      {fetchedBill.billerName}
                    </Typography>
                  </Stack>
                  <Typography variant="h5" fontWeight={800} color="#0B1B53">
                    ₹{fetchedBill.amount}
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Consumer: {fetchedBill.customerName} ({fetchedBill.consumerNumber}) · Due: {fetchedBill.dueDate}
                </Typography>

                <Divider sx={{ my: 2 }} />

                <Stack spacing={2}>
                  <TextField
                    size="small"
                    label="Promo Code (try PAYZO50)"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    InputProps={{
                      startAdornment: <Box sx={{ mr: 0.75, display: 'flex' }}><Tag size={15} /></Box>,
                    }}
                  />

                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={paymentMethod}
                    onChange={(_, v) => v && setPaymentMethod(v as PaymentMethod)}
                  >
                    <ToggleButton value="upi">UPI</ToggleButton>
                    <ToggleButton value="card">Card</ToggleButton>
                    <ToggleButton value="wallet">PayzoWallet</ToggleButton>
                  </ToggleButtonGroup>

                  <Button
                    fullWidth
                    size="large"
                    variant="contained"
                    onClick={handlePayBill}
                    disabled={paying}
                    sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' } }}
                  >
                    {paying ? 'Processing...' : `Pay Bill ₹${fetchedBill.amount} (Simulated)`}
                  </Button>
                </Stack>
              </Box>
            )}
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};
