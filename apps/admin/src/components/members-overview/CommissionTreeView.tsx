import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  Inventory2 as ProductIcon,
  PlayArrow as TriggerIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import api from '../../api/client';
import type {
  CommissionOverviewNode,
  CommissionOverviewTreeResponse,
  CommissionProductWaterfall,
} from '@ornate/types';

interface CommissionTreeViewProps {
  orderId: string;
}

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function fmt(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function ProductBranchRow({
  product,
  isLast,
}: {
  product: CommissionProductWaterfall;
  isLast: boolean;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
      <Box sx={{ width: 28, flexShrink: 0, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: isLast ? '50%' : 0,
            left: '50%',
            width: '2px',
            bgcolor: '#FF7900',
            opacity: 0.4,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            right: 0,
            height: '2px',
            bgcolor: '#FF7900',
            opacity: 0.55,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: '#FF7900',
          }}
        />
      </Box>

      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.6,
          px: 1.75,
          py: 1.25,
          borderRadius: '8px',
          border: '1px solid #fed7aa',
          bgcolor: '#ffffff',
          display: 'flex',
          alignItems: { xs: 'flex-start', lg: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', lg: 'row' },
          gap: 1.5,
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          <Avatar
            src={product.image}
            variant="rounded"
            sx={{ width: 34, height: 34, bgcolor: '#fff7ed', color: '#ea580c' }}
          >
            <ProductIcon fontSize="small" />
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={800} color="#0f172a">
              {product.name} <Box component="span" sx={{ color: '#64748b', fontWeight: 700 }}>× {product.quantity}</Box>
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, color: '#64748b' }}>
              {product.sku}
            </Typography>
          </Box>
        </Stack>

        <Stack
          direction="row"
          spacing={2}
          flexWrap="wrap"
          useFlexGap
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              MRP
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 700, color: '#475569' }}>
              {fmt(product.mrpRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              SELLING PRICE
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 800, color: '#0f172a' }}>
              {fmt(product.unitApplicablePriceRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              INWARD COST
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 700, color: '#475569' }}>
              {fmt(product.inwardPriceRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              PAID TOTAL
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 800, color: '#0f172a' }}>
              {fmt(product.lineTotalRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="#047857" display="block" fontSize="0.67rem" fontWeight={800}>
              MARGIN
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: MONO,
                fontWeight: 900,
                color: product.totalItemMarginRupees > 0 ? '#059669' : '#dc2626',
              }}
            >
              {fmt(product.totalItemMarginRupees)}
            </Typography>
          </Box>
        </Stack>
      </Paper>
    </Box>
  );
}

function CommissionBranchRow({
  node,
  isLast,
}: {
  node: CommissionOverviewNode;
  isLast: boolean;
}) {
  const isCredited = node.status === 'CREDITED' || node.status === 'PROJECTED_CREDIT';
  const isSkipped = node.status === 'SKIPPED' || node.status === 'PROJECTED_SKIP';

  const lineColor = isCredited
    ? node.beneficiaryType === 'vendor'
      ? '#4f46e5'
      : '#10b981'
    : isSkipped
    ? '#f59e0b'
    : '#94a3b8';

  const roleText =
    node.category === 'direct_vendor'
      ? node.isSameAsDirectReferrer
        ? 'Direct Vendor (Same as Referrer)'
        : 'Direct Vendor'
      : node.category === 'direct_referrer'
      ? 'Direct Referrer'
      : `Level ${node.level} Upline`;

  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
      <Box sx={{ width: 28, flexShrink: 0, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: isLast ? '50%' : 0,
            left: '50%',
            width: '2px',
            bgcolor: lineColor,
            opacity: 0.45,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            right: 0,
            height: '2px',
            borderTop: isSkipped ? `2px dashed ${lineColor}` : `2px solid ${lineColor}`,
            opacity: 0.7,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 8,
            height: 8,
            borderRadius: '50%',
            bgcolor: lineColor,
          }}
        />
      </Box>

      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.6,
          px: 1.75,
          py: 1.2,
          borderRadius: '8px',
          border: isSkipped ? '1.5px dashed #f59e0b' : '1px solid',
          borderColor: isSkipped ? '#f59e0b' : isCredited ? '#a7f3d0' : '#e2e8f0',
          bgcolor: isSkipped ? '#fffbeb' : '#ffffff',
          display: 'flex',
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', md: 'row' },
          gap: 1.25,
        }}
      >
        {/* Member / Vendor & Why */}
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={800} color="#0f172a">
              {node.beneficiaryName}
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, color: '#64748b', fontWeight: 700 }}>
              #{node.beneficiaryId}
            </Typography>
            <Chip
              label={roleText}
              size="small"
              sx={{
                height: 19,
                fontSize: '0.67rem',
                fontWeight: 700,
                bgcolor: node.beneficiaryType === 'vendor' ? '#eef2ff' : '#f1f5f9',
                color: node.beneficiaryType === 'vendor' ? '#3730a3' : '#334155',
              }}
            />
          </Stack>

          <Typography
            variant="caption"
            sx={{
              display: 'block',
              mt: 0.3,
              fontWeight: 600,
              color: isSkipped ? '#b45309' : '#64748b',
            }}
          >
            {isSkipped
              ? node.requiredLevel !== null
                ? `Skipped — Member Level ${node.userLevel ?? 0} ≠ Required Level ${node.requiredLevel}`
                : node.reason || 'Skipped'
              : node.requiredLevel !== null
              ? `Level ${node.userLevel ?? node.requiredLevel} matched`
              : node.category === 'direct_vendor'
              ? 'Direct Vendor Bonus'
              : 'Direct Referrer Bonus'}
          </Typography>
        </Box>

        {/* Rate, Amount, Status */}
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ fontVariantNumeric: 'tabular-nums' }}>
          <Chip
            label={`${node.rate}%`}
            size="small"
            sx={{
              height: 22,
              fontFamily: MONO,
              fontWeight: 800,
              fontSize: '0.73rem',
              bgcolor: '#f1f5f9',
              color: '#0f172a',
            }}
          />
          {isSkipped ? (
            <Chip
              label={`Skipped (${fmt(node.potentialAmount)})`}
              size="small"
              sx={{
                height: 24,
                fontFamily: MONO,
                fontWeight: 800,
                fontSize: '0.74rem',
                bgcolor: '#fef3c7',
                color: '#b45309',
                border: '1px solid #fcd34d',
              }}
            />
          ) : (
            <Chip
              label={
                node.status === 'CREDITED'
                  ? `${fmt(node.amount)} · Credited`
                  : node.status === 'PROJECTED_CREDIT'
                  ? `${fmt(node.amount)} · Pending`
                  : '₹0.00'
              }
              size="small"
              sx={{
                height: 24,
                fontFamily: MONO,
                fontWeight: 900,
                fontSize: '0.75rem',
                bgcolor: node.status === 'CREDITED' ? '#ecfdf5' : '#eff6ff',
                color: node.status === 'CREDITED' ? '#047857' : '#1d4ed8',
                border: '1px solid',
                borderColor: node.status === 'CREDITED' ? '#a7f3d0' : '#bfdbfe',
              }}
            />
          )}
        </Stack>
      </Paper>
    </Box>
  );
}

