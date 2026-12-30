import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { Sparkles } from 'lucide-react';
import {
  useDthPlansQuery,
  useMobilePlansQuery,
  useMobileROffersQuery,
} from '@/hooks/usePayzoQueries';
import { A1PlanItem, RechargeMode } from '@/types/payzo';

interface PlansBrowserProps {
  mode: RechargeMode;
  operatorCode: string;
  operatorName: string;
  circleCode: string;
  mobileNumber: string;
  selectedAmount: number;
  onSelectPlan: (plan: A1PlanItem) => void;
}

export const PlansBrowser: React.FC<PlansBrowserProps> = ({
  mode,
  operatorCode,
  operatorName,
  circleCode,
  mobileNumber,
  selectedAmount,
  onSelectPlan,
}) => {
  const [selectedTab, setSelectedTab] = useState<string>('ALL');
  const [rofferEnabled, setRofferEnabled] = useState(false);

  const mobilePlansQuery = useMobilePlansQuery(operatorCode, circleCode, mode !== 'dth');
  const dthPlansQuery = useDthPlansQuery(operatorCode, mode === 'dth');
  const rOfferQuery = useMobileROffersQuery(
    operatorCode,
    mobileNumber,
    mode === 'prepaid' && rofferEnabled,
  );

  const activeQuery = mode === 'dth' ? dthPlansQuery : mobilePlansQuery;
  const categoriesMap = useMemo(() => activeQuery.data?.categories ?? {}, [activeQuery.data]);
  const categoryNames = useMemo(() => Object.keys(categoriesMap), [categoriesMap]);

  const displayedPlans = useMemo(() => {
    if (selectedTab === 'ROFFER') {
      return rOfferQuery.data?.offers ?? [];
    }
    if (selectedTab === 'ALL' || !categoriesMap[selectedTab]) {
      return categoryNames.flatMap((cat) => categoriesMap[cat] ?? []);
    }
    return categoriesMap[selectedTab] ?? [];
  }, [selectedTab, categoriesMap, categoryNames, rOfferQuery.data]);

  const cleanMobile = mobileNumber.replace(/\D/g, '');

  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5} flexWrap="wrap" gap={1}>
          <Typography variant="h6" fontWeight={800}>
            Browse Plans {operatorName ? `(${operatorName})` : ''}
          </Typography>
          {mode === 'prepaid' && cleanMobile.length === 10 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Sparkles size={14} />}
              onClick={() => {
                setRofferEnabled(true);
                setSelectedTab('ROFFER');
              }}
            >
              Check R-Offers
            </Button>
          )}
        </Stack>

        <Tabs
          value={selectedTab === 'ROFFER' || categoryNames.includes(selectedTab) ? selectedTab : 'ALL'}
          onChange={(_, v) => setSelectedTab(v as string)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ mb: 2, borderBottom: '1px solid #E2E8F0' }}
        >
          <Tab value="ALL" label="All Plans" />
          {categoryNames.map((cat) => (
            <Tab key={cat} value={cat} label={cat} />
          ))}
          {rofferEnabled && <Tab value="ROFFER" label="Special R-Offers" />}
        </Tabs>

        {(activeQuery.isLoading || (selectedTab === 'ROFFER' && rOfferQuery.isLoading)) && (
          <Stack direction="row" spacing={1.5} alignItems="center" py={4} justifyContent="center">
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">
              Loading live plans...
            </Typography>
          </Stack>
        )}

        {activeQuery.isError && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Could not load plans for this selection. You can still enter an amount manually.
          </Alert>
        )}

        {!activeQuery.isLoading && displayedPlans.length === 0 && (
          <Typography variant="body2" color="text.secondary" py={2}>
            No plans available in this category. Enter a custom amount on the left to proceed.
          </Typography>
        )}

        <Stack spacing={1.25} sx={{ maxHeight: 520, overflowY: 'auto', pr: 0.5 }}>
          {displayedPlans.map((plan, idx) => (
            <Box
              key={`${plan.category}-${plan.rs}-${idx}`}
              role="button"
              tabIndex={0}
              onClick={() => onSelectPlan(plan)}
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                border: selectedAmount === plan.rs ? '2px solid #0D6EFD' : '1px solid #E2E8F0',
                bgcolor: selectedAmount === plan.rs ? '#EFF6FF' : '#FFFFFF',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 1.5,
                '&:hover': { borderColor: '#0D6EFD' },
              }}
            >
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" spacing={1} alignItems="center" mb={0.4}>
                  <Typography variant="subtitle1" fontWeight={800}>
                    ₹{plan.rs}
                  </Typography>
                  <Chip
                    size="small"
                    label={plan.validity}
                    sx={{ bgcolor: '#FFF7ED', color: '#C2410C', fontWeight: 700 }}
                  />
                  <Typography variant="caption" fontWeight={700} color="secondary.main">
                    {plan.category}
                  </Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {plan.desc}
                </Typography>
              </Box>
              <Button size="small" variant="contained" color="secondary" sx={{ borderRadius: 1.5, px: 2 }}>
                Select ₹{plan.rs}
              </Button>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
};
