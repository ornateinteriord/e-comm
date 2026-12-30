import React from 'react';
import {
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Button,
  Stack,
  Typography,
} from '@mui/material';
import { RechargeOrder } from '@/types/payzo';

interface ReceiptDialogProps {
  order: RechargeOrder | null;
  onClose: () => void;
}

export const ReceiptDialog: React.FC<ReceiptDialogProps> = ({ order, onClose }) => {
  return (
    <Dialog open={Boolean(order)} onClose={onClose} fullWidth maxWidth="xs">
      {order && (
        <>
          <DialogTitle fontWeight={800}>Receipt #{order.orderId}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={1.25}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  Status
                </Typography>
                <Chip
                  size="small"
                  label={order.status}
                  color={
                    order.status === 'SUCCESS'
                      ? 'success'
                      : order.status === 'PENDING' || order.status === 'INITIATED'
                        ? 'warning'
                        : 'error'
                  }
                />
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Service
                </Typography>
                <Typography variant="body2" fontWeight={700}>
                  {order.categoryLabel}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Operator / Biller
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {order.operatorName} ({order.operatorCode})
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Account / Number
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {order.accountNumber}
                </Typography>
              </Stack>
              {order.opid && (
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Operator ID (OPID)
                  </Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {order.opid}
                  </Typography>
                </Stack>
              )}
              {order.a1Txid && (
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Provider Txn ID
                  </Typography>
                  <Typography variant="body2">{order.a1Txid}</Typography>
                </Stack>
              )}
              {order.razorpayPaymentId && (
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Razorpay Payment ID
                  </Typography>
                  <Typography variant="body2">{order.razorpayPaymentId}</Typography>
                </Stack>
              )}
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Date
                </Typography>
                <Typography variant="body2">
                  {new Date(order.createdAt).toLocaleString()}
                </Typography>
              </Stack>
              <Divider />
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="subtitle1" fontWeight={800}>
                  Amount Paid
                </Typography>
                <Typography variant="subtitle1" fontWeight={800}>
                  ₹{order.amountRupees}
                </Typography>
              </Stack>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Close</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
};
