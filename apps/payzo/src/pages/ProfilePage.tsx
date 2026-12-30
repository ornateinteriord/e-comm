import React, { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Receipt, Save, Trash2, Wallet } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { getApiErrorMessage } from '@/api/httpClient';
import {
  payzoKeys,
  useCreateWalletTopupMutation,
  useSavedBillerMutations,
  useUpdateProfileMutation,
  useWalletQuery,
} from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';
import { PayzoPaymentMethod } from '@/types/payzo';
import { launchPayzoRazorpayCheckout } from '@/utils/razorpay';

export const ProfilePage: React.FC = () => {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const walletQuery = useWalletQuery();
  const updateProfileMutation = useUpdateProfileMutation();
  const { addMutation, removeMutation } = useSavedBillerMutations();
  const topupMutation = useCreateWalletTopupMutation();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [preferredPayment, setPreferredPayment] = useState<PayzoPaymentMethod>(
    user?.preferredPayment ?? 'razorpay',
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [topupAmount, setTopupAmount] = useState(500);
  const [topupLoading, setTopupLoading] = useState(false);

  const [nickname, setNickname] = useState('');
  const [billerOrOperator, setBillerOrOperator] = useState('BESCOM (Bengaluru)');
  const [accountNumber, setAccountNumber] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setCity(user.city ?? '');
      setPreferredPayment(user.preferredPayment);
    }
  }, [user]);

  if (!user) {
    return (
      <Box className="payzo-page-shell">
        <Container maxWidth="sm" sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="h6" mb={2}>
            You are signed out
          </Typography>
          <Button component={RouterLink} to="/login" variant="contained" color="secondary">
            Go to Login
          </Button>
        </Container>
      </Box>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    try {
      await updateProfileMutation.mutateAsync({ name, email, city, preferredPayment });
      setSavedNotice('Profile updated successfully.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleAddBiller = async () => {
    if (!nickname.trim() || !accountNumber.trim()) return;
    setError(null);
    try {
      await addMutation.mutateAsync({
        nickname: nickname.trim(),
        category: 'utility',
        billerOrOperator: billerOrOperator.trim(),
        accountNumber: accountNumber.trim(),
      });
      setNickname('');
      setAccountNumber('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleTopup = async () => {
    setError(null);
    setSavedNotice(null);
    if (topupAmount < 10) {
      setError('Minimum wallet top-up is ₹10.');
      return;
    }
    setTopupLoading(true);
    try {
      const payData = await topupMutation.mutateAsync(topupAmount);
      await launchPayzoRazorpayCheckout({
        payData,
        description: `Payzo Wallet Top-Up ₹${topupAmount}`,
        onSuccess: async () => {
          void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
          void qc.invalidateQueries({ queryKey: payzoKeys.me });
          setSavedNotice(`₹${topupAmount} added to your Payzo Wallet.`);
          setTopupLoading(false);
        },
        onError: (msg) => {
          setError(msg);
          setTopupLoading(false);
        },
        onDismiss: () => {
          setTopupLoading(false);
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setTopupLoading(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={3}>
          Payzo Profile, Wallet &amp; Saved Billers
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {savedNotice && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {savedNotice}
          </Alert>
        )}

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={2} mb={3}>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Avatar sx={{ width: 56, height: 56, bgcolor: '#0D6EFD', fontSize: 22 }}>
                    {user.name.charAt(0).toUpperCase()}
                  </Avatar>
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="h6" fontWeight={800}>
                        {user.name}
                      </Typography>
                      <Chip
                        size="small"
                        label={user.authSource === 'eshopy' ? 'E-Shopy Linked' : 'Payzo Account'}
                        sx={{
                          bgcolor: user.authSource === 'eshopy' ? '#FFF7ED' : '#EFF6FF',
                          color: user.authSource === 'eshopy' ? '#C2410C' : '#0D6EFD',
                          fontWeight: 700,
                        }}
                      />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      ID: {user.customerId} · {user.mobileNumber}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1} alignItems="center">
                  <TextField
                    size="small"
                    type="number"
                    label="Add Money (₹)"
                    value={topupAmount}
                    onChange={(e) => setTopupAmount(Math.max(10, Number(e.target.value) || 0))}
                    sx={{ width: 140 }}
                  />
                  <Button
                    variant="contained"
                    startIcon={<Wallet size={16} />}
                    disabled={topupLoading}
                    onClick={handleTopup}
                    sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' } }}
                  >
                    {topupLoading ? 'Processing...' : `Top Up ₹${topupAmount}`}
                  </Button>
                </Stack>
              </Stack>

              <Typography variant="subtitle2" fontWeight={700} color="primary" mb={2}>
                Wallet Balance: ₹{(walletQuery.data?.walletBalance ?? user.walletBalance).toLocaleString('en-IN')}
              </Typography>

              <Box component="form" onSubmit={handleSave}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
                    <TextField fullWidth label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                    <TextField
                      fullWidth
                      select
                      label="Preferred Payment"
                      value={preferredPayment}
                      onChange={(e) => setPreferredPayment(e.target.value as PayzoPaymentMethod)}
                    >
                      <MenuItem value="razorpay">Razorpay (UPI / Card / Netbanking)</MenuItem>
                      <MenuItem value="wallet">Payzo Wallet</MenuItem>
                    </TextField>
                  </Stack>
                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      color="secondary"
                      startIcon={<Save size={16} />}
                      disabled={updateProfileMutation.isPending}
                    >
                      {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={800} mb={2}>
                Saved Billers &amp; Numbers
              </Typography>
              <Stack spacing={1.25} mb={2.5}>
                {user.savedBillers.length === 0 && (
                  <Typography variant="body2" color="text.secondary">
                    No saved billers yet.
                  </Typography>
                )}
                {user.savedBillers.map((b) => (
                  <Stack
                    key={b.id}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ p: 1.5, border: '1px solid #E2E8F0', borderRadius: 2 }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Receipt size={18} color="#0D6EFD" />
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>
                          {b.nickname}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {b.billerOrOperator} · {b.accountNumber}
                        </Typography>
                      </Box>
                    </Stack>
                    <IconButton
                      aria-label="Remove biller"
                      onClick={() => void removeMutation.mutateAsync(b.id)}
                      size="small"
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>

              <Divider sx={{ mb: 2 }} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField size="small" label="Nickname" placeholder="Home Electricity" value={nickname} onChange={(e) => setNickname(e.target.value)} />
                <TextField size="small" label="Biller / Operator" value={billerOrOperator} onChange={(e) => setBillerOrOperator(e.target.value)} />
                <TextField size="small" label="Consumer / Mobile No" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                <Button variant="contained" startIcon={<Plus size={16} />} onClick={handleAddBiller} disabled={addMutation.isPending}>
                  Add
                </Button>
              </Stack>
            </CardContent>
          </Card>

          {walletQuery.data?.ledger?.length ? (
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" fontWeight={800} mb={2}>
                  Wallet Ledger
                </Typography>
                <Stack spacing={1}>
                  {walletQuery.data.ledger.slice(0, 10).map((entry) => (
                    <Stack
                      key={entry.ledgerId}
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ p: 1.25, border: '1px solid #E2E8F0', borderRadius: 1.5 }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {entry.note}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(entry.createdAt).toLocaleString()} · Balance: ₹{(entry.balanceAfterPaise / 100).toFixed(2)}
                        </Typography>
                      </Box>
                      <Typography
                        variant="subtitle2"
                        fontWeight={800}
                        color={entry.txType === 'DEBIT' ? 'error.main' : 'success.main'}
                      >
                        {entry.txType === 'DEBIT' ? '-' : '+'}₹{(entry.amountPaise / 100).toFixed(2)}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          ) : null}
        </Stack>
      </Container>
    </Box>
  );
};
