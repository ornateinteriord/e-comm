import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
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
  AccountTree as TreeIcon,
  ArrowForward as ArrowForwardIcon,
  CallSplit as SplitIcon,
  CheckCircle as CheckIcon,
  PersonAdd as PersonAddIcon,
  Refresh as RefreshIcon,
  Storefront as VendorIcon,
  TrendingUp as TrendingUpIcon,
  VerifiedUser as VerifiedIcon,
  WarningAmber as CapIcon,
} from '@mui/icons-material';
import api from '../../api/client';
import type { MemberRewardTreeNode, MemberRewardTreeResponse } from '@ornate/types';

interface LevelTokenTreeViewProps {
  memberId: string;
}

const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const DISPLAY_FONT = '"Plus Jakarta Sans", "Inter", sans-serif';

function DeltaStepperPill({
  label,
  before,
  after,
  delta,
  accent,
  disabledNote,
}: {
  label: string;
  before: number | null;
  after: number | null;
  delta: number;
  accent: 'emerald' | 'indigo';
  disabledNote?: string;
}) {
  if (before === null || after === null) {
    return (
      <Box
        sx={{
          px: 1.25,
          py: 0.75,
          borderRadius: '6px',
          border: '1px dashed #cbd5e1',
          bgcolor: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b', fontSize: '0.7rem', letterSpacing: '0.04em' }}>
          {label}
        </Typography>
        <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b', fontSize: '0.72rem' }}>
          {disabledNote || 'Unchanged'}
        </Typography>
      </Box>
    );
  }

  const palette =
    accent === 'emerald'
      ? {
          bg: '#ecfdf5',
          border: '#a7f3d0',
          labelColor: '#065f46',
          deltaBg: '#059669',
          afterColor: '#047857',
        }
      : {
          bg: '#eef2ff',
          border: '#c7d2fe',
          labelColor: '#3730a3',
          deltaBg: '#4f46e5',
          afterColor: '#3730a3',
        };

  return (
    <Box
      sx={{
        px: 1.25,
        py: 0.75,
        borderRadius: '6px',
        border: `1px solid ${palette.border}`,
        bgcolor: palette.bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        flexWrap: 'wrap',
      }}
    >
      <Typography
        variant="caption"
        sx={{
          fontWeight: 800,
          color: palette.labelColor,
          fontSize: '0.68rem',
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
        }}
      >
        {label}
      </Typography>
      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ fontVariantNumeric: 'tabular-nums' }}>
        <Box
          component="span"
          sx={{
            px: 0.85,
            py: 0.2,
            borderRadius: '4px',
            bgcolor: '#ffffff',
            border: '1px solid #cbd5e1',
            fontFamily: MONO_FONT,
            fontSize: '0.75rem',
            fontWeight: 700,
            color: '#475569',
          }}
        >
          Prev {before}
        </Box>
        <Box
          component="span"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.35,
            px: 0.85,
            py: 0.2,
            borderRadius: '999px',
            bgcolor: delta > 0 ? palette.deltaBg : '#64748b',
            color: '#ffffff',
            fontFamily: MONO_FONT,
            fontSize: '0.72rem',
            fontWeight: 800,
          }}
        >
          {delta > 0 ? `+${delta}` : '0'}
          <ArrowForwardIcon sx={{ fontSize: 12 }} />
        </Box>
        <Box
          component="span"
          sx={{
            px: 0.9,
            py: 0.2,
            borderRadius: '4px',
            bgcolor: '#ffffff',
            border: `1.5px solid ${palette.deltaBg}`,
            fontFamily: MONO_FONT,
            fontSize: '0.78rem',
            fontWeight: 900,
            color: palette.afterColor,
          }}
        >
          {after}
        </Box>
      </Stack>
    </Box>
  );
}

