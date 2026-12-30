import React, { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { getApiErrorMessage } from '@/api/httpClient';
import { useRaiseDisputeMutation } from '@/hooks/usePayzoQueries';
import { RechargeOrder } from '@/types/payzo';

interface DisputeDialogProps {
  order: RechargeOrder | null;
  onClose: () => void;
}

export const DisputeDialog: React.FC<DisputeDialogProps> = ({ order, onClose }) => {
  const [reason, setReason] = useState('Recharge marked Success but benefit not received on subscriber number.');
  const raiseMutation = useRaiseDisputeMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !reason.trim()) return;
    try {
      await raiseMutation.mutateAsync({ orderId: order.orderId, reason: reason.trim() });
      onClose();
    } catch {
      // handled via raiseMutation.error
    }
  };

  return (
    <Dialog open={Boolean(order)} onClose={onClose} fullWidth maxWidth="xs">
      {order && (
        <BoxForm
          order={order}
          reason={reason}
          setReason={setReason}
          isPending={raiseMutation.isPending}
          error={raiseMutation.isError ? getApiErrorMessage(raiseMutation.error) : null}
          onSubmit={handleSubmit}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
};

const BoxForm: React.FC<{
  order: RechargeOrder;
  reason: string;
  setReason: (val: string) => void;
  isPending: boolean;
  error: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}> = ({ order, reason, setReason, isPending, error, onSubmit, onClose }) => (
  <form onSubmit={onSubmit}>
    <DialogTitle fontWeight={800}>Raise Dispute #{order.orderId}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          Disputes can be raised within 10 days for completed transactions ({order.operatorName} · {order.accountNumber}).
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          fullWidth
          required
          multiline
          rows={3}
          label="Dispute Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" variant="contained" color="warning" disabled={isPending || !reason.trim()}>
        {isPending ? 'Submitting...' : 'Submit Dispute'}
      </Button>
    </DialogActions>
  </form>
);
