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
  Chip,
  Container,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ChevronDown, Search, Send } from 'lucide-react';
import { getApiErrorMessage } from '@/api/httpClient';
import { PAYZO_FAQS } from '@/constants/categories';
import { useSubmitSupportMutation, useSupportTicketsQuery } from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';

export const SupportPage: React.FC = () => {
  const { user } = useAuthStore();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Recharge');
  const [transactionId, setTransactionId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const ticketsQuery = useSupportTicketsQuery();
  const submitMutation = useSubmitSupportMutation();

  const filteredFaqs = PAYZO_FAQS.filter(
    (f) =>
      f.question.toLowerCase().includes(search.toLowerCase()) ||
      f.answer.toLowerCase().includes(search.toLowerCase()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedMsg(null);
    if (!subject.trim() || !description.trim()) return;
    try {
      const res = await submitMutation.mutateAsync({
        category,
        transactionId: transactionId.trim() || undefined,
        subject: subject.trim(),
        description: description.trim(),
      });
      setSubmittedMsg(`Ticket #${res.ticket.ticketId} created: ${res.message}`);
      setSubject('');
      setDescription('');
      setTransactionId('');
    } catch {
      // handled via submitMutation.error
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
              <Typography variant="h6" fontWeight={800} mb={2}>
                Frequently Asked Questions
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="Search help..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <Box sx={{ mr: 1, display: 'flex' }}>
                      <Search size={16} />
                    </Box>
                  ),
                }}
                sx={{ mb: 2 }}
              />
              {filteredFaqs.map((faq) => (
                <Accordion key={faq.id} disableGutters elevation={0} sx={{ border: '1px solid #E2E8F0', mb: 1, borderRadius: 2 }}>
                  <AccordionSummary expandIcon={<ChevronDown size={18} />}>
                    <Typography variant="subtitle2" fontWeight={700}>
                      {faq.question}
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography variant="body2" color="text.secondary">
                      {faq.answer}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={800} mb={2}>
                Submit a Support Ticket
              </Typography>
              {submittedMsg && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  {submittedMsg}
                </Alert>
              )}
              {submitMutation.isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {getApiErrorMessage(submitMutation.error)}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField select fullWidth label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
                      <MenuItem value="Recharge">Recharge</MenuItem>
                      <MenuItem value="Bills">Utility Bills</MenuItem>
                      <MenuItem value="Payments">Razorpay / Wallet</MenuItem>
                      <MenuItem value="Disputes">Disputes</MenuItem>
                      <MenuItem value="Account">Account</MenuItem>
                    </TextField>
                    <TextField fullWidth label="Order ID (Optional)" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
                  </Stack>
                  <TextField fullWidth label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
                  <TextField fullWidth multiline rows={3} label="Description" value={description} onChange={(e) => setDescription(e.target.value)} required />
                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Send size={16} />} disabled={submitMutation.isPending}>
                      {submitMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>

          {user && ticketsQuery.data?.length ? (
            <Card>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" fontWeight={800} mb={2}>
                  Your Support Tickets
                </Typography>
                <Stack spacing={1.25}>
                  {ticketsQuery.data.map((t) => (
                    <Stack
                      key={t.ticketId}
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ p: 1.5, border: '1px solid #E2E8F0', borderRadius: 2 }}
                    >
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>
                          #{t.ticketId} · {t.subject}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {t.category} · {new Date(t.createdAt).toLocaleString()}
                        </Typography>
                      </Box>
                      <Chip size="small" label={t.status.toUpperCase()} color={t.status === 'resolved' ? 'success' : 'warning'} />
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