export default function CommissionTreeView({ orderId }: CommissionTreeViewProps) {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<CommissionOverviewTreeResponse>({
    queryKey: ['admin-commission-order-tree', orderId],
    queryFn: async () => {
      const resp = await api.get(`/admin/orders/commissions-overview/${encodeURIComponent(orderId)}/tree`);
      return resp.data.data;
    },
    staleTime: 30_000,
  });

  const triggerMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/admin/orders/${encodeURIComponent(orderId)}/distribute-commission`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-commission-order-tree', orderId] });
      queryClient.invalidateQueries({ queryKey: ['admin-commissions-overview-list'] });
    },
  });

  if (isLoading) {
    return (
      <Box sx={{ py: 4, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1.5 }}>
        <CircularProgress size={20} sx={{ color: '#FF7900' }} />
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          Loading tree...
        </Typography>
      </Box>
    );
  }

  if (isError || !data) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert
          severity="error"
          action={
            <Button size="small" startIcon={<RefreshIcon />} onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          Could not load commission tree.
        </Alert>
      </Box>
    );
  }

  const { order, products, marginSummary, nodes } = data;

  return (
    <Box sx={{ p: { xs: 1.5, md: 2.25 }, bgcolor: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
      {/* Margin Pool Strip */}
      <Paper
        elevation={0}
        sx={{
          p: 1.5,
          mb: 1.75,
          borderRadius: '8px',
          border: '1.5px solid #0f172a',
          bgcolor: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <Stack direction="row" spacing={2.5} flexWrap="wrap" useFlexGap alignItems="center">
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              ORDER PAID
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 900, color: '#0f172a' }}>
              {fmt(order.pricing.grandTotalRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" display="block" fontSize="0.67rem" fontWeight={700}>
              NET MARGIN
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 900, color: '#0f172a' }}>
              {fmt(marginSummary.marginRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="#047857" display="block" fontSize="0.67rem" fontWeight={800}>
              COMMISSION PAID ({marginSummary.creditedCount})
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 900, color: '#059669' }}>
              {fmt(marginSummary.totalCreditedRupees)}
            </Typography>
          </Box>
          <Box>
            <Typography variant="caption" color="#b45309" display="block" fontSize="0.67rem" fontWeight={800}>
              SKIPPED ({marginSummary.skippedCount})
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO, fontWeight: 900, color: '#d97706' }}>
              {fmt(marginSummary.totalSkippedRupees)}
            </Typography>
          </Box>
        </Stack>

        {order.paymentStatus === 'paid' && !order.commissionProcessed && marginSummary.marginRupees > 0 && (
          <Button
            size="small"
            variant="contained"
            startIcon={triggerMutation.isPending ? <CircularProgress size={14} color="inherit" /> : <TriggerIcon />}
            disabled={triggerMutation.isPending}
            onClick={() => triggerMutation.mutate()}
            sx={{ bgcolor: '#059669', fontWeight: 800, fontSize: '0.75rem', '&:hover': { bgcolor: '#047857' } }}
          >
            Distribute Commission
          </Button>
        )}
      </Paper>

      {/* Branch 1: Purchased Products */}
      <Box sx={{ mb: 1.75 }}>
        <Typography variant="caption" fontWeight={800} color="#c2410c" sx={{ pl: 0.5, display: 'block', mb: 0.4 }}>
          Purchased Products ({products.length})
        </Typography>
        {products.map((prod, idx) => (
          <ProductBranchRow
            key={`${prod.productId}-${prod.sku}-${idx}`}
            product={prod}
            isLast={idx === products.length - 1}
          />
        ))}
      </Box>

      {/* Branch 2: Commission Recipients & Skipped Members */}
      <Box>
        <Typography variant="caption" fontWeight={800} color="#065f46" sx={{ pl: 0.5, display: 'block', mb: 0.4 }}>
          Commission Distribution ({nodes.length})
        </Typography>
        {nodes.length === 0 ? (
          <Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>
            No referrer or vendor attached to this order.
          </Typography>
        ) : (
          nodes.map((node, idx) => (
            <CommissionBranchRow
              key={node.slotKey}
              node={node}
              isLast={idx === nodes.length - 1}
            />
          ))
        )}
      </Box>
    </Box>
  );
}
