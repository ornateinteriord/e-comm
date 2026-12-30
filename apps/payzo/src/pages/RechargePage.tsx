import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { Search, Smartphone, Tv } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { getApiErrorMessage } from '@/api/httpClient';
import { PaymentResultCard } from '@/components/recharge/PaymentResultCard';
import { PlansBrowser } from '@/components/recharge/PlansBrowser';
import {
  payzoKeys,
  useCirclesQuery,
  useCreateRazorpayOrderMutation,
  useDetectDthOperatorMutation,
  useDetectMobileOperatorMutation,
  useDthInfoQuery,
  useExecuteWalletOrderMutation,
  useOperatorsQuery,
} from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';
import { PayzoPaymentMethod, PayzoServiceCategory, RechargeMode, RechargeOrder } from '@/types/payzo';
import { launchPayzoRazorpayCheckout } from '@/utils/razorpay';

export const RechargePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuthStore();

  const initialModeParam = searchParams.get('mode');
  const initialMode: RechargeMode =
    initialModeParam === 'dth' ? 'dth' : initialModeParam === 'postpaid' ? 'postpaid' : 'prepaid';

  const [mode, setMode] = useState<RechargeMode>(initialMode);
  const serviceCategory: PayzoServiceCategory =
    mode === 'dth' ? 'dth' : mode === 'postpaid' ? 'mobile_postpaid' : 'mobile_prepaid';

  const operatorsQuery = useOperatorsQuery(serviceCategory);
  const circlesQuery = useCirclesQuery();
  const detectMobileMutation = useDetectMobileOperatorMutation();
  const detectDthMutation = useDetectDthOperatorMutation();
  const executeWalletMutation = useExecuteWalletOrderMutation();
  const createRazorpayMutation = useCreateRazorpayOrderMutation();

  const operators = useMemo(() => operatorsQuery.data ?? [], [operatorsQuery.data]);
  const circles = useMemo(() => circlesQuery.data ?? [], [circlesQuery.data]);

  const [accountNumber, setAccountNumber] = useState('');
  const [operatorCode, setOperatorCode] = useState('A');
  const [circleCode, setCircleCode] = useState('9');
  const [amount, setAmount] = useState(299);
  const [paymentMethod, setPaymentMethod] = useState<PayzoPaymentMethod>('razorpay');
  const [dthInfoEnabled, setDthInfoEnabled] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RechargeOrder | null>(null);

  useEffect(() => {
    if (operators.length > 0 && !operators.some((o) => o.a1OperatorCode === operatorCode)) {
      setOperatorCode(operators[0].a1OperatorCode);
    }
  }, [operators, operatorCode]);

  useEffect(() => {
    if (mode !== 'dth' && circles.length > 0 && !circles.some((c) => c.a1CircleCode === circleCode)) {
      setCircleCode(circles[0].a1CircleCode);
    }
  }, [mode, circles, circleCode]);

  const selectedOperator = useMemo(
    () => operators.find((o) => o.a1OperatorCode === operatorCode) ?? operators[0],
    [operators, operatorCode],
  );
  const selectedCircle = useMemo(
    () => circles.find((c) => c.a1CircleCode === circleCode),
    [circles, circleCode],
  );

  const dthInfoQuery = useDthInfoQuery(operatorCode, accountNumber, mode === 'dth' && dthInfoEnabled);

  const handleDetectMobile = async (mobile: string) => {
    const digits = mobile.replace(/\D/g, '');
    if (digits.length !== 10) return;
    try {
      const detected = await detectMobileMutation.mutateAsync(digits);
      if (detected.opCode) {
        const matchOp = operators.find(
          (o) => o.a1OperatorCode === detected.opCode || o.planApiOperatorCode === detected.opCode,
        );
        if (matchOp) setOperatorCode(matchOp.a1OperatorCode);
      }
      if (detected.a1CircleCode) {
        setCircleCode(detected.a1CircleCode);
      }
    } catch {
      // keep manual selection
    }
  };

  const handleDetectDth = async () => {
    if (accountNumber.trim().length < 6) {
      setError('Enter a valid DTH Subscriber / VC number first.');
      return;
    }
    setError(null);
    try {
      const res = await detectDthMutation.mutateAsync(accountNumber.trim());
      if (res.operatorCode) setOperatorCode(res.operatorCode);
      setDthInfoEnabled(true);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      navigate('/login');
      return;
    }

    if (mode !== 'dth' && accountNumber.replace(/\D/g, '').length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (mode === 'dth' && accountNumber.trim().length < 6) {
      setError('Enter a valid DTH subscriber / VC number.');
      return;
    }
    if (amount < 10) {
      setError('Minimum recharge amount is ₹10.');
      return;
    }

    const payload = {
      orderType: 'recharge' as const,
      serviceCategory,
      categoryLabel:
        mode === 'dth' ? 'DTH Recharge' : mode === 'postpaid' ? 'Mobile Postpaid' : 'Mobile Prepaid',
      operatorCode: selectedOperator?.a1OperatorCode ?? operatorCode,
      circleCode: mode === 'dth' ? '0' : circleCode,
      circleName: mode === 'dth' ? undefined : selectedCircle?.name,
      accountNumber: mode === 'dth' ? accountNumber.trim() : accountNumber.replace(/\D/g, '').slice(-10),
      amountRupees: amount,
    };

    setProcessing(true);
    try {
      if (paymentMethod === 'wallet') {
        const order = await executeWalletMutation.mutateAsync(payload);
        setReceipt(order);
        return;
      }

      const payData = await createRazorpayMutation.mutateAsync(payload);
      await launchPayzoRazorpayCheckout({
        payData,
        description: `${payload.categoryLabel} · ${selectedOperator?.name ?? operatorCode} (${payload.accountNumber})`,
        onSuccess: async (verified) => {
          void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
          void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
          void qc.invalidateQueries({ queryKey: payzoKeys.me });
          if (verified?.order) {
            setReceipt(verified.order);
          }
          setProcessing(false);
        },
        onError: (msg) => {
          setError(msg);
          setProcessing(false);
        },
        onDismiss: () => {
          setError('Razorpay checkout closed before completing payment.');
          setProcessing(false);
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setProcessing(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={0.75}>
          Mobile &amp; DTH Recharge
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Auto-detect operator &amp; circle, browse live plans or R-Offers, and pay via Razorpay or Payzo Wallet.
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.15fr' }, gap: 3 }}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Tabs
                value={mode}
                onChange={(_, v) => {
                  const next = v as RechargeMode;
                  setMode(next);
                  setReceipt(null);
                  setError(null);
                  setDthInfoEnabled(false);
                }}
                variant="fullWidth"
                sx={{ mb: 2.5, borderBottom: '1px solid #E2E8F0' }}
              >
                <Tab value="prepaid" label="Prepaid" />
                <Tab value="postpaid" label="Postpaid" />
                <Tab value="dth" label="DTH" />
              </Tabs>

              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}

              {receipt ? (
                <PaymentResultCard
                  order={receipt}
                  onOrderUpdated={(updated) => setReceipt(updated)}
                  onReset={() => setReceipt(null)}
                />
              ) : (
                <Box component="form" onSubmit={handleSubmit}>
                  <Stack spacing={2}>
                    <Stack direction="row" spacing={1}>
                      <TextField
                        fullWidth
                        required
                        label={selectedOperator?.accountLabel ?? (mode === 'dth' ? 'Subscriber / VC Number' : '10-Digit Mobile Number')}
                        placeholder={selectedOperator?.accountPlaceholder ?? ''}
                        value={accountNumber}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAccountNumber(val);
                          if (mode !== 'dth' && val.replace(/\D/g, '').length === 10) {
                            void handleDetectMobile(val);
                          }
                        }}
                        InputProps={{
                          startAdornment: (
                            <Box sx={{ mr: 1, display: 'flex', color: '#0D6EFD' }}>
                              {mode === 'dth' ? <Tv size={17} /> : <Smartphone size={17} />}
                            </Box>
                          ),
                        }}
                      />
                      {mode === 'dth' && (
                        <Button
                          variant="outlined"
                          onClick={handleDetectDth}
                          disabled={detectDthMutation.isPending}
                          sx={{ minWidth: 110 }}
                          startIcon={<Search size={15} />}
                        >
                          Verify VC
                        </Button>
                      )}
                    </Stack>

                    {mode === 'dth' && dthInfoQuery.data && (
                      <Alert severity="info" sx={{ py: 0.5 }}>
                        <Typography variant="caption" fontWeight={700} display="block">
                          {dthInfoQuery.data.customerName} · Balance: ₹{dthInfoQuery.data.balance ?? '—'}
                        </Typography>
                        {dthInfoQuery.data.monthlyPlan && (
                          <Typography variant="caption" color="text.secondary">
                            Plan: {dthInfoQuery.data.monthlyPlan}
                          </Typography>
                        )}
                      </Alert>
                    )}

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        select
                        fullWidth
                        label="Operator"
                        value={operatorCode}
                        onChange={(e) => setOperatorCode(e.target.value)}
                      >
                        {operators.map((op) => (
                          <MenuItem key={op.id} value={op.a1OperatorCode}>
                            {op.name}
                          </MenuItem>
                        ))}
                      </TextField>

                      {mode !== 'dth' && (
                        <TextField
                          select
                          fullWidth
                          label="Circle"
                          value={circleCode}
                          onChange={(e) => setCircleCode(e.target.value)}
                        >
                          {circles.map((c) => (
                            <MenuItem key={c.code} value={c.a1CircleCode}>
                              {c.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      )}
                    </Stack>

                    <TextField
                      fullWidth
                      required
                      type="number"
                      label="Amount (₹)"
                      inputProps={{ min: 10 }}
                      value={amount}
                      onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                    />

                    <Box>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                          Payment Method
                        </Typography>
                        {user && (
                          <Chip
                            size="small"
                            label={`Wallet: ₹${user.walletBalance.toLocaleString('en-IN')}`}
                            sx={{ bgcolor: '#EFF6FF', color: '#0D6EFD', fontWeight: 700 }}
                          />
                        )}
                      </Stack>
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
                    </Box>

                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      disabled={processing}
                      sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' }, fontWeight: 800 }}
                    >
                      {processing
                        ? 'Processing...'
                        : user
                          ? `Pay ₹${amount}`
                          : 'Sign In to Pay'}
                    </Button>
                  </Stack>
                </Box>
              )}
            </CardContent>
          </Card>

          <PlansBrowser
            mode={mode}
            operatorCode={selectedOperator?.planApiOperatorCode ?? operatorCode}
            operatorName={selectedOperator?.name ?? ''}
            circleCode={circleCode}
            mobileNumber={accountNumber}
            selectedAmount={amount}
            onSelectPlan={(plan) => setAmount(plan.rs)}
          />
        </Box>
      </Container>
    </Box>
  );
};
