import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  CameraAlt as CameraIcon,
  CheckCircle as DoneIcon,
  VerifiedUser as OtpIcon,
} from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import type { PartnerGeoPoint } from '@/store/useAuthStore';

interface OtpPodDialogProps {
  open: boolean;
  mode: 'pickup' | 'delivery';
  assignmentId: string;
  orderNumber: string;
  contactName?: string;
  coords?: PartnerGeoPoint | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const OtpPodDialog: React.FC<OtpPodDialogProps> = ({
  open,
  mode,
  assignmentId,
  orderNumber,
  contactName,
  coords,
  onClose,
  onSuccess,
}) => {
  const [otp, setOtp] = useState('');
  const [recipientName, setRecipientName] = useState(contactName || '');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOtp('');
      setError(null);
      setRecipientName(contactName || '');
      setNotes('');
      setPhotoUrl(undefined);
    }
  }, [open, contactName, assignmentId, mode]);

  const handlePhotoUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const resp = await api.post('/delivery/upload-pod', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (resp.data?.data?.url) setPhotoUrl(resp.data.data.url);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') setPhotoUrl(reader.result);
      };
      reader.readAsDataURL(file);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 4) {
      setError(
        mode === 'pickup'
          ? 'Enter the 4-digit Pickup OTP shown by the sender.'
          : 'Enter the 4-digit Delivery OTP shown on the customer’s VayGo tracking screen.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await api.patch(`/carrier/partner/assignments/${assignmentId}/status`, {
        status: mode === 'pickup' ? 'picked_up' : 'delivered',
        ...(mode === 'pickup' ? { pickupOtp: cleanOtp } : { deliveryOtp: cleanOtp }),
        ...(photoUrl ? { photoUrl } : {}),
        ...(recipientName.trim() ? { recipientName: recipientName.trim() } : {}),
        ...(notes.trim() ? { note: notes.trim() } : {}),
        lat: coords?.lat,
        lng: coords?.lng,
      });
      onSuccess();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <OtpIcon sx={{ color: '#DC2626' }} />
          <Box>
            <Typography fontWeight={800} fontSize="1rem">
              {mode === 'pickup' ? 'Verify Pickup Handover' : 'Complete Delivery (POD)'}
            </Typography>
            <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={700}>
              #{orderNumber}
            </Typography>
          </Box>
        </Stack>
      </DialogTitle>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent dividers>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}

            <Paper
              elevation={0}
              sx={{
                p: 2,
                borderRadius: 2.5,
                bgcolor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                textAlign: 'center',
              }}
            >
              <Typography variant="caption" fontWeight={800} color="text.secondary" display="block" sx={{ mb: 1 }}>
                {mode === 'pickup'
                  ? 'ASK CUSTOMER FOR 4-DIGIT PICKUP PIN'
                  : 'ASK RECEIVER FOR 4-DIGIT DROP PIN (SENT BY SMS)'}
              </Typography>
              <TextField
                autoFocus
                fullWidth
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="• • • •"
                inputProps={{
                  inputMode: 'numeric',
                  maxLength: 4,
                  style: {
                    textAlign: 'center',
                    fontSize: '1.65rem',
                    fontWeight: 900,
                    letterSpacing: '0.45em',
                  },
                }}
              />
            </Paper>

            {mode === 'delivery' && (
              <>
                <TextField
                  fullWidth
                  label="Received By Name"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                />
                <Box
                  component="label"
                  sx={{
                    p: 1.5,
                    borderRadius: 2.5,
                    border: `1.5px ${photoUrl ? 'solid #10B981' : 'dashed #CBD5E1'}`,
                    bgcolor: photoUrl ? '#ECFDF5' : '#F8FAFC',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    cursor: uploading ? 'wait' : 'pointer',
                  }}
                >
                  {uploading ? (
                    <CircularProgress size={18} color="secondary" />
                  ) : photoUrl ? (
                    <DoneIcon sx={{ color: '#059669' }} />
                  ) : (
                    <CameraIcon sx={{ color: '#64748B' }} />
                  )}
                  <Typography variant="body2" fontWeight={700} color={photoUrl ? '#047857' : 'text.primary'}>
                    {photoUrl ? 'Delivery Photo Attached ✓' : 'Attach Proof Photo (Optional)'}
                  </Typography>
                  <input
                    hidden
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                  />
                </Box>
                <TextField
                  fullWidth
                  multiline
                  rows={2}
                  label="Handover Notes (Optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={onClose} disabled={submitting} color="inherit">
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            color={mode === 'pickup' ? 'secondary' : 'success'}
            disabled={submitting || otp.length !== 4}
          >
            {submitting
              ? 'Verifying...'
              : mode === 'pickup'
                ? 'Verify & Unlock Drop'
                : 'Verify & Complete Trip'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
