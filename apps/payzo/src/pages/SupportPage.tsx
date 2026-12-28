import React, { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
import { ChevronDown, Search, Send } from 'lucide-react';
import { PAYZO_FAQS } from '@/data/mockData';
import { payzoService } from '@/services/payzoService';

export const SupportPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Recharge');
  const [transactionId, setTransactionId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [ticket, setTicket] = useState<{ ticketId: string; message: string } | null>(null);

  const filtered = PAYZO_FAQS.filter(
    (f) =>
      f.question.toLowerCase().includes(search.toLowerCase()) ||
      f.answer.toLowerCase().includes(search.toLowerCase()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    setLoading(true);
    try {
      const res = await payzoService.submitSupport({ category, transactionId, subject, description });
      setTicket(res);
      setSubject('');
      setDescription('');
      setTransactionId('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Typography variant="h4" fontWeight={800} mb={3}>
          Payzo Support
        </Typography>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" mb={2}>Frequently Asked Questions</Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Search help..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                InputProps={{ startAdornment: <Box sx={{ mr: 1, display: 'flex' }}><Search size={16} /></Box> }}
                sx={{ mb: 2 }}
              />
              {filtered.map((faq) => (
                <Accordion key={faq.id} disableGutters elevation={0} sx={{ border: '1px solid #E2E8F0', mb: 1, borderRadius: 2 }}>
                  <AccordionSummary expandIcon={<ChevronDown size={18} />}>
                    <Typography variant="subtitle2" fontWeight={700}>{faq.question}</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography variant="body2" color="text.secondary">{faq.answer}</Typography>
                  </AccordionDetails>
                </Accordion>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" mb={2}>Submit a Support Ticket (Simulated)</Typography>
              {ticket && <Alert severity="success" sx={{ mb: 2 }}>Ticket <strong>{ticket.ticketId}</strong>: {ticket.message}</Alert>}
              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField select fullWidth label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
                      <MenuItem value="Recharge">Recharge</MenuItem>
                      <MenuItem value="Bills">Utility Bills</MenuItem>
                      <MenuItem value="Offers">Cashback / Promo</MenuItem>
                      <MenuItem value="Account">Account</MenuItem>
                    </TextField>
                    <TextField fullWidth label="Transaction ID (Optional)" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
                  </Stack>
                  <TextField fullWidth label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
                  <TextField fullWidth multiline rows={3} label="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Send size={16} />} disabled={loading}>
                      {loading ? 'Submitting...' : 'Submit Ticket'}
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};
