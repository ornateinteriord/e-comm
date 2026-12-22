import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Radio,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { WarningAmberRounded as WarningIcon } from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import type { PartnerGeoPoint } from '@/store/useAuthStore';

const REASONS = [
  'Sender or receiver unavailable / unreachable',
  'Incorrect address or unreachable cargo zone',
  'Load does not match booked vehicle / oversize',
  'Customer refused handover',
  'Vehicle breakdown / emergency',
  'Other',
];

interface IssueReportDialogProps {
  open: boolean;
  assignmentId: string;
  coords?: PartnerGeoPoint | null;
  onClose: () => void;
  onReported: () => void;
}

export const IssueReportDialog: React.FC<IssueReportDialogProps> = ({
  open,
  assignmentId,
  coords,
  onClose,
  onReported,
}) => {
  const [selected, setSelected] = useState(REASONS[0]);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const reason = selected === 'Other' ? custom.trim() : selected;
    if (!reason) {
      setError('Please describe the issue.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/carrier/partner/assignments/${assignmentId}/status`, {
        status: 'failed',
        reason,
        note: reason,
        lat: coords?.lat,
        lng: coords?.lng,
      });
      onReported();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: '#FEF2F2', color: '#DC2626', display: 'grid', placeItems: 'center' }}>
          <WarningIcon fontSize="small" />
        </Box>
        Report Trip Issue
      </DialogTitle>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent dividers>
          <Stack spacing={1}>
            {error && <Alert severity="error">{error}</Alert>}
            {REASONS.map((r) => {
              const active = selected === r;
              return (
                <Box
                  key={r}
                  onClick={() => setSelected(r)}
                  sx={{
                    px: 1.25,
                    py: 0.75,
                    borderRadius: 2,
                    border: `1px solid ${active ? '#DC2626' : '#E2E8F0'}`,
                    bgcolor: active ? '#FEF2F2' : '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    cursor: 'pointer',
                  }}
                >
                  <Radio checked={active} size="small" color="secondary" sx={{ p: 0.25 }} />
                  <Typography variant="body2" fontWeight={active ? 700 : 500} fontSize="0.83rem">
                    {r}
                  </Typography>
                </Box>
              );
            })}
            {selected === 'Other' && (
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Issue details"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={onClose} disabled={busy} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="error" disabled={busy}>
            {busy ? 'Submitting...' : 'Submit Issue'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
