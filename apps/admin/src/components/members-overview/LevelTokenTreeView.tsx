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
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowIcon,
  Person as MemberIcon,
  Refresh as RefreshIcon,
  Storefront as VendorIcon,
} from '@mui/icons-material';
import api from '../../api/client';
import type { MemberRewardTreeNode, MemberRewardTreeResponse } from '@ornate/types';

interface LevelTokenTreeViewProps {
  memberId: string;
}

const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function ChangePill({
  label,
  prev,
  next,
  delta,
  color,
}: {
  label: string;
  prev: number;
  next: number;
  delta: number;
  color: 'emerald' | 'indigo';
}) {
  const isEmerald = color === 'emerald';
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.1,
        py: 0.45,
        borderRadius: '6px',
        bgcolor: isEmerald ? '#ecfdf5' : '#eef2ff',
        border: '1px solid',
        borderColor: isEmerald ? '#a7f3d0' : '#c7d2fe',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Typography
        variant="caption"
        sx={{
          fontWeight: 800,
          fontSize: '0.7rem',
          color: isEmerald ? '#065f46' : '#3730a3',
          mr: 0.25,
        }}
      >
        {label}
      </Typography>
      <Typography variant="caption" sx={{ fontFamily: MONO, fontWeight: 700, color: '#475569', fontSize: '0.76rem' }}>
        {prev}
      </Typography>
      <ArrowIcon sx={{ fontSize: 13, color: isEmerald ? '#059669' : '#4f46e5' }} />
      <Typography
        variant="caption"
        sx={{
          fontFamily: MONO,
          fontWeight: 900,
          fontSize: '0.8rem',
          color: isEmerald ? '#047857' : '#3730a3',
        }}
      >
        {next}
      </Typography>
      {delta > 0 && (
        <Box
          component="span"
          sx={{
            px: 0.6,
            py: 0.1,
            borderRadius: '4px',
            bgcolor: isEmerald ? '#059669' : '#4f46e5',
            color: '#ffffff',
            fontFamily: MONO,
            fontSize: '0.68rem',
            fontWeight: 800,
          }}
        >
          +{delta}
        </Box>
      )}
    </Box>
  );
}

function TreeNodeRow({
  node,
  isLast,
  accent,
}: {
  node: MemberRewardTreeNode;
  isLast: boolean;
  accent: 'emerald' | 'indigo';
}) {
  const isVendor = node.entityType === 'vendor';
  const lineColor = accent === 'emerald' ? '#10b981' : '#6366f1';

  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch' }}>
      {/* Tree Connector */}
      <Box sx={{ width: 28, flexShrink: 0, position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: isLast ? '50%' : 0,
            left: '50%',
            width: '2px',
            bgcolor: lineColor,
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
            bgcolor: lineColor,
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
            bgcolor: lineColor,
          }}
        />
      </Box>

      {/* Clean Single Node Card */}
      <Paper
        elevation={0}
        sx={{
          flex: 1,
          my: 0.6,
          px: 1.75,
          py: 1.25,
          borderRadius: '8px',
          border: '1px solid',
          borderColor: accent === 'emerald' ? '#d1fae5' : '#e0e7ff',
          bgcolor: '#ffffff',
          display: 'flex',
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          flexDirection: { xs: 'column', md: 'row' },
          gap: 1.25,
        }}
      >
        {/* Identity */}
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="body2" fontWeight={800} color="#0f172a">
              {node.name}
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO, color: '#64748b', fontWeight: 700 }}>
              #{node.displayCode}
            </Typography>
            <Chip
              label={node.relation}
              size="small"
              sx={{
                height: 19,
                fontSize: '0.67rem',
                fontWeight: 700,
                bgcolor: accent === 'emerald' ? '#ecfdf5' : '#eef2ff',
                color: accent === 'emerald' ? '#065f46' : '#3730a3',
              }}
            />
          </Stack>
          {(node.mobileNumber || node.email) && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.2 }}>
              {[node.mobileNumber, node.email].filter(Boolean).join(' · ')}
            </Typography>
          )}
        </Box>

        {/* Before -> After Pills */}
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
          {!isVendor && node.levelBefore !== null && node.levelAfter !== null && (
            <ChangePill
              label="Level"
              prev={node.levelBefore}
              next={node.levelAfter}
              delta={node.levelDelta}
              color="emerald"
            />
          )}
          <ChangePill
            label="Token"
            prev={node.tokenBefore}
            next={node.tokenAfter}
            delta={node.tokenDelta}
            color={accent}
          />
        </Stack>
      </Paper>
    </Box>
  );
}

