import React from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { getApiErrorMessage } from '@/api/httpClient';
import { useSyncOrderStatusMutation } from '@/hooks/usePayzoQueries';
import { RechargeOrder } from '@/types/payzo';

interface PaymentResultCardProps {
  order: RechargeOrder;
  onReset: () => void;
  onOrderUpdated: (order: RechargeOrder) => void;
}

export const PaymentResultCard: React.FC<PaymentResultCardProps> = ({
  order,
  onReset,
  onOrderUpdated,
}) => {
  const syncMutation = useSyncOrderStatusMutation();

  const handleSync = async () => {
    try {
      const updated = await syncMutation.mutateAsync(order.orderId);
      onOrderUpdated(updated);
    } catch {
      // handled via syncMutation.error
    }
  };

  if (order.status === 'SUCCESS') {
    return (
      <Alert icon={<CheckCircle2 size={20} />} severity="success" sx={{ mb: 2 }}>
        <Typography variant="subtitle2" fontWeight={800}>
          {order.categoryLabel} Successful (#{order.orderId})
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {order.operatorName} · {order.accountNumber} · Paid ₹{order.amountRupees}
        </Typography>
        {order.opid && (
          <Typography variant="caption" display="block" sx={{ mt: 0.5, fontWeight: 700 }}>
            Operator Ref (OPID): {order.opid}
          </Typography>
        )}
        <Stack direction="row" spacing={1} mt={1.5}>
          <Button size="small" variant="contained" color="success" onClick={onReset}>
            New Transaction
          </Button>
          <Button size="small" component={RouterLink} to="/transactions">
            View Passbook
          </Button>
        </Stack>
      </Alert>
    );
  }

  if (order.status === 'PENDING' || order.status === 'INITIATED') {
    return (
      <Alert icon={<Clock size={20} />} severity="warning" sx={{ mb: 2 }}>
        <Typography variant="subtitle2" fontWeight={800}>
          Transaction Pending Confirmation (#{order.orderId})
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {order.operatorName} · {order.accountNumber} · ₹{order.amountRupees}. Awaiting operator response — please do not pay again.
        </Typography>
        {syncMutation.isError && (
          <Typography variant="caption" color="error" display="block" mt={0.5}>
            {getApiErrorMessage(syncMutation.error)}
          </Typography>
        )}
        <Stack direction="row" spacing={1} mt={1.5}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<RefreshCw size={14} />}
            onClick={handleSync}
            disabled={syncMutation.isPending}
          >
            {syncMutation.isPending ? 'Checking...' : 'Refresh Status'}
          </Button>
          <Button size="small" onClick={onReset}>
            Start Another
          </Button>
        </Stack>
      </Alert>
    );
  }

  return (
    <Alert icon={<AlertTriangle size={20} />} severity="error" sx={{ mb: 2 }}>
      <Typography variant="subtitle2" fontWeight={800}>
        Transaction {order.status} (#{order.orderId})
      </Typography>
      <Typography variant="body2" sx={{ mt: 0.5 }}>
        {order.failureReason || 'The operator declined this transaction.'}{' '}
        {order.paymentStatus === 'refunded' ? 'Amount has been refunded to your Payzo Wallet.' : ''}
      </Typography>
      <Button size="small" variant="outlined" color="error" sx={{ mt: 1.5 }} onClick={onReset}>
        Try Again
      </Button>
    </Alert>
  );
};
