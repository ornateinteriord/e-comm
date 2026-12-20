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
import { VAYGO_FAQS } from '@/data/support';
import { vaygoSupportService } from '@/services/supportService';
import { SupportTicketResponse } from '@/types/support';

export const SupportPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Shipments');
  const [orderId, setOrderId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<SupportTicketResponse | null>(null);

  const filteredFaqs = VAYGO_FAQS.filter(
    (f) =>
      f.question.toLowerCase().includes(search.toLowerCase()) ||
      f.answer.toLowerCase().includes(search.toLowerCase()) ||
      f.category.toLowerCase().includes(search.toLowerCase()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await vaygoSupportService.submitTicket({
        category,
        orderId: orderId.trim() || undefined,
        subject,
        description,
      });
      setTicket(res.data);
      setSubject('');
      setDescription('');
      setOrderId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="md">
        <Typography variant="h4" fontWeight={800} mb={1}>
          Vaygo-carrier Support
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Search FAQs or submit a simulated support ticket.
        </Typography>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" mb={2}>Frequently Asked Questions</Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Search help topics..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <Box sx={{ mr: 1, display: 'flex', color: '#6B7280' }}>
                      <Search size={16} />
                    </Box>
                  ),
                }}
                sx={{ mb: 2 }}
              />
              {filteredFaqs.map((faq) => (
                <Accordion key={faq.id} disableGutters elevation={0} sx={{ border: '1px solid #E5E7EB', mb: 1, borderRadius: 2 }}>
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
              {ticket && <Alert severity="success" sx={{ mb: 2 }}>Ticket <strong>{ticket.ticketId}</strong> created: {ticket.message}</Alert>}
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField select fullWidth label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
                      <MenuItem value="Shipments">Shipments</MenuItem>
                      <MenuItem value="Payments">Payments</MenuItem>
                      <MenuItem value="Packers">Packers &amp; Movers</MenuItem>
                      <MenuItem value="Partner">Partner / Driver</MenuItem>
                    </TextField>
                    <TextField fullWidth label="Shipment ID (Optional)" placeholder="e.g. VGO-88241" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
                  </Stack>
                  <TextField fullWidth label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
                  <TextField fullWidth multiline rows={3} label="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Send size={16} />} disabled={submitting}>
                      {submitting ? 'Submitting...' : 'Submit Ticket'}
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
