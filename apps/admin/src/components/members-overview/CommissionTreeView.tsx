import React, { useState } from 'react';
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
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AccountBalanceWallet as PoolIcon,
  Block as SkipIcon,
  CheckCircle as CreditedIcon,
  Inventory2 as ProductIcon,
  PlayArrow as TriggerIcon,
  Refresh as RefreshIcon,
  Schedule as PendingIcon,
  Storefront as VendorIcon,
  Verified as VerifiedIcon,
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

const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const DISPLAY_FONT = '"Plus Jakarta Sans", "Inter", sans-serif';

function fmtRupees(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function ProductWaterfallCard({
  product,
  isLast,
}: {
  product: CommissionProductWaterfall;
  isLast: boolean;
}) {
  const hasDiscount = product.discountPerUnitRupees > 0.009;
  const priceDiffersFromSelling =
    Math.abs(product.unitSellingPriceRupees - product.unitApplicablePriceRupees) > 0.009;

  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch', position: 'relative' }}>
      {/* Tree Connector Rail */}
      <Box sx={{ width: { xs: 22, sm: 32 }, flexShrink: 0, position: 'relative' }}>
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
            width: 9,
            height: 9,
            borderRadius: '50%',
            bgcolor: '#FF7900',
            border: '2px solid #ffffff',
            boxShadow: '0 0 0 2px #fed7aa',
          }}
        />
      </Box>

      {/* Product Pricing Waterfall Card */}
      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.75,
          p: 1.75,
          borderRadius: '8px',
          border: '1px solid #fed7aa',
          bgcolor: '#ffffff',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            gap: 1.5,
            mb: 1.5,
          }}
        >
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Avatar
              src={product.image}
              variant="rounded"
              sx={{ width: 42, height: 42, bgcolor: '#fff7ed', color: '#ea580c', border: '1px solid #fed7aa' }}
            >
              <ProductIcon fontSize="small" />
            </Avatar>
            <Box>
              <Typography variant="subtitle2" sx={{ fontFamily: DISPLAY_FONT, fontWeight: 800, color: '#0f172a' }}>
                {product.name}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="caption" sx={{ fontFamily: MONO_FONT, color: '#475569', fontWeight: 700 }}>
                  SKU: {product.sku}
                </Typography>
                <Chip
                  label={`Qty: ${product.quantity}`}
                  size="small"
                  sx={{ height: 19, fontSize: '0.68rem', fontWeight: 800, bgcolor: '#0f172a', color: '#ffffff' }}
                />
                {product.sellerName && (
                  <Typography variant="caption" color="text.secondary">
                    Seller: {product.sellerName}
                  </Typography>
                )}
              </Stack>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip
              label={`Paid Total: ${fmtRupees(product.lineTotalRupees)}`}
              size="small"
              sx={{
                fontFamily: MONO_FONT,
                fontWeight: 800,
                fontSize: '0.74rem',
                bgcolor: '#f1f5f9',
                color: '#0f172a',
              }}
            />
            <Chip
              label={`Item Margin: ${fmtRupees(product.totalItemMarginRupees)} (${product.marginPercent}%)`}
              size="small"
              sx={{
                fontFamily: MONO_FONT,
                fontWeight: 900,
                fontSize: '0.74rem',
                bgcolor: product.totalItemMarginRupees > 0 ? '#ecfdf5' : '#fef2f2',
                color: product.totalItemMarginRupees > 0 ? '#047857' : '#b91c1c',
                border: '1px solid',
                borderColor: product.totalItemMarginRupees > 0 ? '#a7f3d0' : '#fecaca',
              }}
            />
          </Stack>
        </Box>

        {/* Detailed Price Breakdown Strip */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', lg: 'repeat(7, 1fr)' },
            gap: 1,
            p: 1.25,
            borderRadius: '6px',
            bgcolor: '#f8fafc',
            border: '1px solid #e2e8f0',
          }}
        >
          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              MRP (UNIT)
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontFamily: MONO_FONT,
                fontWeight: 700,
                color: hasDiscount ? '#64748b' : '#0f172a',
                textDecoration: hasDiscount ? 'line-through' : 'none',
              }}
            >
              {fmtRupees(product.mrpRupees)}
            </Typography>
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              DISCOUNT / SAVED
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: hasDiscount ? '#059669' : '#94a3b8' }}>
              {hasDiscount ? `-${fmtRupees(product.discountPerUnitRupees)}` : '₹0.00'}
            </Typography>
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              BASE PRICE (EXCL. GST)
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#334155' }}>
              {fmtRupees(product.baseSellingPriceRupees)}
            </Typography>
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              GST ({product.gstRate}%)
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#ea580c' }}>
              +{fmtRupees(product.gstAmountPerUnitRupees)}
            </Typography>
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              SELLING PRICE (UNIT)
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#0f172a' }}>
              {fmtRupees(product.unitApplicablePriceRupees)}
              {priceDiffersFromSelling && (
                <Typography component="span" variant="caption" sx={{ ml: 0.5, textDecoration: 'line-through', color: '#94a3b8' }}>
                  {fmtRupees(product.unitSellingPriceRupees)}
                </Typography>
              )}
            </Typography>
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#64748b', fontWeight: 700, fontSize: '0.67rem' }}>
              INWARD COST (UNIT)
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#334155' }}>
              {product.hasInwardPrice ? fmtRupees(product.inwardPriceRupees) : '₹0.00 (Unset)'}
            </Typography>
            {product.hasInwardPrice && product.quantity > 1 && (
              <Typography variant="caption" sx={{ display: 'block', fontFamily: MONO_FONT, color: '#64748b', fontSize: '0.67rem' }}>
                ×{product.quantity} = {fmtRupees(product.totalInwardCostRupees)}
              </Typography>
            )}
          </Box>

          <Box>
            <Typography variant="caption" sx={{ display: 'block', color: '#065f46', fontWeight: 800, fontSize: '0.67rem' }}>
              NET MARGIN (×{product.quantity})
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontFamily: MONO_FONT,
                fontWeight: 900,
                color: product.totalItemMarginRupees > 0 ? '#059669' : '#dc2626',
              }}
            >
              {fmtRupees(product.totalItemMarginRupees)}
            </Typography>
          </Box>
        </Box>
      </Paper>
    </Box>
  );
}

