import React, { useEffect, useRef, useState } from 'react';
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
  Send as SendIcon,
  VerifiedUser as OtpIcon,
} from '@mui/icons-material';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import { api, getApiErrorMessage } from '@/services/api';
import { firebaseAuth, isFirebaseConfigured } from '@/lib/firebase';
import type { PartnerGeoPoint } from '@/store/useAuthStore';

interface OtpPodDialogProps {
  open: boolean;
  mode: 'pickup' | 'delivery';
  assignmentId: string;
  orderNumber: string;
  contactName?: string;
  receiverPhone?: string;
  coords?: PartnerGeoPoint | null;
  onClose: () => void;
  onSuccess: () => void;
}

function formatReceiverE164(phone?: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length > 10 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 10) return `+${digits}`;
  return null;
}

export const OtpPodDialog: React.FC<OtpPodDialogProps> = ({
  open,
  mode,
  assignmentId,
  orderNumber,
  contactName,
  receiverPhone,
  coords,
  onClose,
  onSuccess,
}) => {
  const isDelivery = mode === 'delivery';
  const otpLength = isDelivery ? 6 : 4;

  const [otp, setOtp] = useState('');
  const [recipientName, setRecipientName] = useState(contactName || '');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingSms, setSendingSms] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [smsNotice, setSmsNotice] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [otpFocused, setOtpFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (open) {
      setOtp('');
      setError(null);
      setSmsNotice(null);
      setConfirmationResult(null);
      setCooldown(0);
      setRecipientName(contactName || '');
      setNotes('');
      setPhotoUrl(undefined);
    }
  }, [open, contactName, assignmentId, mode]);

  useEffect(() => {
    if (!open && recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaVerifierRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleSendFirebaseReceiverOtp = async () => {
    if (sendingSms || cooldown > 0) return;
    if (!isFirebaseConfigured || !firebaseAuth) {
      setError('Firebase is not configured. Check VITE_FIREBASE_* environment variables.');
      return;
    }
    const e164Phone = formatReceiverE164(receiverPhone);
    if (!e164Phone) {
      setError('Receiver phone number is invalid or not unlocked yet.');
      return;
    }

    setSendingSms(true);
    setError(null);
    setSmsNotice(null);
    try {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
      if (!recaptchaContainerRef.current) {
        throw new Error('Firebase reCAPTCHA container not ready.');
      }
      const verifier = new RecaptchaVerifier(firebaseAuth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const result = await signInWithPhoneNumber(firebaseAuth, e164Phone, verifier);
      setConfirmationResult(result);
      setOtp('');
      setCooldown(30);
      setSmsNotice(`6-digit Firebase SMS OTP sent to receiver (${e164Phone}). Ask the receiver for the SMS code.`);
      window.setTimeout(() => otpInputRef.current?.focus(), 100);
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || '';
      if (code === 'auth/unauthorized-domain') {
        setError(
          'Domain not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
        );
      } else if (code === 'auth/too-many-requests') {
        setError('Too many SMS OTP attempts for this phone number. Wait a minute and try again.');
      } else {
        setError(fbErr?.message || 'Failed to send Firebase SMS OTP to receiver.');
      }
    } finally {
      setSendingSms(false);
    }
  };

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
    if (cleanOtp.length !== otpLength) {
      setError(
        isDelivery
          ? 'Enter the 6-digit Firebase SMS OTP received by the receiver.'
          : 'Enter the 4-digit Pickup PIN shown on the customer’s screen.',
      );
      return;
    }

    setSubmitting(true);
    try {
      let firebaseIdToken: string | undefined;
      if (isDelivery) {
        if (!confirmationResult) {
          setError('Tap "Send SMS OTP" first to dispatch the Firebase SMS code to the receiver.');
          setSubmitting(false);
          return;
        }
        try {
          const cred = await confirmationResult.confirm(cleanOtp);
          firebaseIdToken = await cred.user.getIdToken();
          await firebaseAuth?.signOut().catch(() => undefined);
        } catch (fbErr: unknown) {
          const errObj = fbErr as { code?: string; message?: string };
          setError(
            errObj?.code === 'auth/invalid-verification-code'
              ? 'Incorrect 6-digit Firebase SMS OTP. Ask the receiver to verify the SMS.'
              : errObj?.message || 'Firebase OTP verification failed.',
          );
          setSubmitting(false);
          return;
        }
      }

      await api.patch(`/carrier/partner/assignments/${assignmentId}/status`, {
        status: isDelivery ? 'delivered' : 'picked_up',
        ...(isDelivery ? { firebaseIdToken } : { pickupOtp: cleanOtp }),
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
          <OtpIcon sx={{ color: isDelivery ? '#059669' : '#DC2626' }} />
          <Box>
            <Typography fontWeight={800} fontSize="1rem">
              {isDelivery ? 'Verify Receiver Drop SMS OTP' : 'Verify Pickup Handover PIN'}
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
            {smsNotice && <Alert severity="success">{smsNotice}</Alert>}

            <Paper
              elevation={0}
              sx={{
                p: 1.75,
                borderRadius: 2.5,
                bgcolor: '#F8FAFC',
                border: '1px solid #E2E8F0',
              }}
            >
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={1}
                sx={{ mb: 1.25 }}
              >
                <Typography variant="caption" fontWeight={800} color="text.secondary">
                  {isDelivery
                    ? `RECEIVER FIREBASE SMS (${formatReceiverE164(receiverPhone) || 'MOBILE'})`
                    : 'ASK CUSTOMER FOR 4-DIGIT PICKUP PIN'}
                </Typography>
                {isDelivery && (
                  <Button
                    type="button"
                    size="small"
                    variant={confirmationResult ? 'outlined' : 'contained'}
                    color="success"
                    disabled={sendingSms || cooldown > 0 || submitting}
                    onClick={() => void handleSendFirebaseReceiverOtp()}
                    startIcon={
                      sendingSms ? <CircularProgress size={12} color="inherit" /> : <SendIcon sx={{ fontSize: '14px !important' }} />
                    }
                    sx={{ minHeight: 28, px: 1.2, fontSize: '0.72rem', fontWeight: 800, whiteSpace: 'nowrap' }}
                  >
                    {sendingSms
                      ? 'Sending...'
                      : cooldown > 0
                        ? `Resend ${cooldown}s`
                        : confirmationResult
                          ? 'Resend SMS'
                          : 'Send SMS OTP'}
                  </Button>
                )}
              </Stack>

              <div ref={recaptchaContainerRef} />

              <Box
                onClick={() => otpInputRef.current?.focus()}
                sx={{
                  position: 'relative',
                  display: 'grid',
                  gridTemplateColumns: `repeat(${otpLength}, minmax(0, 1fr))`,
                  gap: isDelivery ? 0.75 : 1.15,
                  maxWidth: isDelivery ? 320 : 240,
                  mx: 'auto',
                  cursor: 'text',
                }}
              >
                <input
                  ref={otpInputRef}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={otpLength}
                  value={otp}
                  onFocus={() => setOtpFocused(true)}
                  onBlur={() => setOtpFocused(false)}
                  onChange={(e) => {
                    setError(null);
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, otpLength));
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    zIndex: 2,
                    cursor: 'text',
                  }}
                />
                {Array.from({ length: otpLength }).map((_, slotIdx) => {
                  const digit = otp[slotIdx] || '';
                  const isCur =
                    otpFocused && (otp.length === slotIdx || (otp.length === otpLength && slotIdx === otpLength - 1));
                  const complete = otp.length === otpLength;
                  return (
                    <Box
                      key={slotIdx}
                      className="tnum"
                      sx={{
                        height: isDelivery ? 46 : 52,
                        borderRadius: 2,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: isDelivery ? '1.2rem' : '1.45rem',
                        fontWeight: 900,
                        color: digit ? '#0F172A' : '#CBD5E1',
                        bgcolor: isCur ? (isDelivery ? '#ECFDF5' : '#FEF2F2') : '#FFFFFF',
                        border: isCur
                          ? `2px solid ${isDelivery ? '#059669' : '#DC2626'}`
                          : complete
                            ? '1.5px solid #059669'
                            : digit
                              ? '1.5px solid #0F172A'
                              : '1.5px solid #CBD5E1',
                      }}
                    >
                      {digit || (isCur ? '' : '•')}
                    </Box>
                  );
                })}
              </Box>
            </Paper>

            {isDelivery && (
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
            color={isDelivery ? 'success' : 'secondary'}
            disabled={submitting || otp.length !== otpLength}
          >
            {submitting
              ? 'Verifying...'
              : isDelivery
                ? 'Verify SMS & Complete Trip'
                : 'Verify & Unlock Drop'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
