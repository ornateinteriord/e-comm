import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  ErrorOutline as ErrorIcon,
  LocalShipping as ShippingIcon,
  ReceiptLong as OrderIcon,
  WavingHand as WelcomeIcon,
  WhatsApp as WhatsAppIcon,
  Refresh as RefreshIcon,
  Send as TemplateIcon,
} from '@mui/icons-material';
import api from '../api/client';

type OrderStatusType = 'dispatched' | 'delivered' | 'cancelled';

interface WhatsAppConfigInfo {
  configured: boolean;
  phoneNumberId?: string | null;
  apiVersion?: string;
  hasToken?: boolean;
}

interface TestResult {
  action: string;
  success: boolean;
  message: string;
  payload?: unknown;
}

interface WhatsAppLogItem {
  _id: string;
  recipient: string;
  subject?: string;
  status: string;
  deliveryStatus?: string;
  whatsappMessageId?: string;
  createdAt: string;
  metadata?: {
    statusUpdates?: Array<{
      status?: string;
      errors?: Array<{ code?: number; title?: string; message?: string }>;
    }>;
  };
}

export default function WhatsAppTestPage() {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('Test Customer');
  const [orderNumber, setOrderNumber] = useState('ORD-TEST-1001');
  const [orderStatus, setOrderStatus] = useState<OrderStatusType>('dispatched');
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [config, setConfig] = useState<WhatsAppConfigInfo | null>(null);
  const [result, setResult] = useState<TestResult | null>(null);
  const [logs, setLogs] = useState<WhatsAppLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const resp = await api.get('/notifications/whatsapp/logs?limit=5');
      if (resp.data?.success && Array.isArray(resp.data.data)) {
        setLogs(resp.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    api
      .get('/notifications/whatsapp/config')
      .then((resp) => {
        if (resp.data?.success) {
          setConfig(resp.data.data);
        }
      })
      .catch(() => {
        // Ignore config fetch error; user can still attempt test calls
      });
    fetchLogs();
  }, []);

  const validatePhone = () => {
    const trimmed = phone.trim();
    if (!trimmed) {
      setResult({
        action: 'Validation',
        success: false,
        message: 'Please enter a phone number first.',
      });
      return null;
    }
    return trimmed;
  };

  const handleTestWelcome = async () => {
    const targetPhone = validatePhone();
    if (!targetPhone) return;

    setLoadingAction('welcome');
    setResult(null);
    try {
      const resp = await api.post('/notifications/welcome', {
        phone: targetPhone,
        name: name.trim() || 'Test Customer',
        customerId: 'CUST-TEST-001',
      });
      const wa = resp.data?.data?.whatsapp;
      const ok = Boolean(wa?.success);
      setResult({
        action: 'Welcome Message',
        success: ok,
        message: ok
          ? `Welcome message sent to ${wa.recipient} (Message ID: ${wa.messageId || 'N/A'})`
          : wa?.error?.message || 'WhatsApp welcome message failed.',
        payload: resp.data,
      });
      fetchLogs();
    } catch (err: any) {
      setResult({
        action: 'Welcome Message',
        success: false,
        message: err?.response?.data?.error?.message || err?.message || 'Request failed.',
        payload: err?.response?.data,
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleTestTemplate = async () => {
    const targetPhone = validatePhone();
    if (!targetPhone) return;

    setLoadingAction('template');
    setResult(null);
    try {
      const resp = await api.post('/notifications/whatsapp/send', {
        phone: targetPhone,
        type: 'template',
        templateName: 'hello_world',
        languageCode: 'en_US',
      });
      const ok = Boolean(resp.data?.success);
      setResult({
        action: 'Template (hello_world)',
        success: ok,
        message: ok
          ? `Template sent to ${resp.data.recipient} (Message ID: ${resp.data.messageId || 'N/A'})`
          : resp.data?.error?.message || 'Template send failed.',
        payload: resp.data,
      });
      fetchLogs();
    } catch (err: any) {
      setResult({
        action: 'Template (hello_world)',
        success: false,
        message: err?.response?.data?.error?.message || err?.message || 'Request failed.',
        payload: err?.response?.data,
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleTestOrderConfirm = async () => {
    const targetPhone = validatePhone();
    if (!targetPhone) return;

    const safeOrderNo = orderNumber.trim() || 'ORD-TEST-1001';
    const safeName = name.trim() || 'Test Customer';

    setLoadingAction('order-confirmed');
    setResult(null);
    try {
      const resp = await api.post('/notifications/order-confirmed', {
        phone: targetPhone,
        name: safeName,
        orderNumber: safeOrderNo,
        invoiceNumber: `INV-${safeOrderNo}`,
        paymentMethod: 'PREPAID',
        paymentReference: `PAY-TEST-${Date.now().toString().slice(-6)}`,
        grandTotal: 149900, // ₹1,499.00 in paise
        pricing: {
          subtotal: 127034,
          couponDiscount: 0,
          shippingCharge: 0,
          tax: 22866,
          grandTotal: 149900,
        },
        items: [
          {
            name: 'Dummy Test Product (E-Shopy Sample)',
            sku: 'SKU-TEST-001',
            quantity: 1,
            unitPrice: 127034,
            taxRate: 18,
            lineTotal: 149900,
          },
        ],
        shippingAddress: {
          name: safeName,
          phone: targetPhone,
          line1: '123 MG Road, Indiranagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          country: 'India',
        },
      });
      const wa = resp.data?.data?.whatsapp;
      const ok = Boolean(wa?.success);
      setResult({
        action: 'Order Confirmed + Dummy Invoice',
        success: ok,
        message: ok
          ? `Order confirmation sent to ${wa.recipient} | Invoice: ${resp.data?.invoiceNumber} (PDF generated: ${resp.data?.hasPdf ? 'Yes' : 'No'})`
          : wa?.error?.message || 'WhatsApp order confirmation failed.',
        payload: resp.data,
      });
    } catch (err: any) {
      setResult({
        action: 'Order Confirmed + Dummy Invoice',
        success: false,
        message: err?.response?.data?.error?.message || err?.message || 'Request failed.',
        payload: err?.response?.data,
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleTestOrderStatus = async () => {
    const targetPhone = validatePhone();
    if (!targetPhone) return;

    const safeOrderNo = orderNumber.trim() || 'ORD-TEST-1001';
    const safeName = name.trim() || 'Test Customer';

    setLoadingAction('order-status');
    setResult(null);
    try {
      let endpoint = '/notifications/order-dispatched';
      let body: Record<string, unknown> = {
        phone: targetPhone,
        name: safeName,
        orderNumber: safeOrderNo,
        courierName: 'E-Shopy Express',
        trackingNumber: 'AWB-TEST-987654',
        deliveryOtp: '4829',
      };

      if (orderStatus === 'delivered') {
        endpoint = '/notifications/order-delivered';
        body = {
          phone: targetPhone,
          name: safeName,
          orderNumber: safeOrderNo,
        };
      } else if (orderStatus === 'cancelled') {
        endpoint = '/notifications/order-cancelled';
        body = {
          phone: targetPhone,
          name: safeName,
          orderNumber: safeOrderNo,
          refundRupees: '1499.00',
          reason: 'Test cancellation from Admin',
        };
      }

      const resp = await api.post(endpoint, body);
      const wa = resp.data?.data?.whatsapp;
      const ok = Boolean(wa?.success);
      setResult({
        action: `Order Status (${orderStatus})`,
        success: ok,
        message: ok
          ? `Order ${orderStatus} message sent to ${wa.recipient} (Message ID: ${wa.messageId || 'N/A'})`
          : wa?.error?.message || `WhatsApp order ${orderStatus} message failed.`,
        payload: resp.data,
      });
    } catch (err: any) {
      setResult({
        action: `Order Status (${orderStatus})`,
        success: false,
        message: err?.response?.data?.error?.message || err?.message || 'Request failed.',
        payload: err?.response?.data,
      });
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <Box maxWidth={680} mx="auto">
      <Stack direction="row" alignItems="center" justifyContent="space-between" mb={2.5} flexWrap="wrap" gap={1}>
        <Stack direction="row" alignItems="center" gap={1.25}>
          <WhatsAppIcon sx={{ color: '#16a34a', fontSize: 30 }} />
          <Box>
            <Typography variant="h5" fontWeight={700}>
              WhatsApp Notification Test
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Send test WhatsApp messages to verify Meta Cloud API delivery.
            </Typography>
          </Box>
        </Stack>

        {config && (
          <Chip
            size="small"
            color={config.configured ? 'success' : 'warning'}
            label={
              config.configured
                ? `Configured (${config.phoneNumberId || 'OK'})`
                : 'Not Configured (.env missing token)'
            }
          />
        )}
      </Stack>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Stack spacing={2.5}>
          <TextField
            label="Phone Number"
            placeholder="e.g. 9876543210 or +919876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            fullWidth
            required
            helperText="10-digit numbers automatically default to +91 (India)."
          />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Customer Name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
              size="small"
            />
            <TextField
              label="Dummy Order Number"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              fullWidth
              size="small"
            />
          </Stack>

          <Divider />

          <Stack spacing={1.5}>
            <Typography variant="subtitle2" color="text.secondary">
              0. Connectivity Check (Pre-approved Template)
            </Typography>
            <Button
              variant="outlined"
              color="success"
              startIcon={loadingAction === 'template' ? <CircularProgress size={18} color="inherit" /> : <TemplateIcon />}
              disabled={Boolean(loadingAction)}
              onClick={handleTestTemplate}
              sx={{ alignSelf: 'flex-start' }}
            >
              Test hello_world Template
            </Button>
          </Stack>

          <Divider />

          <Stack spacing={1.5}>
            <Typography variant="subtitle2" color="text.secondary">
              1. Welcome Notification
            </Typography>
            <Button
              variant="contained"
              color="success"
              startIcon={loadingAction === 'welcome' ? <CircularProgress size={18} color="inherit" /> : <WelcomeIcon />}
              disabled={Boolean(loadingAction)}
              onClick={handleTestWelcome}
              sx={{ alignSelf: 'flex-start' }}
            >
              Test Welcome Message
            </Button>
          </Stack>

          <Divider />

          <Stack spacing={1.5}>
            <Typography variant="subtitle2" color="text.secondary">
              2. Order Confirmation (with Dummy Tax Invoice)
            </Typography>
            <Button
              variant="contained"
              startIcon={
                loadingAction === 'order-confirmed' ? <CircularProgress size={18} color="inherit" /> : <OrderIcon />
              }
              disabled={Boolean(loadingAction)}
              onClick={handleTestOrderConfirm}
              sx={{ alignSelf: 'flex-start' }}
            >
              Test Order Confirm + Dummy Invoice
            </Button>
          </Stack>

          <Divider />

          <Stack spacing={1.5}>
            <Typography variant="subtitle2" color="text.secondary">
              3. Order Status Update
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
              <FormControl size="small" sx={{ minWidth: 200 }}>
                <InputLabel>Order Status</InputLabel>
                <Select
                  label="Order Status"
                  value={orderStatus}
                  onChange={(e) => setOrderStatus(e.target.value as OrderStatusType)}
                >
                  <MenuItem value="dispatched">Dispatched / Shipped</MenuItem>
                  <MenuItem value="delivered">Delivered</MenuItem>
                  <MenuItem value="cancelled">Cancelled</MenuItem>
                </Select>
              </FormControl>

              <Button
                variant="outlined"
                startIcon={
                  loadingAction === 'order-status' ? <CircularProgress size={18} color="inherit" /> : <ShippingIcon />
                }
                disabled={Boolean(loadingAction)}
                onClick={handleTestOrderStatus}
              >
                Test Order Status Update
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </Paper>

      {result && (
        <Box mt={2.5}>
          <Alert
            severity={result.success ? 'success' : 'error'}
            icon={result.success ? <CheckIcon /> : <ErrorIcon />}
          >
            <Typography variant="subtitle2" fontWeight={700}>
              {result.action}: {result.success ? 'Success' : 'Failed'}
            </Typography>
            <Typography variant="body2">{result.message}</Typography>
          </Alert>

          {result.payload !== undefined && (
            <Paper
              variant="outlined"
              sx={{
                mt: 1.5,
                p: 2,
                bgcolor: '#0f172a',
                color: '#e2e8f0',
                borderRadius: 2,
                overflowX: 'auto',
              }}
            >
              <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mb: 0.5 }}>
                API Response
              </Typography>
              <Box component="pre" sx={{ m: 0, fontSize: 12, fontFamily: 'monospace' }}>
                {JSON.stringify(result.payload, null, 2)}
              </Box>
            </Paper>
          )}
        </Box>
      )}

      <Paper variant="outlined" sx={{ mt: 2.5, p: 2.5, borderRadius: 2 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1.5}>
          <Typography variant="subtitle2" fontWeight={700}>
            Recent WhatsApp Delivery Logs
          </Typography>
          <Button
            size="small"
            startIcon={loadingLogs ? <CircularProgress size={14} /> : <RefreshIcon />}
            onClick={fetchLogs}
            disabled={loadingLogs}
          >
            Refresh
          </Button>
        </Stack>
        {logs.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No recent WhatsApp logs found.
          </Typography>
        ) : (
          <Stack spacing={1}>
            {logs.map((item) => {
              const latestErr = item.metadata?.statusUpdates
                ?.flatMap((u) => u.errors || [])
                ?.at(-1);
              return (
                <Box
                  key={item._id}
                  sx={{ p: 1.25, borderRadius: 1, bgcolor: 'action.hover', fontSize: 13 }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                    <Typography variant="body2" fontWeight={600}>
                      {item.subject || 'WhatsApp'} → {item.recipient}
                    </Typography>
                    <Chip
                      size="small"
                      label={item.deliveryStatus || item.status}
                      color={
                        (item.deliveryStatus || item.status) === 'failed'
                          ? 'error'
                          : (item.deliveryStatus || item.status) === 'delivered' ||
                              (item.deliveryStatus || item.status) === 'read'
                            ? 'success'
                            : 'default'
                      }
                    />
                  </Stack>
                  {latestErr && (
                    <Typography variant="caption" color="error.main" display="block" mt={0.5}>
                      Meta Error {latestErr.code}: {latestErr.title || latestErr.message}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