function TreeChainNodeCard({
  node,
  isLast,
  accent,
}: {
  node: MemberRewardTreeNode;
  isLast: boolean;
  accent: 'emerald' | 'indigo';
}) {
  const isVendor = node.entityType === 'vendor';
  const railColor = accent === 'emerald' ? '#10b981' : '#6366f1';
  const badgeBg = accent === 'emerald' ? '#d1fae5' : '#e0e7ff';
  const badgeInk = accent === 'emerald' ? '#065f46' : '#3730a3';

  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch', position: 'relative' }}>
      {/* Vertical Trunk + Horizontal Elbow Tree Connector */}
      <Box
        sx={{
          width: { xs: 24, sm: 34 },
          flexShrink: 0,
          position: 'relative',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {/* Top half vertical line */}
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: isLast ? '50%' : 0,
            left: '50%',
            width: '2px',
            bgcolor: railColor,
            opacity: 0.45,
          }}
        />
        {/* Horizontal branch to card */}
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            right: 0,
            height: '2px',
            bgcolor: railColor,
            opacity: 0.55,
          }}
        />
        {/* Junction Dot */}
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
            boxShadow: `0 0 0 2px ${badgeBg}`,
            zIndex: 1,
          }}
        />
      </Box>

      {/* Node Card */}
      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.85,
          p: 1.75,
          borderRadius: '8px',
          border: '1px solid',
          borderColor: accent === 'emerald' ? '#a7f3d0' : '#c7d2fe',
          bgcolor: '#ffffff',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', lg: 'center' },
            flexDirection: { xs: 'column', lg: 'row' },
            gap: 1.5,
          }}
        >
          {/* Left Identity Block */}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.6 }}>
              <Chip
                label={`Step #${node.stepOrder}`}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  fontFamily: MONO_FONT,
                  bgcolor: '#0f172a',
                  color: '#ffffff',
                }}
              />
              <Chip
                label={node.relation}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  bgcolor: badgeBg,
                  color: badgeInk,
                }}
              />
              <Chip
                label={isVendor ? `Vendor Code: ${node.displayCode}` : `Member ID: ${node.displayCode}`}
                size="small"
                sx={{
                  height: 20,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  fontFamily: MONO_FONT,
                  bgcolor: '#f1f5f9',
                  color: '#334155',
                }}
              />
            </Stack>

            <Typography
              variant="subtitle2"
              sx={{ fontFamily: DISPLAY_FONT, fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}
            >
              {node.name}
              {node.firmName && node.firmName !== node.name ? (
                <Typography component="span" variant="caption" sx={{ ml: 1, color: '#64748b', fontWeight: 600 }}>
                  ({node.firmName})
                </Typography>
              ) : null}
            </Typography>

            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.35 }}>
              {node.mobileNumber && (
                <Typography variant="caption" sx={{ color: '#475569', fontFamily: MONO_FONT, fontSize: '0.73rem' }}>
                  Mobile: {node.mobileNumber}
                </Typography>
              )}
              {node.email && (
                <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.73rem' }}>
                  {node.email}
                </Typography>
              )}
            </Stack>
          </Box>

          {/* Right Delta Stepper Block */}
          <Stack spacing={0.75} sx={{ minWidth: { xs: '100%', lg: 315 } }}>
            {!isVendor ? (
              <>
                <DeltaStepperPill
                  label="Level"
                  before={node.levelBefore}
                  after={node.levelAfter}
                  delta={node.levelDelta}
                  accent="emerald"
                />
                <DeltaStepperPill
                  label="Token"
                  before={node.tokenBefore}
                  after={node.tokenAfter}
                  delta={node.tokenDelta}
                  accent="emerald"
                />
              </>
            ) : (
              <>
                <DeltaStepperPill
                  label="Token"
                  before={node.tokenBefore}
                  after={node.tokenAfter}
                  delta={node.tokenDelta}
                  accent="indigo"
                />
                <DeltaStepperPill
                  label="Level"
                  before={null}
                  after={null}
                  delta={0}
                  accent="indigo"
                  disabledNote="Vendor (Token Only · No Level Increase)"
                />
              </>
            )}
          </Stack>
        </Box>

        {/* Live DB state footer if changed after this signup or legacy note */}
        {(node.reconstructionNote ||
          (node.liveToken !== undefined && node.liveToken !== node.tokenAfter) ||
          (node.liveLevel !== null && node.liveLevel !== node.levelAfter)) && (
          <Box
            sx={{
              mt: 1,
              pt: 0.85,
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.72rem' }}>
              {node.reconstructionNote || 'Additional referrals occurred after this registration'}
            </Typography>
            <Typography
              variant="caption"
              sx={{ fontFamily: MONO_FONT, fontWeight: 700, color: '#334155', fontSize: '0.72rem' }}
            >
              Live Now:{' '}
              {!isVendor ? `Level ${node.liveLevel ?? 0} · ` : ''}
              {node.liveToken} Token{node.liveToken === 1 ? '' : 's'}
            </Typography>
          </Box>
        )}
      </Paper>
    </Box>
  );
}

