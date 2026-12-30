import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreateOrderPayload, payzoApi } from '@/api/payzoApi';
import { useAuthStore } from '@/store/useAuthStore';
import { PayzoServiceCategory } from '@/types/payzo';

export const payzoKeys = {
  providerStatus: ['payzo', 'provider-status'] as const,
  operators: (cat?: PayzoServiceCategory) => ['payzo', 'operators', cat ?? 'all'] as const,
  circles: ['payzo', 'circles'] as const,
  me: ['payzo', 'me'] as const,
  wallet: ['payzo', 'wallet'] as const,
  mobilePlans: (op: string, circle: string) => ['payzo', 'mobile-plans', op, circle] as const,
  roffers: (op: string, mobile: string) => ['payzo', 'roffers', op, mobile] as const,
  dthPlans: (op: string) => ['payzo', 'dth-plans', op] as const,
  dthInfo: (op: string, vc: string) => ['payzo', 'dth-info', op, vc] as const,
  orders: (status?: string, orderType?: string) => ['payzo', 'orders', status ?? 'ALL', orderType ?? 'all'] as const,
  disputes: ['payzo', 'disputes'] as const,
  support: ['payzo', 'support'] as const,
};

export function useProviderStatusQuery() {
  return useQuery({
    queryKey: payzoKeys.providerStatus,
    queryFn: () => payzoApi.getProviderStatus(),
    staleTime: 60_000,
  });
}

export function useOperatorsQuery(serviceCategory?: PayzoServiceCategory) {
  return useQuery({
    queryKey: payzoKeys.operators(serviceCategory),
    queryFn: () => payzoApi.getOperators(serviceCategory),
    staleTime: 5 * 60_000,
  });
}

export function useCirclesQuery() {
  return useQuery({
    queryKey: payzoKeys.circles,
    queryFn: () => payzoApi.getCircles(),
    staleTime: 10 * 60_000,
  });
}

export function useMeQuery() {
  const token = useAuthStore((s) => s.accessToken);
  const setUser = useAuthStore((s) => s.setUser);
  return useQuery({
    queryKey: payzoKeys.me,
    enabled: Boolean(token),
    queryFn: async () => {
      const user = await payzoApi.getMe();
      setUser(user);
      return user;
    },
  });
}

export function useWalletQuery() {
  const token = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: payzoKeys.wallet,
    enabled: Boolean(token),
    queryFn: () => payzoApi.getWallet(),
  });
}

export function useMobilePlansQuery(operatorCode: string, circleCode: string, enabled = true) {
  return useQuery({
    queryKey: payzoKeys.mobilePlans(operatorCode, circleCode),
    enabled: enabled && Boolean(operatorCode),
    queryFn: () => payzoApi.getMobilePlans(operatorCode, circleCode),
    staleTime: 5 * 60_000,
  });
}

export function useMobileROffersQuery(operatorCode: string, mobile: string, enabled = false) {
  return useQuery({
    queryKey: payzoKeys.roffers(operatorCode, mobile),
    enabled: enabled && Boolean(operatorCode) && mobile.replace(/\D/g, '').length === 10,
    queryFn: () => payzoApi.getMobileROffers(operatorCode, mobile),
    staleTime: 2 * 60_000,
  });
}

export function useDthPlansQuery(operatorCode: string, enabled = true) {
  return useQuery({
    queryKey: payzoKeys.dthPlans(operatorCode),
    enabled: enabled && Boolean(operatorCode),
    queryFn: () => payzoApi.getDthPlans(operatorCode),
    staleTime: 5 * 60_000,
  });
}

export function useDthInfoQuery(operatorCode: string, vcNumber: string, enabled = false) {
  return useQuery({
    queryKey: payzoKeys.dthInfo(operatorCode, vcNumber),
    enabled: enabled && Boolean(operatorCode) && vcNumber.trim().length >= 6,
    queryFn: () => payzoApi.getDthInfo(operatorCode, vcNumber),
    staleTime: 60_000,
  });
}

export function useOrdersQuery(params?: { status?: string; orderType?: string }) {
  const token = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: payzoKeys.orders(params?.status, params?.orderType),
    enabled: Boolean(token),
    queryFn: () => payzoApi.getOrders(params),
    refetchInterval: (query) => {
      const list = query.state.data;
      if (Array.isArray(list) && list.some((o) => o.status === 'PENDING' || o.status === 'INITIATED')) {
        return 5000;
      }
      return false;
    },
  });
}

export function useDisputesQuery() {
  const token = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: payzoKeys.disputes,
    enabled: Boolean(token),
    queryFn: () => payzoApi.getDisputes(),
  });
}

export function useSupportTicketsQuery() {
  const token = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: payzoKeys.support,
    enabled: Boolean(token),
    queryFn: () => payzoApi.getSupportTickets(),
  });
}

// ─── Mutations ───────────────────────────────────────────────────────────────

export function useDetectMobileOperatorMutation() {
  return useMutation({
    mutationFn: (mobile: string) => payzoApi.detectMobileOperator(mobile),
  });
}

export function useDetectDthOperatorMutation() {
  return useMutation({
    mutationFn: (vcNumber: string) => payzoApi.detectDthOperator(vcNumber),
  });
}

export function useFetchBillMutation() {
  return useMutation({
    mutationFn: (input: {
      operatorCode: string;
      consumerNumber: string;
      value1?: string;
      value2?: string;
    }) => payzoApi.fetchBill(input),
  });
}

export function useExecuteWalletOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => payzoApi.executeWalletOrder(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
      void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });
}

export function useCreateRazorpayOrderMutation() {
  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => payzoApi.createRazorpayOrder(payload),
  });
}

export function useCreateWalletTopupMutation() {
  return useMutation({
    mutationFn: (amountRupees: number) => payzoApi.createWalletTopupOrder(amountRupees),
  });
}

export function useSyncOrderStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => payzoApi.syncOrderStatus(orderId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
      void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });
}

export function useRaiseDisputeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: string; reason: string }) => payzoApi.raiseDispute(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
      void qc.invalidateQueries({ queryKey: payzoKeys.disputes });
    },
  });
}

export function useSyncDisputeMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => payzoApi.syncDispute(orderId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payzo', 'orders'] });
      void qc.invalidateQueries({ queryKey: payzoKeys.disputes });
      void qc.invalidateQueries({ queryKey: payzoKeys.wallet });
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });
}

export function useUpdateProfileMutation() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: payzoApi.updateMe,
    onSuccess: (user) => {
      setUser(user);
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });
}

export function useSavedBillerMutations() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  const addMutation = useMutation({
    mutationFn: payzoApi.addSavedBiller,
    onSuccess: (res) => {
      setUser(res.user);
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });

  const removeMutation = useMutation({
    mutationFn: payzoApi.removeSavedBiller,
    onSuccess: (user) => {
      setUser(user);
      void qc.invalidateQueries({ queryKey: payzoKeys.me });
    },
  });

  return { addMutation, removeMutation };
}

export function useSubmitSupportMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payzoApi.submitSupport,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: payzoKeys.support });
    },
  });
}