function CommissionCascadeNodeCard({
  node,
  isLast,
}: {
  node: CommissionOverviewNode;
  isLast: boolean;
}) {
  const isCredited = node.status === 'CREDITED';
  const isProjectedCredit = node.status === 'PROJECTED_CREDIT';
  const isSkipped = node.status === 'SKIPPED' || node.status === 'PROJECTED_SKIP';
  const isZeroMargin = node.status === 'ZERO_MARGIN';

  const railColor =
    isCredited || isProjectedCredit
      ? node.beneficiaryType === 'vendor'
        ? '#4f46e5'
        : '#10b981'
      : isSkipped
      ? '#f59e0b'
      : '#94a3b8';

  const cardBorderColor = isCredited
    ? node.beneficiaryType === 'vendor'
      ? '#a5b4fc'
      : '#6ee7b7'
    : isProjectedCredit
    ? '#93c5fd'
    : isSkipped
    ? '#f59e0b'
    : '#cbd5e1';

  const cardBg = isCredited
    ? '#ffffff'
    : isProjectedCredit
    ? '#f8fafc'
    : isSkipped
    ? '#fffbeb'
    : '#f8fafc';

  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch', position: 'relative' }}>
      {/* Tree Connector Rail */}
      <Box sx={{ width: { xs: 22, sm: 32 }, flexShrink: 0, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: isLast ? '50%' : 0,
            left: '50%',
            width: '2px',
            bgcolor: railColor,
            opacity: isSkipped ? 0.55 : 0.45,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            right: 0,
            height: '2px',
            borderTop: isSkipped ? `2px dashed ${railColor}` : `2px solid ${railColor}`,
            opacity: 0.7,
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 10,
            height: 10,
            borderRadius: '50%',
            bgcolor: railColor,
            border: '2px solid #ffffff',
            boxShadow: `0 0 0 2px ${isSkipped ? '#fde68a' : '#d1fae5'}`,
          }}
        />
      </Box>

      {/* Node Content Card */}
      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.75,
          p: 1.75,
          borderRadius: '8px',
          border: isSkipped ? `1.5px dashed ${cardBorderColor}` : `1px solid ${cardBorderColor}`,
          bgcolor: cardBg,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            gap: 1.5,
          }}
        >
          {/* Left: Role, Status, Beneficiary */}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.65 }}>
              <Chip
                label={node.level === 0 ? 'VENDOR BONUS' : `LEVEL ${node.level}`}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  fontFamily: MONO_FONT,
                  bgcolor:
                    node.category === 'direct_vendor'
                      ? '#4f46e5'
                      : node.category === 'direct_referrer'
                      ? '#FF7900'
                      : '#0f172a',
                  color: '#ffffff',
                }}
              />
              <Chip
                label={node.tierLabel}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  bgcolor: '#f1f5f9',
                  color: '#1e293b',
                }}
              />
              <Chip
                label={node.beneficiaryType === 'vendor' ? 'Vendor' : 'Member'}
                size="small"
                icon={node.beneficiaryType === 'vendor' ? <VendorIcon sx={{ fontSize: '12px !important' }} /> : undefined}
                sx={{
                  height: 20,
                  fontSize: '0.67rem',
                  fontWeight: 700,
                  bgcolor: node.beneficiaryType === 'vendor' ? '#eef2ff' : '#ecfdf5',
                  color: node.beneficiaryType === 'vendor' ? '#3730a3' : '#065f46',
                }}
              />

              {/* Status Badge */}
              {isCredited && (
                <Chip
                  icon={<CreditedIcon sx={{ fontSize: '13px !important' }} />}
                  label="CREDITED"
                  size="small"
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 900, bgcolor: '#dcfce7', color: '#15803d' }}
                />
              )}
              {isProjectedCredit && (
                <Chip
                  icon={<PendingIcon sx={{ fontSize: '13px !important' }} />}
                  label="ELIGIBLE ON PAYMENT"
                  size="small"
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 800, bgcolor: '#dbeafe', color: '#1d4ed8' }}
                />
              )}
              {isSkipped && (
                <Chip
                  icon={<SkipIcon sx={{ fontSize: '13px !important', color: '#b45309 !important' }} />}
                  label={node.status === 'SKIPPED' ? 'SKIPPED · LEVEL MISMATCH' : 'WILL SKIP · LEVEL MISMATCH'}
                  size="small"
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 900, bgcolor: '#fef3c7', color: '#b45309', border: '1px solid #fcd34d' }}
                />
              )}
              {isZeroMargin && (
                <Chip
                  label="ZERO MARGIN"
                  size="small"
                  sx={{ height: 20, fontSize: '0.67rem', fontWeight: 800, bgcolor: '#f1f5f9', color: '#64748b' }}
                />
              )}
            </Stack>

            <Typography variant="subtitle2" sx={{ fontFamily: DISPLAY_FONT, fontWeight: 800, color: '#0f172a' }}>
              {node.beneficiaryName}{' '}
              <Typography component="span" variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#475569' }}>
                ({node.beneficiaryId})
              </Typography>
            </Typography>

            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.25 }}>
              {node.mobileNumber && (
                <Typography variant="caption" sx={{ fontFamily: MONO_FONT, color: '#475569', fontSize: '0.72rem' }}>
                  {node.mobileNumber}
                </Typography>
              )}
              {node.email && (
                <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.72rem' }}>
                  {node.email}
                </Typography>
              )}
            </Stack>

            {/* Why Credited or Skipped Explanation */}
            <Box
              sx={{
                mt: 0.85,
                px: 1.1,
                py: 0.65,
                borderRadius: '6px',
                bgcolor: isSkipped ? '#fef3c7' : isCredited ? '#ecfdf5' : '#f1f5f9',
                border: '1px solid',
                borderColor: isSkipped ? '#fde68a' : isCredited ? '#a7f3d0' : '#e2e8f0',
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  color: isSkipped ? '#92400e' : isCredited ? '#065f46' : '#334155',
                  display: 'block',
                  fontSize: '0.74rem',
                }}
              >
                {node.reason}
              </Typography>
            </Box>
          </Box>

          {/* Right: Rate, Amount, and Level Verification Box */}
          <Stack
            spacing={0.75}
            alignItems={{ xs: 'flex-start', md: 'flex-end' }}
            sx={{ minWidth: { xs: '100%', md: 245 } }}
          >
            <Box
              sx={{
                width: { xs: '100%', md: 'auto' },
                px: 1.5,
                py: 1,
                borderRadius: '6px',
                bgcolor: isSkipped ? '#ffffff' : isCredited ? '#ecfdf5' : '#f8fafc',
                border: '1px solid',
                borderColor: isSkipped ? '#fcd34d' : isCredited ? '#10b981' : '#cbd5e1',
                textAlign: { xs: 'left', md: 'right' },
              }}
            >
              <Typography
                variant="caption"
                sx={{ display: 'block', fontWeight: 800, color: '#64748b', fontSize: '0.67rem', letterSpacing: '0.04em' }}
              >
                {isSkipped
                  ? `SKIPPED RATE: ${node.rate}% (FORFEITED)`
                  : `COMMISSION RATE: ${node.rate}% OF MARGIN`}
              </Typography>
              <Typography
                variant="h6"
                sx={{
                  fontFamily: MONO_FONT,
                  fontWeight: 900,
                  fontSize: '1.05rem',
                  color: isCredited ? '#047857' : isProjectedCredit ? '#1d4ed8' : isSkipped ? '#b45309' : '#64748b',
                }}
              >
                {isSkipped ? (
                  <>
                    ₹0.00 paid{' '}
                    <Typography
                      component="span"
                      variant="caption"
                      sx={{ fontFamily: MONO_FONT, textDecoration: 'line-through', color: '#92400e', fontWeight: 700 }}
                    >
                      ({fmtRupees(node.potentialAmount)} skipped)
                    </Typography>
                  </>
                ) : (
                  fmtRupees(node.amount)
                )}
              </Typography>
            </Box>

            {/* Level Match Comparison Badge for Level 2..20 */}
            {node.requiredLevel !== null && (
              <Chip
                size="small"
                label={
                  node.levelMatched
                    ? `Member Level ${node.userLevel ?? '?'} == Required Level ${node.requiredLevel} ✓`
                    : `Member Level ${node.userLevel ?? 0} ≠ Required Level ${node.requiredLevel} ✕`
                }
                sx={{
                  height: 22,
                  fontFamily: MONO_FONT,
                  fontSize: '0.69rem',
                  fontWeight: 800,
                  bgcolor: node.levelMatched ? '#d1fae5' : '#fee2e2',
                  color: node.levelMatched ? '#065f46' : '#b91c1c',
                }}
              />
            )}

            {node.commissionId && (
              <Typography variant="caption" sx={{ fontFamily: MONO_FONT, color: '#64748b', fontSize: '0.68rem' }}>
                Ledger ID: {node.commissionId}
              </Typography>
            )}
          </Stack>
        </Box>
      </Paper>
    </Box>
  );
}

