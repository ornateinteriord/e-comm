import { useRef, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { ArrowDownward as PullArrowIcon } from '@mui/icons-material';

interface PullToRefreshContainerProps {
  onRefresh: () => Promise<void>;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  disabled?: boolean;
  children: React.ReactNode;
}

const THRESHOLD_PX = 58;
const MAX_PULL_PX = 84;
const BLOCKED_TARGET_SELECTOR =
  '.maplibregl-map, input, textarea, select, canvas, [role="dialog"], [aria-modal="true"], .MuiDrawer-root, .MuiDrawer-modal, .MuiDrawer-paper, .MuiDialog-root, .MuiDialog-paper, .MuiModal-root, .MuiBackdrop-root, [data-no-pull-refresh]';
const OPEN_OVERLAY_SELECTOR =
  '.MuiDrawer-modal:not(.MuiModal-hidden), .MuiDialog-root:not(.MuiModal-hidden), .MuiModal-root:not(.MuiModal-hidden), [aria-modal="true"]:not([aria-hidden="true"]), [role="dialog"]:not([aria-hidden="true"])';

const hasOpenOverlay = () =>
  typeof document !== 'undefined' && Boolean(document.querySelector(OPEN_OVERLAY_SELECTOR));

export default function PullToRefreshContainer({
  onRefresh,
  scrollContainerRef,
  disabled = false,
  children,
}: PullToRefreshContainerProps) {
  const startYRef = useRef<number | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const getScrollTop = () => {
    if (scrollContainerRef?.current) {
      return scrollContainerRef.current.scrollTop;
    }
    return window.scrollY || document.documentElement.scrollTop || 0;
  };

  const canStartPull = (target: EventTarget | null, container: EventTarget | null) => {
    if (disabled || isRefreshing || getScrollTop() > 2 || hasOpenOverlay()) return false;
    if (target instanceof Node && container instanceof Node && !container.contains(target)) {
      return false;
    }
    if (target instanceof Element) {
      if (target.closest(BLOCKED_TARGET_SELECTOR)) {
        return false;
      }
    }
    return true;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || !canStartPull(e.target, e.currentTarget)) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || isRefreshing) return;
    if (getScrollTop() > 2 || hasOpenOverlay()) {
      startYRef.current = null;
      setPullPx(0);
      return;
    }
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 6) {
      setPullPx(Math.min(MAX_PULL_PX, delta * 0.45));
    } else {
      setPullPx(0);
    }
  };

  const handleTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= THRESHOLD_PX && !isRefreshing) {
      setIsRefreshing(true);
      setPullPx(44);
      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
        setPullPx(0);
      }
      return;
    }
    setPullPx(0);
  };

  const showIndicator = !disabled && (pullPx > 10 || isRefreshing);

  return (
    <Box
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      sx={{ position: 'relative', minHeight: '100%' }}
    >
      {showIndicator && (
        <Box
          sx={{
            height: pullPx,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            overflow: 'hidden',
            color: '#4B5563',
            transition: isRefreshing || pullPx === 0 ? 'height 180ms ease' : 'none',
          }}
        >
          {isRefreshing ? (
            <CircularProgress size={16} sx={{ color: '#FF7900' }} />
          ) : (
            <PullArrowIcon
              fontSize="small"
              sx={{
                transform: pullPx >= THRESHOLD_PX ? 'rotate(180deg)' : 'none',
                transition: 'transform 150ms ease',
                color: pullPx >= THRESHOLD_PX ? '#FF7900' : '#64748B',
              }}
            />
          )}
          <Typography variant="caption" sx={{ fontWeight: 700, color: '#475569' }}>
            {isRefreshing
              ? 'Refreshing...'
              : pullPx >= THRESHOLD_PX
                ? 'Release to refresh'
                : 'Pull down to refresh'}
          </Typography>
        </Box>
      )}
      {children}
    </Box>
  );
}