export default function LevelTokenTreeView({ memberId }: LevelTokenTreeViewProps) {
  const { data, isLoading, isError, refetch } = useQuery<MemberRewardTreeResponse>({
    queryKey: ['admin-member-reward-tree', memberId],
    queryFn: async () => {
      const resp = await api.get(`/admin/customers/members-overview/${encodeURIComponent(memberId)}/tree`);
      return resp.data.data;
    },
    staleTime: 30_000,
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
          Could not load tree view.
        </Alert>
      </Box>
    );
  }

  const { member, referrer, vendor, customerSteps, vendorSteps } = data;

  return (
    <Box sx={{ p: { xs: 1.5, md: 2.25 }, bgcolor: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
      {/* Root Member + Referrer + Vendor Strip */}
      <Paper
        elevation={0}
        sx={{
          p: 1.5,
          mb: 1.75,
          borderRadius: '8px',
          border: '1.5px solid #FF7900',
          bgcolor: '#ffffff',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1fr' },
          gap: 1.5,
        }}
      >
        <Box>
          <Typography variant="caption" sx={{ color: '#ea580c', fontWeight: 800, fontSize: '0.68rem', letterSpacing: '0.04em' }}>
            MEMBER
          </Typography>
          <Typography variant="body2" fontWeight={800} color="#0f172a">
            {member.name} <Box component="span" sx={{ fontFamily: MONO, color: '#64748b', fontWeight: 700 }}>#{member.customerId}</Box>
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Level {member.level} · {member.token} Token{member.token === 1 ? '' : 's'}
          </Typography>
        </Box>

        <Box sx={{ borderLeft: { md: '1px solid #f1f5f9' }, pl: { md: 1.5 } }}>
          <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 800, fontSize: '0.68rem', letterSpacing: '0.04em' }}>
            REFERRED BY
          </Typography>
          {referrer ? (
            <>
              <Typography variant="body2" fontWeight={800} color="#0f172a">
                {referrer.name} <Box component="span" sx={{ fontFamily: MONO, color: '#64748b', fontWeight: 700 }}>({referrer.code})</Box>
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {referrer.type === 'vendor' ? 'Vendor' : 'Member'}
                {referrer.mobileNumber ? ` · ${referrer.mobileNumber}` : ''}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">None</Typography>
          )}
        </Box>

        <Box sx={{ borderLeft: { md: '1px solid #f1f5f9' }, pl: { md: 1.5 } }}>
          <Typography variant="caption" sx={{ color: '#4338ca', fontWeight: 800, fontSize: '0.68rem', letterSpacing: '0.04em' }}>
            VENDOR
          </Typography>
          {vendor ? (
            <>
              <Typography variant="body2" fontWeight={800} color="#0f172a">
                {vendor.vendorName} <Box component="span" sx={{ fontFamily: MONO, color: '#4338ca', fontWeight: 700 }}>({vendor.vendorId})</Box>
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {[vendor.mobileNumber, vendor.liveToken !== null ? `${vendor.liveToken} Tokens` : null].filter(Boolean).join(' · ')}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">None</Typography>
          )}
        </Box>
      </Paper>

      {/* Branch 1: Members who got Level +1 & Token +1 */}
      {customerSteps.length > 0 && (
        <Box sx={{ mb: vendorSteps.length > 0 ? 1.75 : 0 }}>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.5, pl: 0.5 }}>
            <MemberIcon sx={{ fontSize: 16, color: '#059669' }} />
            <Typography variant="caption" fontWeight={800} color="#065f46">
              Members ({customerSteps.length}) — Level +1 &amp; Token +1
            </Typography>
          </Stack>
          {customerSteps.map((step, idx) => (
            <TreeNodeRow
              key={`${step.entityId}-${step.stepOrder}`}
              node={step}
              isLast={idx === customerSteps.length - 1}
              accent="emerald"
            />
          ))}
        </Box>
      )}

      {/* Branch 2: Vendors who got Token +1 after Members */}
      {vendorSteps.length > 0 && (
        <Box>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.5, pl: 0.5 }}>
            <VendorIcon sx={{ fontSize: 16, color: '#4f46e5' }} />
            <Typography variant="caption" fontWeight={800} color="#3730a3">
              Vendors ({vendorSteps.length}) — Token +1
            </Typography>
          </Stack>
          {vendorSteps.map((step, idx) => (
            <TreeNodeRow
              key={`${step.entityId}-${step.stepOrder}`}
              node={step}
              isLast={idx === vendorSteps.length - 1}
              accent="indigo"
            />
          ))}
        </Box>
      )}

      {customerSteps.length === 0 && vendorSteps.length === 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>
          No upline member or vendor increments recorded for this member.
        </Typography>
      )}
    </Box>
  );
}