export default function CommissionTreeView({ orderId }: CommissionTreeViewProps) {
  const queryClient = useQueryClient();
  const [cascadeFilter, setCascadeFilter] = useState<'all' | 'credited' | 'skipped'>('all');

  const { data, isLoading, isError, error, refetch } = useQuery<CommissionOverviewTreeResponse>({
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
      <Box sx={{ py: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5 }}>
        <CircularProgress size={22} sx={{ color: '#FF7900' }} />
        <Typography variant="body2" color="text.secondary" fontWeight={600}>
          Loading product pricing waterfall & commission distribution tree...
        </Typography>
      </Box>
    );
  }

  if (isError || !data) {
    return (
      <Alert
        severity="error"
        action={
          <Button size="small" startIcon={<RefreshIcon />} onClick={() => refetch()}>
            Retry
          </Button>
        }
        sx={{ my: 1 }}
      >
        {(error as any)?.response?.data?.error?.message || 'Failed to load commission breakdown tree for this order.'}
      </Alert>
    );
  }

  const { order, customer, products, marginSummary, nodes } = data;
  const creditedNodesCount = nodes.filter((n) => n.status === 'CREDITED' || n.status === 'PROJECTED_CREDIT').length;
  const skippedNodesCount = nodes.filter((n) => n.status === 'SKIPPED' || n.status === 'PROJECTED_SKIP').length;

  const filteredNodes = nodes.filter((n) => {
    if (cascadeFilter === 'credited') return n.status === 'CREDITED' || n.status === 'PROJECTED_CREDIT';
    if (cascadeFilter === 'skipped') return n.status === 'SKIPPED' || n.status === 'PROJECTED_SKIP';
    return true;
  });

  const creditedPct =
    marginSummary.marginRupees > 0
      ? Math.min(100, (marginSummary.totalCreditedRupees / marginSummary.marginRupees) * 100)
      : 0;
  const skippedPct =
    marginSummary.marginRupees > 0
      ? Math.min(100 - creditedPct, (marginSummary.totalSkippedRupees / marginSummary.marginRupees) * 100)
      : 0;

  return (
    <Box
      sx={{
        p: { xs: 1.5, md: 2.5 },
        bgcolor: '#f8fafc',
        borderTop: '1px solid #e2e8f0',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      {/* SECTION 1: PURCHASED PRODUCTS & SELLING PRICE WATERFALL */}
      <Box sx={{ mb: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip
              icon={<ProductIcon sx={{ fontSize: '14px !important' }} />}
              label={`STEP 1 · PURCHASED PRODUCTS & PRICE BREAKDOWN (${products.length} ITEM${products.length === 1 ? '' : 'S'})`}
              size="small"
              sx={{
                fontWeight: 900,
                fontSize: '0.7rem',
                letterSpacing: '0.03em',
                bgcolor: '#fff7ed',
                color: '#c2410c',
                border: '1px solid #fed7aa',
              }}
            />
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
              Distribute Commission Now
            </Button>
          )}
        </Stack>

        <Box sx={{ pl: { xs: 0.5, sm: 1 } }}>
          {products.map((prod, idx) => (
            <ProductWaterfallCard
              key={`${prod.productId}-${prod.sku}-${idx}`}
              product={prod}
              isLast={idx === products.length - 1}
            />
          ))}
        </Box>
      </Box>

      {/* SECTION 2: ORDER FINANCIAL & COMMISSIONABLE MARGIN POOL HUB */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          mb: 2.5,
          borderRadius: '8px',
          border: '2px solid #0f172a',
          bgcolor: '#ffffff',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '1.2fr 1fr' },
            gap: 2,
            alignItems: 'center',
          }}
        >
          {/* Order & Buyer Pricing Summary */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.75 }}>
              <Chip
                icon={<PoolIcon sx={{ fontSize: '14px !important', color: '#ffffff !important' }} />}
                label="STEP 2 · ORDER MARGIN POOL"
                size="small"
                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 900, bgcolor: '#0f172a', color: '#ffffff' }}
              />
              <Chip
                label={order.orderNumber}
                size="small"
                sx={{ height: 22, fontFamily: MONO_FONT, fontWeight: 800, fontSize: '0.72rem', bgcolor: '#f1f5f9', color: '#0f172a' }}
              />
              <Chip
                icon={order.commissionProcessed ? <VerifiedIcon sx={{ fontSize: '13px !important' }} /> : undefined}
                label={
                  order.commissionProcessed
                    ? 'Commission Settled'
                    : order.paymentStatus === 'paid'
                    ? 'Paid · Pending Trigger'
                    : `Payment ${order.paymentStatus.toUpperCase()} (Projected Tree)`
                }
                size="small"
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  bgcolor: order.commissionProcessed ? '#dcfce7' : '#fef3c7',
                  color: order.commissionProcessed ? '#15803d' : '#b45309',
                }}
              />
            </Stack>

            <Typography variant="body2" fontWeight={700} color="#0f172a">
              Buyer: {customer.name}{' '}
              <Typography component="span" variant="caption" sx={{ fontFamily: MONO_FONT, color: '#475569' }}>
                ({customer.customerId})
              </Typography>
              {customer.mobileNumber ? ` · ${customer.mobileNumber}` : ''}
            </Typography>

            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
              <Typography variant="caption" sx={{ color: '#475569', fontFamily: MONO_FONT }}>
                Subtotal: <strong>{fmtRupees(order.pricing.subtotalRupees)}</strong>
              </Typography>
              {order.pricing.couponDiscountRupees > 0 && (
                <Typography variant="caption" sx={{ color: '#059669', fontFamily: MONO_FONT }}>
                  Coupon: <strong>-{fmtRupees(order.pricing.couponDiscountRupees)}</strong>
                </Typography>
              )}
              <Typography variant="caption" sx={{ color: '#475569', fontFamily: MONO_FONT }}>
                Shipping: <strong>{fmtRupees(order.pricing.shippingChargeRupees)}</strong>
              </Typography>
              <Typography variant="caption" sx={{ color: '#0f172a', fontFamily: MONO_FONT }}>
                Grand Total Paid: <strong>{fmtRupees(order.pricing.grandTotalRupees)}</strong> ({order.paymentMethod})
              </Typography>
            </Stack>
          </Box>

          {/* Margin Split Visual Bar */}
          <Box
            sx={{
              p: 1.5,
              borderRadius: '6px',
              bgcolor: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.75, flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="caption" fontWeight={800} color="#475569">
                NET COMMISSIONABLE MARGIN
              </Typography>
              <Typography variant="h6" sx={{ fontFamily: MONO_FONT, fontWeight: 900, color: '#0f172a' }}>
                {fmtRupees(marginSummary.marginRupees)}
              </Typography>
            </Box>

            {/* Stacked Visual Distribution Bar */}
            <Box
              sx={{
                height: 10,
                width: '100%',
                borderRadius: '999px',
                overflow: 'hidden',
                display: 'flex',
                bgcolor: '#e2e8f0',
                mb: 1,
              }}
            >
              <Tooltip title={`Credited: ${fmtRupees(marginSummary.totalCreditedRupees)}`}>
                <Box sx={{ width: `${creditedPct}%`, bgcolor: '#10b981', transition: 'width 0.3s ease' }} />
              </Tooltip>
              <Tooltip title={`Skipped (Level Mismatch): ${fmtRupees(marginSummary.totalSkippedRupees)}`}>
                <Box sx={{ width: `${skippedPct}%`, bgcolor: '#f59e0b', transition: 'width 0.3s ease' }} />
              </Tooltip>
            </Box>

            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
              <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#047857' }}>
                ● Credited: {fmtRupees(marginSummary.totalCreditedRupees)} ({marginSummary.creditedCount})
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#b45309' }}>
                ● Skipped: {fmtRupees(marginSummary.totalSkippedRupees)} ({marginSummary.skippedCount})
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#475569' }}>
                ● Platform Retained: {fmtRupees(marginSummary.platformRetainedRupees)}
              </Typography>
            </Stack>
          </Box>
        </Box>
      </Paper>

      {/* SECTION 3: COMMISSION DISTRIBUTION TREE (DIRECT + UPLINE CREDITED & SKIPPED) */}
      <Box>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', sm: 'center' },
            flexDirection: { xs: 'column', sm: 'row' },
            gap: 1.5,
            mb: 1,
          }}
        >
          <Chip
            label={`STEP 3 · COMMISSION CASCADE TREE (${nodes.length} UPLINE SLOTS TRACED)`}
            size="small"
            sx={{
              fontWeight: 900,
              fontSize: '0.7rem',
              letterSpacing: '0.03em',
              bgcolor: '#ecfdf5',
              color: '#065f46',
              border: '1px solid #a7f3d0',
            }}
          />

          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            <Chip
              clickable
              label={`All Slots (${nodes.length})`}
              size="small"
              onClick={() => setCascadeFilter('all')}
              sx={{
                fontWeight: 800,
                fontSize: '0.72rem',
                bgcolor: cascadeFilter === 'all' ? '#0f172a' : '#ffffff',
                color: cascadeFilter === 'all' ? '#ffffff' : '#334155',
                border: '1px solid #cbd5e1',
              }}
            />
            <Chip
              clickable
              label={`Credited (${creditedNodesCount})`}
              size="small"
              onClick={() => setCascadeFilter('credited')}
              sx={{
                fontWeight: 800,
                fontSize: '0.72rem',
                bgcolor: cascadeFilter === 'credited' ? '#059669' : '#ecfdf5',
                color: cascadeFilter === 'credited' ? '#ffffff' : '#065f46',
                border: '1px solid #a7f3d0',
              }}
            />
            <Chip
              clickable
              label={`Skipped · Level Mismatch (${skippedNodesCount})`}
              size="small"
              onClick={() => setCascadeFilter('skipped')}
              sx={{
                fontWeight: 800,
                fontSize: '0.72rem',
                bgcolor: cascadeFilter === 'skipped' ? '#d97706' : '#fffbeb',
                color: cascadeFilter === 'skipped' ? '#ffffff' : '#92400e',
                border: '1px solid #fcd34d',
              }}
            />
          </Stack>
        </Box>

        {filteredNodes.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              p: 2.5,
              borderRadius: '8px',
              border: '1px dashed #cbd5e1',
              bgcolor: '#ffffff',
              textAlign: 'center',
            }}
          >
            <Typography variant="body2" color="text.secondary" fontWeight={600}>
              {nodes.length === 0
                ? 'No direct sponsor, vendor, or upline referral chain attached to this order.'
                : 'No commission slots match the selected filter.'}
            </Typography>
          </Paper>
        ) : (
          <Box sx={{ pl: { xs: 0.5, sm: 1 } }}>
            {filteredNodes.map((node, idx) => (
              <CommissionCascadeNodeCard
                key={node.slotKey}
                node={node}
                isLast={idx === filteredNodes.length - 1}
              />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
}
