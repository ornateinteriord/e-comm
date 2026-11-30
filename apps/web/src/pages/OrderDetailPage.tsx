import { useState } from 'react';
import { useParams, Link as RouterLink } from 'react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Box, Container, Typography, Paper, Grid, Chip, Button,
  Divider, Stack, Stepper, Step, StepLabel, StepConnector, CircularProgress,
  Alert, Dialog, DialogTitle, DialogContent, DialogActions, useMediaQuery, useTheme,
} from '@mui/material';
import {
  Receipt as InvoiceIcon,
  CancelOutlined as CancelIcon,
  ArrowBack as BackIcon,
} from '@mui/icons-material';
import api from '../api/client';
import PageBreadcrumbs from '../components/PageBreadcrumbs';
import type { Order } from '@ornate/types';

const STEPS = ['pending', 'confirmed', 'processing', 'packed', 'shipped', 'delivered'];

const STEP_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
};

export default function OrderDetailPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  const { data: order, isLoading, error } = useQuery<Order>({
    queryKey: ['order-detail', id],
    queryFn: async () => {
      const { data } = await api.get(`/orders/${id}`);
      return data.data;
    },
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/orders/${id}/cancel`, { reason: 'Cancelled by customer' });
    },
    onSuccess: () => {
      setCancelDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
    },
  });

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 16 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !order) {
    return (
      <Container maxWidth="md" sx={{ py: 12, textAlign: 'center' }}>
        <Typography variant="h5" fontWeight={700} sx={{ mb: 2 }}>Order not found</Typography>
        <Button variant="contained" component={RouterLink} to="/orders">Back to Orders</Button>
      </Container>
    );
  }

  const currentStep = STEPS.indexOf(order.fulfilmentStatus);
  const isCancelled = order.fulfilmentStatus === 'cancelled';

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      <PageBreadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'My Orders', to: '/orders' },
          { label: `Order #${order.orderNumber}` },
        ]}
      />
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Button component={RouterLink} to="/orders" startIcon={<BackIcon />} sx={{ mb: 1, pl: 0 }}>
            Back to All Orders
          </Button>
          <Typography variant="h4" fontWeight={800} letterSpacing="-0.02em">
            Order #{order.orderNumber}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Placed on {new Date(order.createdAt).toLocaleString()}
          </Typography>
        </Box>

        <Stack direction="row" spacing={2}>
          <Button
            variant="outlined"
            startIcon={<InvoiceIcon />}
            href={`${import.meta.env.VITE_API_GATEWAY_URL || ''}/api/v1/invoices/${encodeURIComponent(order.orderNumber || order.id)}/html`}
            target="_blank"
            sx={{ borderRadius: '6px', fontWeight: 700 }}
          >
            View Tax Invoice
          </Button>

          {!isCancelled && order.fulfilmentStatus === 'pending' && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<CancelIcon />}
              onClick={() => setCancelDialogOpen(true)}
              disabled={cancelMutation.isPending}
              sx={{ borderRadius: '6px', fontWeight: 700 }}
            >
              Cancel Order
            </Button>
          )}
        </Stack>
      </Box>

      {/* Status Stepper */}
      <Paper elevation={0} sx={{ p: 4, borderRadius: '8px', border: '1px solid', borderColor: 'divider', mb: 4 }}>
        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 3 }}>
          FULFILMENT PROGRESS
        </Typography>

        {isCancelled ? (
          <Alert severity="error" sx={{ fontWeight: 600 }}>
            This order was cancelled.
          </Alert>
        ) : isMobile ? (
          /* ---- Mobile: compact vertical status list ---- */
          <Stack spacing={0}>
            {STEPS.map((step, idx) => {
              const done = idx <= currentStep;
              const active = idx === currentStep;
              return (
                <Box key={step} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, pb: idx < STEPS.length - 1 ? 0 : 0 }}>
                  {/* Left: icon + connector */}
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                    <Box
                      sx={{
                        width: 28, height: 28, borderRadius: '50%',
                        bgcolor: done ? '#FF7900' : active ? 'rgba(255,121,0,0.15)' : 'action.disabledBackground',
                        border: active ? '2px solid #FF7900' : done ? 'none' : '2px solid',
                        borderColor: done ? '#FF7900' : 'divider',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: done ? '#fff' : active ? '#FF7900' : 'text.disabled',
                        fontWeight: 900, fontSize: '0.75rem',
                        transition: 'all 0.2s',
                      }}
                    >
                      {done ? '✓' : idx + 1}
                    </Box>
                    {idx < STEPS.length - 1 && (
                      <Box sx={{ width: 2, height: 28, bgcolor: idx < currentStep ? '#FF7900' : 'divider', mt: 0.25 }} />
                    )}
                  </Box>
                  {/* Right: label */}
                  <Box sx={{ pt: 0.25, pb: idx < STEPS.length - 1 ? 3.5 : 0 }}>
                    <Typography
                      variant="body2"
                      fontWeight={active ? 800 : done ? 700 : 500}
                      sx={{ color: active ? '#FF7900' : done ? 'text.primary' : 'text.disabled', lineHeight: 1.2 }}
                    >
                      {STEP_LABELS[step] || step.toUpperCase()}
                    </Typography>
                    {active && (
                      <Typography variant="caption" sx={{ color: '#FF7900', fontWeight: 600 }}>Current Status</Typography>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Stack>
        ) : (
          /* ---- Desktop: horizontal alternativeLabel stepper ---- */
          <Stepper
            activeStep={currentStep >= 0 ? currentStep : 0}
            alternativeLabel
            connector={<StepConnector sx={{ '& .MuiStepConnector-line': { borderColor: 'divider' } }} />}
          >
            {STEPS.map((step, idx) => (
              <Step key={step} completed={idx <= currentStep}>
                <StepLabel
                  StepIconProps={{
                    sx: {
                      '&.Mui-active': { color: '#FF7900' },
                      '&.Mui-completed': { color: '#FF7900' },
                    },
                  }}
                >
                  <Typography variant="caption" fontWeight={700} textTransform="uppercase">
                    {STEP_LABELS[step] || step}
                  </Typography>
                </StepLabel>
              </Step>
            ))}
          </Stepper>
        )}
      </Paper>

      <Grid container spacing={4}>
        {/* Items */}
        <Grid item xs={12} md={8}>
          <Paper elevation={0} sx={{ p: 3, borderRadius: '8px', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 3 }}>
              Ordered Items ({order.items?.length || 0})
            </Typography>

            <Stack spacing={2}>
              {order.items?.map((item, idx) => (
                <Box key={idx} sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Box sx={{ width: 64, height: 64, borderRadius: '6px', overflow: 'hidden', bgcolor: '#f8fafc', flexShrink: 0 }}>
                    <img
                      src={item.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&q=80'}
                      alt={item.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </Box>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="subtitle2" fontWeight={700}>{item.name}</Typography>
                    <Typography variant="caption" color="text.secondary">SKU: {item.sku} | Qty: {item.quantity}</Typography>
                  </Box>
                  <Typography variant="subtitle2" fontWeight={800}>
                    ₹{(item.lineTotal / 100).toFixed(0)}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Paper>
        </Grid>

        {/* Shipping & Payment Details */}
        <Grid item xs={12} md={4}>
          {order.deliveryDetails && order.deliveryDetails.status !== 'cancelled' && (
            <Paper
              elevation={0}
              sx={{
                p: 3,
                borderRadius: '8px',
                border: '1px solid',
                borderColor: '#fed7aa',
                bgcolor: '#fff7ed',
                mb: 3,
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                <Typography variant="subtitle2" fontWeight={800} color="#9a3412">
                  E-SHOPY LIVE DELIVERY
                </Typography>
                <Chip
                  size="small"
                  label={(order.deliveryDetails.status || 'assigned').replace(/_/g, ' ').toUpperCase()}
                  color={order.deliveryDetails.status === 'delivered' ? 'success' : 'warning'}
                  sx={{ fontWeight: 800, fontSize: 10 }}
                />
              </Stack>

              {order.deliveryDetails.partnerName && (
                <Typography variant="body2" fontWeight={700} color="#172B30">
                  Partner: {order.deliveryDetails.partnerName}
                </Typography>
              )}
              {order.deliveryDetails.partnerPhone && (
                <Typography variant="body2" color="text.secondary">
                  Contact: {order.deliveryDetails.partnerPhone}
                </Typography>
              )}
              {order.deliveryDetails.vehicleType && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                  Vehicle: {order.deliveryDetails.vehicleType.toUpperCase()}
                  {order.deliveryDetails.vehicleNumber ? ` (${order.deliveryDetails.vehicleNumber})` : ''}
                </Typography>
              )}

              {order.deliveryDetails.deliveryOtp && order.deliveryDetails.status !== 'delivered' && (
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: '6px',
                    bgcolor: '#ffffff',
                    border: '1px dashed #fb923c',
                    textAlign: 'center',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                    DELIVERY VERIFICATION OTP
                  </Typography>
                  <Typography variant="h5" fontWeight={900} color="#ea580c" letterSpacing="0.2em">
                    {order.deliveryDetails.deliveryOtp}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Share this 4-digit PIN with your rider at delivery
                  </Typography>
                </Box>
              )}
            </Paper>
          )}

          <Paper elevation={0} sx={{ p: 3, borderRadius: '8px', border: '1px solid', borderColor: 'divider', mb: 3 }}>
            <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 2 }}>
              SHIPPING ADDRESS
            </Typography>
            <Typography variant="body2" fontWeight={700}>{order.shippingAddress?.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {order.shippingAddress?.line1} {order.shippingAddress?.line2}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {order.shippingAddress?.city}, {order.shippingAddress?.state} - {order.shippingAddress?.pincode}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Phone: {order.shippingAddress?.phone}
            </Typography>
          </Paper>

          <Paper elevation={0} sx={{ p: 3, borderRadius: '8px', border: '1px solid', borderColor: 'divider', bgcolor: '#f8fafc' }}>
            <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 2 }}>
              PAYMENT BREAKDOWN
            </Typography>

            <Stack spacing={1} sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Subtotal (Incl. GST)</Typography>
                <Typography variant="body2" fontWeight={600}>₹{((order.pricing?.subtotal || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Shipping</Typography>
                <Typography variant="body2" fontWeight={600}>
                  {order.pricing?.shippingCharge === 0 ? 'FREE' : `₹${((order.pricing?.shippingCharge || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary">Taxes (GST)</Typography>
                <Chip
                  label="Included in price"
                  size="small"
                  sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, bgcolor: 'rgba(22, 163, 74, 0.1)', color: '#16a34a' }}
                />
              </Box>
              <Divider sx={{ my: 1 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Typography variant="subtitle1" fontWeight={800}>Total Paid</Typography>
                <Typography variant="h5" fontWeight={900} color="primary">
                  ₹{((order.pricing?.grandTotal || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </Typography>
              </Box>
            </Stack>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary">Status</Typography>
              <Chip
                label={order.paymentStatus?.toUpperCase()}
                size="small"
                color={order.paymentStatus === 'paid' ? 'success' : 'warning'}
                sx={{ fontWeight: 800 }}
              />
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Cancel Order Confirmation Dialog */}
      <Dialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: '12px', p: 1 } }}
      >
        <DialogTitle sx={{ fontWeight: 900, pb: 1, color: '#0f172a' }}>
          Cancel Order
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Are you sure you want to cancel Order <strong>#{order.orderNumber}</strong>?
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            This action cannot be undone. If payment was made, a refund will be initiated.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, pt: 1, gap: 1 }}>
          <Button
            onClick={() => setCancelDialogOpen(false)}
            sx={{ fontWeight: 700, color: '#64748b' }}
          >
            Keep Order
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate()}
            sx={{ fontWeight: 800, borderRadius: '8px', px: 2.5 }}
          >
            {cancelMutation.isPending ? 'Cancelling…' : 'Yes, Cancel Order'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
