import React, { useEffect, useMemo, useState } from 'react';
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
import { useQueryClient } from '@tanstack/react-query';
import { Receipt, Search } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { getApiErrorMessage } from '@/api/httpClient';
import { DynamicBillerFields } from '@/components/bills/DynamicBillerFields';
import { PaymentResultCard } from '@/components/recharge/PaymentResultCard';
import { BILL_CATEGORIES } from '@/constants/categories';
import {
  payzoKeys,
  useCreateRazorpayOrderMutation,
  useExecuteWalletOrderMutation,
  useFetchBillMutation,
  useOperatorsQuery,
} from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';
import {
  BillFetchResult,
  PayzoPaymentMethod,
  PayzoServiceCategory,
  RechargeOrder,
} from '@/types/payzo';
import { launchPayzoRazorpayCheckout } from '@/utils/razorpay';

export const BillsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuthStore();

  const initialCatParam = (searchParams.get('cat') as PayzoServiceCategory) || 'electricity';
  const validInitialCat = BILL_CATEGORIES.some((c) => c.value === initialCatParam)
    ? initialCatParam
    : 'electricity';

  const [category, setCategory] = useState<PayzoServiceCategory>(validInitialCat);
  const operatorsQuery = useOperatorsQuery(category);
  const fetchBillMutation = useFetchBillMutation();
  const executeWalletMutation = useExecuteWalletOrderMutation();
  const createRazorpayMutation = useCreateRazorpayOrderMutation();

  const billers = useMemo(() => operatorsQuery.data ?? [], [operatorsQuery.data]);
  const [operatorCode, setOperatorCode] = useState('');
  const [consumerNumber, setConsumerNumber] = useState('');
  const [extraParams, setExtraParams] = useState<{ value1?: string; value2?: string }>({});
  const [manualAmount, setManualAmount] = useState<number>(500);
  const [fetchedBill, setFetchedBill] = useState<BillFetchResult | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PayzoPaymentMethod>('razorpay');
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RechargeOrder | null>(null);

  useEffect(() => {
    if (billers.length > 0 && !billers.some((b) => b.a1OperatorCode === operatorCode)) {
      setOperatorCode(billers[0].a1OperatorCode);
      setExtraParams({});
      setFetchedBill(null);
    }
  }, [billers, operatorCode]);

  const selectedBiller = useMemo(
    () => billers.find((b) => b.a1OperatorCode === operatorCode) ?? billers[0],
    [billers, operatorCode],
  );

  const handleCategoryChange = (next: PayzoServiceCategory) => {
    setCategory(next);
    setConsumerNumber('');
    setExtraParams({});
    setFetchedBill(null);
    setReceipt(null);
    setError(null);
  };

  const handleFetchBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    if (!selectedBiller) return;

    try {
      const res = await fetchBillMutation.mutateAsync({
        operatorCode: selectedBiller.a1OperatorCode,
        consumerNumber: consumerNumber.trim(),
        value1: extraParams.value1,
        value2: extraParams.value2,
      });
      setFetchedBill(res.bill);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const payableRupees = selectedBiller?.requiresBillFetch
    ? fetchedBill?.dueAmount ?? 0
    : manualAmount;

  const handlePayBill = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    if (!user) {
      navigate('/login');
      return;
    }
    if (!selectedBiller) return;
    if (payableRupees < selectedBiller.minAmount) {
      setError(`Minimum payment for ${selectedBiller.name} is ₹${selectedBiller.minAmount}.`);
      return;
    }

    const catLabel = BILL_CATEGORIES.find((c) => c.value === category)?.label ?? 'Utility Bill';
    const payload = {
      orderType: 'bill' as const,
      serviceCategory: category,
      categoryLabel: catLabel,
      operatorCode: selectedBiller.a1OperatorCode,
      circleCode: '0',
      accountNumber: consumerNumber.trim(),
      amountRupees: payableRupees,
      extraParams,
      billFetchSnapshot: fetchedBill
        ? {
            customerName: fetchedBill.customerName,
            dueAmount: fetchedBill.dueAmount,
            dueDate: fetchedBill.dueDate,
            billNumber: fetchedBill.billNumber,
            billDate: fetchedBill.billDate,
          }
        : undefined,
    };

    setPaying(true);
    try {
      if (paymentMethod === 'wallet') {
        const order = await executeWalletMutation.mutateAsync(payload);
        setReceipt(order);
        setFetchedBill(null);
        return;
      }

      const payData = await createRazorpayMutation.mutateAsync(payload);
      await launchPayzoRazorpayCheckout({
        payData,
        description: `${catLabel} · ${selectedBiller.name} (${payload.accountNumber})`,
        onSuccess: async (verified) => {
          void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
          void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
          void qc.invalidateQueries({ queryKey: payzoKeys.me });
          if (verified?.order) {
            setReceipt(verified.order);
          }
          setFetchedBill(null);
          setPaying(false);
        },
        onError: (msg) => {
          setError(msg);
          setPaying(false);
        },
        onDismiss: () => {
          setError('Razorpay checkout closed before completing payment.');
          setPaying(false);
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setPaying(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={0.75}>
          Utility Bill Payments &amp; Digital Vouchers
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Fetch live bills across Electricity, Water, Gas, Broadband, FASTag, Insurance, or purchase Google Play codes.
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

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {receipt && (
              <PaymentResultCard
                order={receipt}
                onOrderUpdated={(updated) => setReceipt(updated)}
                onReset={() => setReceipt(null)}
              />
            )}

            <Box component="form" onSubmit={selectedBiller?.requiresBillFetch ? handleFetchBill : handlePayBill}>
              <Stack spacing={2}>
                <TextField
                  select
                  fullWidth
                  label="Select Biller"
                  value={selectedBiller?.a1OperatorCode ?? ''}
                  onChange={(e) => {
                    setOperatorCode(e.target.value);
                    setExtraParams({});
                    setFetchedBill(null);
                  }}
                >
                  {billers.map((b) => (
                    <MenuItem key={b.id} value={b.a1OperatorCode}>
                      {b.name}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  fullWidth
                  required
                  label={selectedBiller?.accountLabel ?? 'Consumer / Account Number'}
                  placeholder={selectedBiller?.accountPlaceholder ?? ''}
                  value={consumerNumber}
                  onChange={(e) => setConsumerNumber(e.target.value)}
                />

                {selectedBiller && (
                  <DynamicBillerFields
                    fields={selectedBiller.extraFields}
                    values={extraParams}
                    onChange={(k, v) => setExtraParams((prev) => ({ ...prev, [k]: v }))}
                  />
                )}

                {selectedBiller?.requiresBillFetch ? (
                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      color="secondary"
                      startIcon={<Search size={16} />}
                      disabled={fetchBillMutation.isPending}
                    >
                      {fetchBillMutation.isPending ? 'Fetching Bill...' : 'Fetch Bill'}
                    </Button>
                  </Box>
                ) : (
                  <Stack spacing={2}>
                    <TextField
                      fullWidth
                      required
                      type="number"
                      label="Amount (₹)"
                      inputProps={{ min: selectedBiller?.minAmount ?? 10 }}
                      value={manualAmount}
                      onChange={(e) => setManualAmount(Math.max(0, Number(e.target.value) || 0))}
                    />
                    <ToggleButtonGroup
                      exclusive
                      fullWidth
                      size="small"
                      value={paymentMethod}
                      onChange={(_, v) => v && setPaymentMethod(v as PayzoPaymentMethod)}
                    >
                      <ToggleButton value="razorpay">Razorpay (UPI / Card / Netbanking)</ToggleButton>
                      <ToggleButton value="wallet">Payzo Wallet</ToggleButton>
                    </ToggleButtonGroup>
                    <Button
                      type="submit"
                      size="large"
                      variant="contained"
                      disabled={paying}
                      sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' }, fontWeight: 800 }}
                    >
                      {paying ? 'Processing...' : user ? `Pay ₹${manualAmount}` : 'Sign In to Pay'}
                    </Button>
                  </Stack>
                )}
              </Stack>
            </Box>

            {fetchedBill && (
              <Box sx={{ mt: 3, p: 2.5, borderRadius: 2, bgcolor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Receipt size={18} color="#0D6EFD" />
                    <Typography variant="subtitle1" fontWeight={800}>
                      {selectedBiller?.name}
                    </Typography>
                  </Stack>
                  <Typography variant="h5" fontWeight={800} color="#0B1B53">
                    ₹{fetchedBill.dueAmount}
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Consumer: <strong>{fetchedBill.customerName}</strong> ({consumerNumber}) · Bill #{fetchedBill.billNumber} · Due: {fetchedBill.dueDate}
                </Typography>

                <Divider sx={{ my: 2 }} />

                <Stack spacing={2}>
                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    size="small"
                    value={paymentMethod}
                    onChange={(_, v) => v && setPaymentMethod(v as PayzoPaymentMethod)}
                  >
                    <ToggleButton value="razorpay">Razorpay (UPI / Card / Netbanking)</ToggleButton>
                    <ToggleButton value="wallet">Payzo Wallet</ToggleButton>
                  </ToggleButtonGroup>

                  <Button
                    fullWidth
                    size="large"
                    variant="contained"
                    onClick={() => void handlePayBill()}
                    disabled={paying}
                    sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' }, fontWeight: 800 }}
                  >
                    {paying ? 'Processing...' : user ? `Pay Bill ₹${fetchedBill.dueAmount}` : 'Sign In to Pay'}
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
