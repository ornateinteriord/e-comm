import React, { useMemo, useState } from 'react';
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
import { CheckCircle2, Smartphone, Tag } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { CIRCLES, DTH_OPERATORS, OPERATORS, RECHARGE_PLANS } from '@/data/mockData';
import { payzoService } from '@/services/payzoService';
import { usePayzoStore } from '@/store/usePayzoStore';
import { PaymentMethod, PayzoTransaction, RechargeMode } from '@/types/payzo';

export const RechargePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'dth' ? 'dth' : 'prepaid';
  const { addTransaction, deductWallet } = usePayzoStore();

  const [mode, setMode] = useState<RechargeMode>(initialMode);
  const [number, setNumber] = useState('9876543210');
  const [operator, setOperator] = useState(initialMode === 'dth' ? DTH_OPERATORS[0] : OPERATORS[0]);
  const [circle, setCircle] = useState(CIRCLES[0]);
  const [planTab, setPlanTab] = useState<'all' | 'popular' | 'unlimited' | 'data' | 'annual'>('all');
  const [amount, setAmount] = useState(299);
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PayzoTransaction | null>(null);

  const operatorList = mode === 'dth' ? DTH_OPERATORS : OPERATORS;

  const filteredPlans = useMemo(() => {
    return RECHARGE_PLANS.filter((p) => {
      if (mode === 'dth') return p.category === 'dth';
      if (p.category === 'dth') return false;
      const opMatch = p.operator === operator || planTab === 'all';
      const tabMatch = planTab === 'all' || p.category === planTab;
      return opMatch && tabMatch;
    });
  }, [mode, operator, planTab]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode !== 'dth' && number.replace(/\D/g, '').length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (mode === 'dth' && number.trim().length < 6) {
      setError('Enter a valid DTH subscriber ID (min 6 characters).');
      return;
    }
    if (amount <= 0) {
      setError('Amount must be greater than ₹0.');
      return;
    }

    setLoading(true);
    try {
      const res = await payzoService.pay({
        type: 'recharge',
        categoryLabel: mode === 'dth' ? 'DTH Recharge' : mode === 'postpaid' ? 'Mobile Postpaid' : 'Mobile Prepaid',
        billerOrOperator: mode === 'dth' ? operator : `${operator} · ${circle}`,
        accountNumber: number.trim(),
        amount,
        paymentMethod,
        promoCode,
      });
      addTransaction(res.transaction);
      if (paymentMethod === 'wallet') deductWallet(res.transaction.finalAmount);
      setReceipt(res.transaction);
    } catch {
      setError('Simulated recharge failed. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={1}>
          Mobile &amp; DTH Recharge
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Select operator, browse plans, and pay with simulated UPI, Card, or PayzoWallet.
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.15fr' }, gap: 3 }}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Tabs
                value={mode}
                onChange={(_, v) => {
                  const next = v as RechargeMode;
                  setMode(next);
                  setOperator(next === 'dth' ? DTH_OPERATORS[0] : OPERATORS[0]);
                  setReceipt(null);
                  setError(null);
                }}
                variant="fullWidth"
                sx={{ mb: 2.5, borderBottom: '1px solid #E2E8F0' }}
              >
                <Tab value="prepaid" label="Prepaid" />
                <Tab value="postpaid" label="Postpaid" />
                <Tab value="dth" label="DTH" />
              </Tabs>

              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

              {receipt ? (
                <Alert icon={<CheckCircle2 size={20} />} severity="success" sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" fontWeight={800}>
                    Simulated Recharge Successful (#{receipt.id})
                  </Typography>
                  <Typography variant="body2">
                    {receipt.billerOrOperator} · {receipt.accountNumber} · Paid ₹{receipt.finalAmount}
                    {receipt.discount > 0 ? ` (Saved ₹${receipt.discount} with ${receipt.promoApplied})` : ''}
                  </Typography>
                  <Button size="small" sx={{ mt: 1 }} onClick={() => setReceipt(null)}>
                    Do Another Recharge
                  </Button>
                </Alert>
              ) : (
                <Box component="form" onSubmit={handlePay}>
                  <Stack spacing={2}>
                    <TextField
                      fullWidth
                      label={mode === 'dth' ? 'Subscriber / VC Number' : '10-Digit Mobile Number'}
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <Box sx={{ mr: 1, display: 'flex', color: '#0D6EFD' }}>
                            <Smartphone size={17} />
                          </Box>
                        ),
                      }}
                    />

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField select fullWidth label="Operator" value={operator} onChange={(e) => setOperator(e.target.value)}>
                        {operatorList.map((op) => <MenuItem key={op} value={op}>{op}</MenuItem>)}
                      </TextField>
                      {mode !== 'dth' && (
                        <TextField select fullWidth label="Circle" value={circle} onChange={(e) => setCircle(e.target.value)}>
                          {CIRCLES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                        </TextField>
                      )}
                    </Stack>

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Amount (₹)"
                        value={amount}
                        onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 0))}
                      />
                      <TextField
                        fullWidth
                        label="Promo (try PAYZO50)"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        InputProps={{
                          startAdornment: <Box sx={{ mr: 0.75, display: 'flex' }}><Tag size={15} /></Box>,
                        }}
                      />
                    </Stack>

                    <Box>
                      <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ mb: 0.75, display: 'block' }}>
                        Payment Method (Simulated)
                      </Typography>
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
                    </Box>

                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      disabled={loading}
                      sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' } }}
                    >
                      {loading ? 'Processing Simulated Pay...' : `Proceed to Pay ₹${amount}`}
                    </Button>
                  </Stack>
                </Box>
              )}
            </CardContent>
          </Card>

          {/* Plans Browser */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={800} mb={1.5}>
                Browse Plans ({operator})
              </Typography>
              {mode !== 'dth' && (
                <Tabs
                  value={planTab}
                  onChange={(_, v) => setPlanTab(v)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{ mb: 2, borderBottom: '1px solid #E2E8F0' }}
                >
                  <Tab value="all" label="All" />
                  <Tab value="popular" label="Popular" />
                  <Tab value="unlimited" label="Unlimited 5G" />
                  <Tab value="data" label="Data" />
                  <Tab value="annual" label="Annual" />
                </Tabs>
              )}

              <Stack spacing={1.25}>
                {filteredPlans.map((plan) => (
                  <Box
                    key={plan.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setOperator(plan.operator);
                      setAmount(plan.amount);
                    }}
                    sx={{
                      p: 1.5,
                      borderRadius: 1.5,
                      border: amount === plan.amount ? '2px solid #0D6EFD' : '1px solid #E2E8F0',
                      bgcolor: amount === plan.amount ? '#EFF6FF' : '#FFFFFF',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="subtitle1" fontWeight={800}>₹{plan.amount}</Typography>
                        <Chip size="small" label={plan.validity} sx={{ bgcolor: '#FFF7ED', color: '#C2410C' }} />
                        <Typography variant="caption" fontWeight={700} color="secondary.main">
                          {plan.data}
                        </Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {plan.operator} · {plan.benefits}
                      </Typography>
                    </Box>
                    <Button size="small" variant="contained" color="secondary" sx={{ borderRadius: 1.5, px: 2 }}>
                      ₹{plan.amount}
                    </Button>
                  </Box>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Box>
      </Container>
    </Box>
  );
};