export default function LevelTokenTreeView({ memberId }: LevelTokenTreeViewProps) {
  const { data, isLoading, isError, error, refetch } = useQuery<MemberRewardTreeResponse>({
    queryKey: ['admin-member-reward-tree', memberId],
    queryFn: async () => {
      const resp = await api.get(`/admin/customers/members-overview/${encodeURIComponent(memberId)}/tree`);
      return resp.data.data;
    },
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <Box sx={{ py: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5 }}>
        <CircularProgress size={22} sx={{ color: '#FF7900' }} />
        <Typography variant="body2" color="text.secondary" fontWeight={600}>
          Tracing customer & vendor propagation tree...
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
        {(error as any)?.response?.data?.error?.message || 'Unable to load referral propagation tree for this member.'}
      </Alert>
    );
  }

  const { member, referrer, vendor, customerSteps, vendorSteps, cappedNodes, downlineReferrals } = data;
  const maxCap = data.maxCap || 20;
  const custCount = customerSteps.length;
  const vendCount = vendorSteps.length;

  return (
    <Box
      sx={{
        p: { xs: 1.5, md: 2.5 },
        bgcolor: '#f8fafc',
        borderTop: '1px solid #e2e8f0',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      {/* Top Diagnostic Bar + 20-Token Budget Rail */}
      <Paper
        elevation={0}
        sx={{
          p: 1.75,
          mb: 2,
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
          bgcolor: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', lg: 'center' },
          flexDirection: { xs: 'column', lg: 'row' },
          gap: 2,
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
          <Box
            sx={{
              p: 0.9,
              borderRadius: '6px',
              bgcolor: '#fff7ed',
              border: '1px solid #fed7aa',
              color: '#ea580c',
              display: 'flex',
            }}
          >
            <TreeIcon fontSize="small" />
          </Box>
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="subtitle2" sx={{ fontFamily: DISPLAY_FONT, fontWeight: 800, color: '#0f172a' }}>
                Level & Token Propagation Tree
              </Typography>
              <Tooltip
                title={
                  data.snapshotMode === 'recorded'
                    ? 'Exact immutable before/after snapshot recorded at signup'
                    : 'Reconstructed from referral hierarchy and subsequent downline signups'
                }
              >
                <Chip
                  icon={<VerifiedIcon sx={{ fontSize: '13px !important' }} />}
                  label={data.snapshotMode === 'recorded' ? 'Recorded Snapshot' : 'Graph Reconstructed'}
                  size="small"
                  sx={{
                    height: 20,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    bgcolor: data.snapshotMode === 'recorded' ? '#dcfce7' : '#e0f2fe',
                    color: data.snapshotMode === 'recorded' ? '#15803d' : '#0369a1',
                  }}
                />
              </Tooltip>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {data.stoppedReason}
            </Typography>
          </Box>
        </Stack>

        {/* 20-Token Segmented Gauge */}
        <Box sx={{ minWidth: { xs: '100%', lg: 360 } }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.6 }}>
            <Typography variant="caption" fontWeight={800} color="#334155">
              20-Token Distribution Cap
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#0f172a' }}>
              {data.totalTokensDistributed} / {maxCap} Tokens ({custCount} Members · {vendCount} Vendors)
            </Typography>
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${maxCap}, 1fr)`, gap: '3px' }}>
            {Array.from({ length: maxCap }).map((_, idx) => {
              const isCustomerSlot = idx < custCount;
              const isVendorSlot = idx >= custCount && idx < custCount + vendCount;
              return (
                <Tooltip
                  key={idx}
                  title={
                    isCustomerSlot
                      ? `Token ${idx + 1}: Member (Level +1 & Token +1)`
                      : isVendorSlot
                      ? `Token ${idx + 1}: Vendor (Token +1 only)`
                      : `Slot ${idx + 1}: Unused`
                  }
                >
                  <Box
                    sx={{
                      height: 8,
                      borderRadius: '2px',
                      bgcolor: isCustomerSlot ? '#10b981' : isVendorSlot ? '#6366f1' : '#e2e8f0',
                      transition: 'transform 0.15s ease',
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
        </Box>
      </Paper>

      {/* ROOT ORIGIN NODE: Newly Registered Member + Who Referred + Attributed Vendor */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          borderRadius: '8px',
          border: '2px solid #FF7900',
          bgcolor: '#ffffff',
          boxShadow: '0 4px 14px rgba(255, 121, 0, 0.08)',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '1.2fr 1fr 1fr' },
            gap: 2,
          }}
        >
          {/* Member Identity */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
              <Chip
                icon={<PersonAddIcon sx={{ fontSize: '14px !important', color: '#ffffff !important' }} />}
                label="ORIGIN · JOINING MEMBER"
                size="small"
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  bgcolor: '#FF7900',
                  color: '#ffffff',
                }}
              />
              <Chip
                label={`ID: ${member.customerId}`}
                size="small"
                sx={{ height: 22, fontFamily: MONO_FONT, fontWeight: 800, fontSize: '0.72rem', bgcolor: '#0f172a', color: '#ffffff' }}
              />
            </Stack>

            <Typography variant="h6" sx={{ fontFamily: DISPLAY_FONT, fontWeight: 900, color: '#0f172a', fontSize: '1.05rem' }}>
              {member.name}
            </Typography>
            <Typography variant="caption" sx={{ display: 'block', color: '#475569', fontFamily: MONO_FONT }}>
              User ID: {member.userId}
            </Typography>
            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
              <Typography variant="caption" sx={{ color: '#334155', fontWeight: 600 }}>
                {member.mobileNumber || 'No mobile'}
              </Typography>
              <Typography variant="caption" sx={{ color: '#64748b' }}>
                {member.email}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
              <Chip
                label={`On Join: Lvl 0 · 0 Tokens`}
                size="small"
                sx={{ height: 21, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#f1f5f9', color: '#475569' }}
              />
              <Chip
                icon={<TrendingUpIcon sx={{ fontSize: '13px !important' }} />}
                label={`Live Now: Lvl ${member.level} · ${member.token} Tokens`}
                size="small"
                sx={{ height: 21, fontSize: '0.7rem', fontWeight: 800, bgcolor: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa' }}
              />
            </Stack>
          </Box>

          {/* Direct Referrer Card */}
          <Box
            sx={{
              p: 1.5,
              borderRadius: '6px',
              bgcolor: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <Typography
              variant="caption"
              sx={{ display: 'block', fontWeight: 800, color: '#64748b', letterSpacing: '0.05em', textTransform: 'uppercase', mb: 0.5 }}
            >
              Referred By (Direct Sponsor)
            </Typography>
            {referrer ? (
              <>
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.4 }} flexWrap="wrap" useFlexGap>
                  <Chip
                    label={referrer.type === 'vendor' ? 'Vendor Referrer' : 'Member Referrer'}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '0.67rem',
                      fontWeight: 800,
                      bgcolor: referrer.type === 'vendor' ? '#e0e7ff' : '#d1fae5',
                      color: referrer.type === 'vendor' ? '#3730a3' : '#065f46',
                    }}
                  />
                  <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#0f172a' }}>
                    {referrer.code}
                  </Typography>
                </Stack>
                <Typography variant="body2" fontWeight={800} color="#0f172a">
                  {referrer.name}
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', color: '#64748b' }}>
                  {referrer.mobileNumber || referrer.email || 'Contact not listed'}
                </Typography>
                {referrer.liveToken !== null && (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.4, fontFamily: MONO_FONT, fontWeight: 700, color: '#334155' }}>
                    Live: {referrer.type === 'customer' ? `Lvl ${referrer.liveLevel ?? 0} · ` : ''}{referrer.liveToken} Tokens
                  </Typography>
                )}
              </>
            ) : (
              <Typography variant="caption" color="text.secondary">
                No direct referrer code attached
              </Typography>
            )}
          </Box>

          {/* Attributed Vendor Card */}
          <Box
            sx={{
              p: 1.5,
              borderRadius: '6px',
              bgcolor: '#eef2ff',
              border: '1px solid #c7d2fe',
            }}
          >
            <Typography
              variant="caption"
              sx={{ display: 'block', fontWeight: 800, color: '#4338ca', letterSpacing: '0.05em', textTransform: 'uppercase', mb: 0.5 }}
            >
              Attributed Vendor Details
            </Typography>
            {vendor ? (
              <>
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.4 }} flexWrap="wrap" useFlexGap>
                  <VendorIcon sx={{ fontSize: 15, color: '#4f46e5' }} />
                  <Typography variant="caption" sx={{ fontFamily: MONO_FONT, fontWeight: 800, color: '#312e81' }}>
                    {vendor.vendorId}
                  </Typography>
                </Stack>
                <Typography variant="body2" fontWeight={800} color="#1e1b4b">
                  {vendor.vendorName}
                </Typography>
                {vendor.firmName && vendor.firmName !== vendor.vendorName && (
                  <Typography variant="caption" sx={{ display: 'block', color: '#4338ca', fontWeight: 600 }}>
                    {vendor.firmName}
                  </Typography>
                )}
                <Typography variant="caption" sx={{ display: 'block', color: '#4338ca' }}>
                  {vendor.mobileNumber || vendor.email || 'Vendor contact in e-cash'}
                </Typography>
                {vendor.liveToken !== null && (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.4, fontFamily: MONO_FONT, fontWeight: 800, color: '#312e81' }}>
                    Live Vendor Tokens: {vendor.liveToken} (Level unchanged)
                  </Typography>
                )}
              </>
            ) : (
              <Typography variant="caption" sx={{ color: '#4338ca' }}>
                No vendor mapped in referral chain
              </Typography>
            )}
          </Box>
        </Box>
      </Paper>

      {/* PHASE 1: CUSTOMER UPLINE TREE (Level +1 & Token +1) */}
      <Box sx={{ mt: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, pl: 1 }}>
          <Box sx={{ width: 2, height: 18, bgcolor: '#10b981' }} />
          <Chip
            icon={<CheckIcon sx={{ fontSize: '14px !important' }} />}
            label={`PHASE 1 · MEMBERS WHO GOT LEVEL +1 & TOKEN +1 (${customerSteps.length})`}
            size="small"
            sx={{
              fontWeight: 900,
              fontSize: '0.7rem',
              letterSpacing: '0.03em',
              bgcolor: '#d1fae5',
              color: '#065f46',
              border: '1px solid #6ee7b7',
            }}
          />
        </Box>

        {customerSteps.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              ml: { xs: 1.5, sm: 2.5 },
              p: 1.75,
              borderRadius: '8px',
              border: '1px dashed #cbd5e1',
              bgcolor: '#ffffff',
            }}
          >
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              {member.referralType === 'vendor'
                ? 'Directly referred by a Vendor — skipped Phase 1 and routed straight to Vendor Token Hierarchy below.'
                : 'No upstream customer referrers received Level/Token increments for this signup.'}
            </Typography>
          </Paper>
        ) : (
          <Box sx={{ pl: { xs: 0.5, sm: 1 } }}>
            {customerSteps.map((step, idx) => (
              <TreeChainNodeCard
                key={`${step.entityId}-${step.stepOrder}`}
                node={step}
                isLast={idx === customerSteps.length - 1}
                accent="emerald"
              />
            ))}
          </Box>
        )}
      </Box>

      {/* HAND-OFF CONNECTOR BETWEEN MEMBERS AND VENDORS */}
      {vendorSteps.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, my: 1.5, pl: 2 }}>
          <SplitIcon sx={{ fontSize: 18, color: '#4f46e5' }} />
          <Typography variant="caption" sx={{ fontWeight: 800, color: '#4338ca', letterSpacing: '0.03em' }}>
            {customerSteps.length > 0
              ? `After ${customerSteps.length} Member hop(s) -> Remaining token budget flows to Vendor Hierarchy (Token +1 only)`
              : 'Direct Vendor Referral -> Token +1 flows through Vendor Introducer Hierarchy'}
          </Typography>
        </Box>
      )}

      {/* PHASE 2: VENDOR HIERARCHY TREE (Token +1 Only, No Level Increase) */}
      <Box sx={{ mt: vendorSteps.length > 0 ? 0.5 : 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, pl: 1 }}>
          <Box sx={{ width: 2, height: 18, bgcolor: '#6366f1' }} />
          <Chip
            icon={<VendorIcon sx={{ fontSize: '14px !important' }} />}
            label={`PHASE 2 · VENDORS WHO GOT TOKEN +1 AFTER MEMBERS (${vendorSteps.length})`}
            size="small"
            sx={{
              fontWeight: 900,
              fontSize: '0.7rem',
              letterSpacing: '0.03em',
              bgcolor: '#e0e7ff',
              color: '#3730a3',
              border: '1px solid #a5b4fc',
            }}
          />
        </Box>

        {vendorSteps.length === 0 ? (
          <Paper
            elevation={0}
            sx={{
              ml: { xs: 1.5, sm: 2.5 },
              p: 1.75,
              borderRadius: '8px',
              border: '1px dashed #c7d2fe',
              bgcolor: '#ffffff',
            }}
          >
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              {data.cappedAtMax
                ? `20-token maximum cap was exhausted during Phase 1 (${customerSteps.length} customer hops), so no vendor tokens remained.`
                : 'No upstream vendors in e-cash vendor_tbl received a token for this member.'}
            </Typography>
          </Paper>
        ) : (
          <Box sx={{ pl: { xs: 0.5, sm: 1 } }}>
            {vendorSteps.map((step, idx) => (
              <TreeChainNodeCard
                key={`${step.entityId}-${step.stepOrder}`}
                node={step}
                isLast={idx === vendorSteps.length - 1}
                accent="indigo"
              />
            ))}
          </Box>
        )}
      </Box>

      {/* Capped Nodes Warning (if 20-token ceiling truncated further uplines) */}
      {cappedNodes.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            mt: 2,
            p: 1.5,
            borderRadius: '8px',
            border: '1px dashed #f59e0b',
            bgcolor: '#fffbeb',
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <CapIcon sx={{ fontSize: 17, color: '#d97706' }} />
            <Typography variant="caption" fontWeight={800} color="#92400e">
              Upstream Nodes Excluded by 20-Token Cap (0 tokens & 0 levels added)
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {cappedNodes.map((cn, idx) => (
              <Chip
                key={`${cn.code}-${idx}`}
                label={`${cn.entityType === 'vendor' ? 'Vendor' : 'Member'}: ${cn.name} (${cn.code}) — ${cn.reason}`}
                size="small"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#ffffff', border: '1px solid #fcd34d', color: '#92400e' }}
              />
            ))}
          </Stack>
        </Paper>
      )}

      {/* Downline Referrals Panel (Shows why THIS member's own Level & Token increased) */}
      {downlineReferrals.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            mt: 2,
            p: 1.75,
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            bgcolor: '#ffffff',
          }}
        >
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1 }}>
            Downline Referrals Created By {member.name} ({downlineReferrals.length} Direct Signups)
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {downlineReferrals.map((dl) => (
              <Chip
                key={dl.id}
                label={`${dl.name} (#${dl.customerId}) · ${dl.mobileNumber || dl.email} · Lvl ${dl.level} / Tok ${dl.token}`}
                size="small"
                sx={{
                  height: 24,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  bgcolor: '#f1f5f9',
                  color: '#1e293b',
                  border: '1px solid #cbd5e1',
                }}
              />
            ))}
          </Stack>
        </Paper>
      )}
    </Box>
  );
}
