import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Mail, MapPin, Phone, Send } from 'lucide-react';
import { ContactResponse, submitContactInquiry } from '@/services/contactService';

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ContactResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError('Please fill in your name, email, and message.');
      return;
    }

    setLoading(true);
    try {
      const res = await submitContactInquiry({ name, email, phone, message });
      setResult(res);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="odo-page-shell">
      <Container maxWidth="lg">
        <Typography variant="h3" fontWeight={800} mb={1}>
          Contact <span className="odo-lime-highlight">ODOO TAXI</span>
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={4}>
          Have questions about corporate rides, partnerships, or this demo? Send us a message.
        </Typography>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1.4fr' },
            gap: 3,
          }}
        >
          <Card sx={{ bgcolor: '#0B0D0E', color: '#FFFFFF' }}>
            <CardContent sx={{ p: 3.5 }}>
              <Typography variant="h6" mb={2.5}>
                Get in Touch
              </Typography>
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <MapPin size={20} color="#FF8509" />
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Headquarters (Demo)
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#9CA3AF' }}>
                      100 Feet Road, Indiranagar, Bengaluru 560038
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Mail size={20} color="#FF8509" />
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      Email
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#9CA3AF' }}>
                      support@odootaxi.demo
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Phone size={20} color="#FF8509" />
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      24/7 Demo Helpline
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#9CA3AF' }}>
                      +91 80 0000 5180
                    </Typography>
                  </Box>
                </Stack>
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3.5 }}>
              <Typography variant="h6" mb={2}>
                Send a Message
              </Typography>

              {result && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  Inquiry <strong>{result.inquiryId}</strong> logged: {result.confirmation}
                </Alert>
              )}
              {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {error}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      fullWidth
                      label="Your Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                    <TextField
                      fullWidth
                      label="Email Address"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </Stack>
                  <TextField
                    fullWidth
                    label="Phone Number (Optional)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <TextField
                    fullWidth
                    multiline
                    rows={4}
                    label="Message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                  />
                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      color="secondary"
                      startIcon={<Send size={16} />}
                      disabled={loading}
                    >
                      {loading ? 'Sending...' : 'Send Message'}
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
