import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  AddPhotoAlternate as PhotoIcon,
  ArrowBack as BackIcon,
  CheckCircle as ResolveIcon,
  Close as CloseIcon,
  Send as SendIcon,
} from '@mui/icons-material';
import type { RiderSupportTicket } from '@ornate/types';
import api from '../api/client';
import { useDeliveryAuthStore } from '../store/auth.store';
import { SUPPORT_CATEGORY_LABELS, SUPPORT_STATUS_CONFIG } from './SupportPage';

export default function SupportTicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const partnerId = useDeliveryAuthStore((s) => s.partner?.partnerId || s.partner?.id || null);

  const [replyText, setReplyText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data: ticket, isLoading, isError } = useQuery<RiderSupportTicket>({
    queryKey: ['delivery-support-ticket', partnerId, id],
    queryFn: async () => {
      const resp = await api.get(`/delivery/support/${id}`);
      queryClient.invalidateQueries({ queryKey: ['delivery-support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-support-summary'] });
      return resp.data.data;
    },
    enabled: Boolean(id),
    refetchInterval: 20_000,
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      if (replyText.trim()) formData.append('message', replyText.trim());
      files.slice(0, 3).forEach((f) => formData.append('attachments', f));
      const resp = await api.post(`/delivery/support/${id}/messages`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return resp.data.data as RiderSupportTicket;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['delivery-support-ticket', id], updated);
      queryClient.invalidateQueries({ queryKey: ['delivery-support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-support-summary'] });
      setReplyText('');
      setFiles([]);
      setReplyError(null);
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } } };
      setReplyError(axiosErr.response?.data?.error?.message || 'Could not send message.');
    },
  });

  const closeMutation = useMutation({
    mutationFn: async () => {
      const resp = await api.patch(`/delivery/support/${id}/close`);
      return resp.data.data as RiderSupportTicket;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['delivery-support-ticket', id], updated);
      queryClient.invalidateQueries({ queryKey: ['delivery-support-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['delivery-support-summary'] });
    },
  });

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    setReplyError(null);
    if (!replyText.trim() && files.length === 0) {
      setReplyError('Enter a reply or attach a photo.');
      return;
    }
    replyMutation.mutate();
  };

  if (isLoading) {
    return (
      <Box sx={{ py: 10, textAlign: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isError || !ticket) {
    return (
      <Box>
        <Button startIcon={<BackIcon />} onClick={() => navigate('/support')} sx={{ mb: 2 }}>
          Back to Support
        </Button>
        <Alert severity="error">Support query could not be loaded.</Alert>
      </Box>
    );
  }

  const statusCfg = SUPPORT_STATUS_CONFIG[ticket.status] || SUPPORT_STATUS_CONFIG.open;

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.25 }}>
        <Button size="small" startIcon={<BackIcon />} onClick={() => navigate('/support')} sx={{ fontWeight: 700, px: 0.5, color: '#475569' }}>
          All Queries
        </Button>
        {ticket.status !== 'closed' && (
          <Button
            size="small"
            variant="outlined"
            color="success"
            disabled={closeMutation.isPending}
            startIcon={<ResolveIcon />}
            onClick={() => closeMutation.mutate()}
          >
            {closeMutation.isPending ? 'Closing...' : 'Mark Issue Closed'}
          </Button>
        )}
      </Stack>

      <Paper elevation={0} sx={{ p: 1.75, border: '1px solid #E2E8F0', borderRadius: 2.5, mb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mb: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A' }}>
            {ticket.ticketNumber}
          </Typography>
          <Chip size="small" label={statusCfg.label} color={statusCfg.color} sx={{ fontWeight: 800 }} />
          <Chip
            size="small"
            variant="outlined"
            label={SUPPORT_CATEGORY_LABELS[ticket.category]}
            sx={{ fontWeight: 600 }}
          />
          {ticket.relatedOrderNumber && (
            <Chip size="small" color="primary" variant="outlined" label={ticket.relatedOrderNumber} />
          )}
        </Stack>

        <Typography variant="h6" sx={{ fontWeight: 800, mb: 0.5 }}>
          {ticket.subject}
        </Typography>

        {ticket.requestedFieldChange?.fieldGroup && (
          <Box sx={{ mt: 1, p: 1.25, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
            <Typography variant="caption" sx={{ fontWeight: 700, color: '#334155', display: 'block' }}>
              Requested Field Change: {ticket.requestedFieldChange.fieldGroup}
            </Typography>
            {ticket.requestedFieldChange.requestedValue && (
              <Typography variant="caption" color="text.secondary">
                New value: {ticket.requestedFieldChange.requestedValue}
              </Typography>
            )}
          </Box>
        )}
      </Paper>

      {ticket.status === 'resolved' && (
        <Alert
          severity="success"
          sx={{ mb: 2, borderRadius: 2.5 }}
          action={
            <Button
              size="small"
              color="inherit"
              sx={{ fontWeight: 700 }}
              onClick={() => closeMutation.mutate()}
              disabled={closeMutation.isPending}
            >
              Confirm Close
            </Button>
          }
        >
          <strong>Resolved:</strong> {ticket.resolutionNote || 'Support marked this query resolved.'} Send a reply below if you still need help.
        </Alert>
      )}

      {ticket.status === 'closed' && (
        <Alert severity="info" sx={{ mb: 2, borderRadius: 2.5 }}>
          This query is closed. If anything else comes up, raise a new support query.
        </Alert>
      )}

      {/* Conversation Thread */}
      <Paper elevation={0} sx={{ p: 2, border: '1px solid #E2E8F0', borderRadius: 3, mb: 2 }}>
        <Stack spacing={1.5}>
          {ticket.messages.map((msg, index) => {
            if (msg.senderRole === 'system') {
              return (
                <Divider key={msg.id || index}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    {msg.message}
                  </Typography>
                </Divider>
              );
            }
            const isRider = msg.senderRole === 'rider';
            return (
              <Box
                key={msg.id || index}
                sx={{
                  alignSelf: isRider ? 'flex-end' : 'flex-start',
                  maxWidth: { xs: '90%', sm: '78%' },
                  bgcolor: isRider ? '#FFF7ED' : '#EFF6FF',
                  border: `1px solid ${isRider ? '#FED7AA' : '#BFDBFE'}`,
                  borderRadius: 2.5,
                  p: 1.5,
                }}
              >
                <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="center" sx={{ mb: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: isRider ? '#C2410C' : '#1D4ED8' }}>
                    {isRider ? 'You' : `${msg.senderName} (Support)`}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                    {new Date(msg.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: '#0F172A' }}>
                  {msg.message}
                </Typography>

                {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
                    {msg.attachments.map((att, aIdx) => (
                      <Box
                        key={`${att.url}-${aIdx}`}
                        component="img"
                        src={att.url}
                        alt={att.name || 'Attachment'}
                        onClick={() => setPreviewUrl(att.url)}
                        sx={{
                          width: 72,
                          height: 72,
                          objectFit: 'cover',
                          borderRadius: 1.5,
                          border: '1px solid #CBD5E1',
                          cursor: 'pointer',
                        }}
                      />
                    ))}
                  </Stack>
                )}
              </Box>
            );
          })}
        </Stack>
      </Paper>

      {/* Reply Composer */}
      {ticket.status !== 'closed' && (
        <Paper
          component="form"
          onSubmit={handleSendReply}
          elevation={0}
          sx={{ p: 2, border: '1px solid #E2E8F0', borderRadius: 3 }}
        >
          {replyError && (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {replyError}
            </Alert>
          )}
          <TextField
            fullWidth
            multiline
            minRows={2}
            placeholder={
              ticket.status === 'resolved'
                ? 'Reply to reopen this query...'
                : 'Write a follow-up message to Support...'
            }
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            sx={{ mb: 1.5 }}
          />
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Button
              component="label"
              size="small"
              variant="outlined"
              startIcon={<PhotoIcon />}
              disabled={files.length >= 3}
            >
              Attach ({files.length}/3)
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  if (!e.target.files) return;
                  const picked = Array.from(e.target.files).filter((f) => f.type.startsWith('image/'));
                  setFiles((prev) => [...prev, ...picked].slice(0, 3));
                }}
              />
            </Button>

            <Button
              type="submit"
              variant="contained"
              disabled={replyMutation.isPending}
              endIcon={replyMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <SendIcon />}
              sx={{ fontWeight: 800 }}
            >
              {replyMutation.isPending ? 'Sending...' : 'Send Reply'}
            </Button>
          </Stack>

          {files.length > 0 && (
            <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 1 }}>
              {files.map((f, idx) => (
                <Chip
                  key={`${f.name}-${idx}`}
                  size="small"
                  label={f.name}
                  onDelete={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                />
              ))}
            </Stack>
          )}
        </Paper>
      )}

      {/* Fullscreen Image Lightbox */}
      <Dialog open={Boolean(previewUrl)} onClose={() => setPreviewUrl(null)} maxWidth="md" fullWidth>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 1 }}>
          <IconButton onClick={() => setPreviewUrl(null)}>
            <CloseIcon />
          </IconButton>
        </Box>
        <DialogContent sx={{ pt: 0, textAlign: 'center' }}>
          {previewUrl && (
            <Box
              component="img"
              src={previewUrl}
              alt="Support attachment"
              sx={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 2 }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
