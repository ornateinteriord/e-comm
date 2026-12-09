import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import api from '../api/client';
import { useDeliveryAuthStore } from '../store/auth.store';
import {
  stopNativeOrderMonitor,
  stopOrderBellAlert,
  stopOrderCancelledAlert,
} from '../utils/orderAlertAudio';

export function getSignOutBlockReason(
  partner: { availabilityStatus?: string } | null | undefined,
  hasActiveAssignments = false,
): string | null {
  if (partner?.availabilityStatus === 'on_delivery' || hasActiveAssignments) {
    return 'Cannot sign out while a delivery assignment is active. Complete your active trip first.';
  }
  if (partner?.availabilityStatus === 'online') {
    return 'You are currently Online. Switch your duty toggle to Offline before signing out.';
  }
  return null;
}

export function useDeliverySignOut() {
  const navigate = useNavigate();
  const { partner, clearAuth } = useDeliveryAuthStore();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const attemptSignOut = useCallback(
    async (options?: { hasActiveAssignments?: boolean }): Promise<{ ok: boolean; error?: string }> => {
      setSignOutError(null);
      const localBlock = getSignOutBlockReason(partner, Boolean(options?.hasActiveAssignments));
      if (localBlock) {
        setSignOutError(localBlock);
        return { ok: false, error: localBlock };
      }

      setIsSigningOut(true);
      try {
        await api.post('/delivery/logout');
      } catch (err: unknown) {
        const axiosErr = err as {
          response?: { status?: number; data?: { error?: { code?: string; message?: string } } };
        };
        const status = axiosErr.response?.status;
        if (status === 409) {
          const msg =
            axiosErr.response?.data?.error?.message ||
            'Go Offline and complete active trips before signing out.';
          setSignOutError(msg);
          setIsSigningOut(false);
          return { ok: false, error: msg };
        }
        // Only proceed cleanly if session was already invalid/revoked or offline network fail isn't blocking logout on offline account
        if (status && status >= 500) {
          const msg =
            axiosErr.response?.data?.error?.message ||
            'Could not verify sign-out with server. Please try again.';
          setSignOutError(msg);
          setIsSigningOut(false);
          return { ok: false, error: msg };
        }
      }

      stopOrderBellAlert();
      stopOrderCancelledAlert();
      await stopNativeOrderMonitor().catch(() => undefined);
      clearAuth();
      setIsSigningOut(false);
      navigate('/login', { replace: true });
      return { ok: true };
    },
    [partner, clearAuth, navigate],
  );

  return {
    attemptSignOut,
    isSigningOut,
    signOutError,
    clearSignOutError: () => setSignOutError(null),
  };
}
