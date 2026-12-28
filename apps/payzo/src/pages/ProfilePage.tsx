import React, { useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Plus, Receipt, Save, Trash2 } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { usePayzoStore } from '@/store/usePayzoStore';
import { PaymentMethod } from '@/types/payzo';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile, addSavedBiller, removeSavedBiller } = usePayzoStore();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredPayment, setPreferredPayment] = useState<PaymentMethod>(user?.preferredPayment ?? 'upi');
  const [savedNotice, setSavedNotice] = useState(false);

  const [nickname, setNickname] = useState('');
  const [billerOrOperator, setBillerOrOperator] = useState('BESCOM (Bengaluru)');
  const [accountNumber, setAccountNumber] = useState('');

  if (!user) {
    return (
      <Box className="payzo-page-shell">
        <Container maxWidth="sm" sx={{ textAlign: 'center', py: 6 }}>
          <Typography variant="h6" mb={2}>You are signed out</Typography>
          <Button component={RouterLink} to="/login" variant="contained" color="secondary">
            Go to Login
          </Button>
        </Container>
      </Box>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name, email, phone, preferredPayment });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddBiller = () => {
    if (!nickname.trim() || !accountNumber.trim()) return;
    addSavedBiller({
      id: `sb-${Date.now()}`,
      nickname: nickname.trim(),
      category: 'utility',
      billerOrOperator,
      accountNumber: accountNumber.trim(),
    });
    setNickname('');
    setAccountNumber('');
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={3}>
          Payzo Profile &amp; Saved Billers
        </Typography>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={2} alignItems="center" mb={3}>
                <Avatar sx={{ width: 56, height: 56, bgcolor: '#0D6EFD', fontSize: 22 }}>
                  {user.name.charAt(0).toUpperCase()}
                </Avatar>
                <Box>
                  <Typography variant="h6">{user.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    PayzoWallet Balance (Sim): <strong>₹{user.walletBalance}</strong>
                  </Typography>
                </Box>
              </Stack>

              {savedNotice && <Alert severity="success" sx={{ mb: 2 }}>Profile updated locally.</Alert>}

              <Box component="form" onSubmit={handleSave}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
                    <TextField fullWidth label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    <TextField
                      fullWidth
                      select
                      label="Preferred Payment"
                      value={preferredPayment}
                      onChange={(e) => setPreferredPayment(e.target.value as PaymentMethod)}
                    >
                      <MenuItem value="upi">UPI</MenuItem>
                      <MenuItem value="card">Card</MenuItem>
                      <MenuItem value="wallet">PayzoWallet</MenuItem>
                    </TextField>
                  </Stack>
                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Save size={16} />}>
                      Save Changes
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" mb={2}>Saved Billers &amp; Numbers</Typography>
              <Stack spacing={1.25} mb={2.5}>
                {user.savedBillers.map((b) => (
                  <Stack key={b.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 1.5, border: '1px solid #E2E8F0', borderRadius: 2 }}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Receipt size={18} color="#0D6EFD" />
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>{b.nickname}</Typography>
                        <Typography variant="caption" color="text.secondary">{b.billerOrOperator} · {b.accountNumber}</Typography>
                      </Box>
                    </Stack>
                    <IconButton aria-label="Remove biller" onClick={() => removeSavedBiller(b.id)} size="small">
                      <Trash2 size={16} />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>

              <Divider sx={{ mb: 2 }} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField size="small" label="Nickname" placeholder="Home Gas" value={nickname} onChange={(e) => setNickname(e.target.value)} />
                <TextField size="small" label="Biller / Operator" value={billerOrOperator} onChange={(e) => setBillerOrOperator(e.target.value)} />
                <TextField size="small" label="Consumer / Mobile No" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                <Button variant="contained" startIcon={<Plus size={16} />} onClick={handleAddBiller}>
                  Add
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};
