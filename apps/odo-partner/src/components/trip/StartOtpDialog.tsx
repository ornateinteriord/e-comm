import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { VerifiedUser as OtpIcon } from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import type { PartnerGeoPoint } from '@/store/useAuthStore';

interface StartOtpDialogProps {
  open: boolean;
  rideId: string;
  rideCode: string;
  passengerName?: string;
  coords?: PartnerGeoPoint | null;
  onClose: () => void;
  onStarted: () => void;
}

export const StartOtpDialog: React.FC<StartOtpDialogProps> = ({
  open,
  rideId,
  rideCode,
  passengerName,
  coords,
  onClose,
  onStarted,
}) => {
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOtp('');
      setError(null);
    }
  }, [open, rideId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 4) {
      setError('Enter the 4-digit Start-Ride OTP shown by the passenger.');
      return;
    }
    setSubmitting(true);
    try {
      await api.patch(`/taxi/partner/rides/${rideId}/status`, {
        status: 'in_progress',
        startOtp: cleanOtp,
        lat: coords?.lat,
        lng: coords?.lng,
      });
      onStarted();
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
          <OtpIcon sx={{ color: '#FF8509' }} />
          <Box>
            <Typography fontWeight={800} fontSize="1rem">Start Passenger Ride</Typography>
            <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={700}>
              #{rideCode} {passengerName ? `· ${passengerName}` : ''}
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
                bgcolor: '#FFF7ED',
                border: '1px solid #FED7AA',
                textAlign: 'center',
              }}
            >
              <Typography variant="caption" fontWeight={800} color="#9A3412" display="block" sx={{ mb: 1 }}>
                ASK PASSENGER FOR 4-DIGIT START OTP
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
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={onClose} disabled={submitting} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="secondary" disabled={submitting || otp.length !== 4}>
            {submitting ? 'Verifying...' : 'Confirm PIN & Start Ride'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
