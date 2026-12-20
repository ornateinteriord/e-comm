import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Building2, Send, ShieldCheck, Truck } from 'lucide-react';
import { CITIES } from '@/data/locations';
import { vaygoSupportService } from '@/services/supportService';
import { EnterpriseLeadResponse } from '@/types/support';

export const EnterprisePage: React.FC = () => {
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [monthlyVolume, setMonthlyVolume] = useState('50-200 trips/mo');
  const [city, setCity] = useState(CITIES[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnterpriseLeadResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!companyName.trim() || !contactPerson.trim() || !email.trim() || !phone.trim()) {
      setError('All business contact fields are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await vaygoSupportService.submitEnterpriseLead({
        companyName,
        contactPerson,
        email,
        phone,
        monthlyVolume,
        city,
      });
      setResult(res.data);
      setCompanyName('');
      setContactPerson('');
      setEmail('');
      setPhone('');
    } catch {
      setError('Unable to submit callback request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="lg">
        <Typography variant="h3" fontWeight={800} mb={1}>
          Vaygo-carrier <span className="vaygo-red-highlight">Enterprise</span>
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={4}>
          Dedicated fleet contracts and multi-hub fulfillment for E-Shopy sellers, distributors, and D2C brands.
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' }, gap: 3 }}>
          <Stack spacing={2}>
            {[
              { icon: <Truck size={20} />, title: 'Dedicated Fleet Access', body: 'Priority Tata Ace, 8ft Pickup, and 14ft/17ft Container trucks for scheduled dispatch.' },
              { icon: <Building2 size={20} />, title: 'E-Shopy Seller Integration', body: 'Warehouse-to-hub replenishment and multi-drop retail routing.' },
              { icon: <ShieldCheck size={20} />, title: 'Consolidated Billing (Demo)', body: 'Centralized monthly GST invoicing simulation and shipment audit logs.' },
            ].map((item) => (
              <Card key={item.title}>
                <CardContent sx={{ p: 2.5 }}>
                  <Box sx={{ color: '#DC2626', mb: 1 }}>{item.icon}</Box>
                  <Typography variant="subtitle1" fontWeight={700}>{item.title}</Typography>
                  <Typography variant="body2" color="text.secondary">{item.body}</Typography>
                </CardContent>
              </Card>
            ))}
          </Stack>

          <Card>
            <CardContent sx={{ p: 3.5 }}>
              <Typography variant="h6" mb={2}>
                Request B2B Callback (Simulated)
              </Typography>

              {result && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  Lead <strong>{result.leadId}</strong> logged: {result.message}
                </Alert>
              )}
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <TextField fullWidth label="Company / Seller Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                  <TextField fullWidth label="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} required />
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Work Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    <TextField fullWidth label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField select fullWidth label="Primary City" value={city} onChange={(e) => setCity(e.target.value)}>
                      {CITIES.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </TextField>
                    <TextField select fullWidth label="Monthly Volume" value={monthlyVolume} onChange={(e) => setMonthlyVolume(e.target.value)}>
                      {['10-50 trips/mo', '50-200 trips/mo', '200-1000 trips/mo', '1000+ trips/mo'].map((v) => (
                        <MenuItem key={v} value={v}>{v}</MenuItem>
                      ))}
                    </TextField>
                  </Stack>
                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Send size={16} />} disabled={loading}>
                      {loading ? 'Submitting...' : 'Request Demo Callback'}
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>
        </Box>
      </Container>
    </Box>
  );
};
