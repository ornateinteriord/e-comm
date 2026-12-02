import { useRef, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { KeyboardDoubleArrowRight as SlideArrowIcon } from '@mui/icons-material';

interface SwipeToConfirmButtonProps {
  label: string;
  loadingLabel?: string;
  helperText?: string;
  disabled?: boolean;
  isLoading?: boolean;
  color?: 'orange' | 'green' | 'blue' | 'slate';
  onBlockedAttempt?: () => void;
  onConfirm: () => void;
}

const COLOR_MAP = {
  orange: {
    trackBg: '#FF7900',
    trackActiveBg: '#EA580C',
    thumbColor: '#EA580C',
    helperColor: '#64748B',
  },
  green: {
    trackBg: '#059669',
    trackActiveBg: '#047857',
    thumbColor: '#047857',
    helperColor: '#64748B',
  },
  blue: {
    trackBg: '#1D4ED8',
    trackActiveBg: '#1E40AF',
    thumbColor: '#1E40AF',
    helperColor: '#64748B',
  },
  slate: {
    trackBg: '#111827',
    trackActiveBg: '#0F172A',
    thumbColor: '#111827',
    helperColor: '#64748B',
  },
};

export default function SwipeToConfirmButton({
  label,
  loadingLabel = 'Updating...',
  helperText,
  disabled = false,
  isLoading = false,
  color = 'orange',
  onBlockedAttempt,
  onConfirm,
}: SwipeToConfirmButtonProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef<number | null>(null);
  const [dragX, setDragX] = useState(0);
  const [maxSlideWidth, setMaxSlideWidth] = useState(220);
  const [dragging, setDragging] = useState(false);

  const palette = COLOR_MAP[color];
  const isBlocked = disabled || isLoading;
  const TRACK_HEIGHT = 56;
  const PADDING = 4;
  const THUMB_SIZE = TRACK_HEIGHT - PADDING * 2; // 48px ergonomic target

  const computeMaxSlide = () => {
    const width = trackRef.current?.clientWidth ?? 280;
    return Math.max(80, width - THUMB_SIZE - PADDING * 2);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isBlocked) {
      if (!isLoading) onBlockedAttempt?.();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX;
    setMaxSlideWidth(computeMaxSlide());
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || startXRef.current === null || isBlocked) return;
    const maxSlide = computeMaxSlide();
    const nextX = Math.max(0, Math.min(maxSlide, e.clientX - startXRef.current));
    setDragX(nextX);
  };

  const finishDrag = () => {
    if (!dragging) return;
    const maxSlide = computeMaxSlide();
    const reachedThreshold = dragX >= maxSlide * 0.72;
    setDragging(false);
    startXRef.current = null;
    setDragX(0);
    if (reachedThreshold && !isBlocked) {
      onConfirm();
    }
  };

  const progressRatio = maxSlideWidth > 0 ? Math.min(1, dragX / maxSlideWidth) : 0;
  const thresholdReady = progressRatio >= 0.72;

  return (
    <Box>
      <Box
        ref={trackRef}
        data-swipe-confirm="true"
        role="button"
        tabIndex={isBlocked ? -1 : 0}
        aria-label={label}
        onClick={() => {
          if (disabled && !isLoading) {
            onBlockedAttempt?.();
          }
        }}
        onKeyDown={(e) => {
          if (!isBlocked && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onConfirm();
          }
        }}
        sx={{
          position: 'relative',
          height: TRACK_HEIGHT,
          borderRadius: 3,
          backgroundColor: isBlocked ? '#E2E8F0' : palette.trackBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pl: 7.5,
          pr: 2,
          userSelect: 'none',
          touchAction: 'none',
          overflow: 'hidden',
          transition: 'background-color 150ms ease',
        }}
      >
        {/* Sliding progress fill feedback behind label */}
        {!isBlocked && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              width: `${Math.min(100, (PADDING + THUMB_SIZE * 0.6 + dragX) / ((trackRef.current?.clientWidth || 280) / 100))}%`,
              backgroundColor: palette.trackActiveBg,
              opacity: dragging ? 0.55 + progressRatio * 0.45 : 0,
              transition: dragging ? 'none' : 'opacity 180ms ease, width 180ms ease',
              pointerEvents: 'none',
            }}
          />
        )}

        <Typography
          variant="button"
          noWrap
          sx={{
            position: 'relative',
            zIndex: 1,
            color: isBlocked ? '#64748B' : '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.88rem',
            letterSpacing: '0.01em',
            textTransform: 'none',
            opacity: isBlocked ? 1 : dragging ? Math.max(0.35, 1 - progressRatio * 0.65) : 1,
            pointerEvents: 'none',
            transition: 'opacity 120ms ease',
          }}
        >
          {isLoading ? loadingLabel : thresholdReady ? 'Release to Confirm' : label}
        </Typography>

        <Box
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          sx={{
            position: 'absolute',
            zIndex: 2,
            left: PADDING,
            top: PADDING,
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            borderRadius: 2.25,
            bgcolor: isBlocked ? '#F8FAFC' : '#FFFFFF',
            color: isBlocked ? '#94A3B8' : palette.thumbColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: isBlocked ? 'not-allowed' : dragging ? 'grabbing' : 'grab',
            transform: `translateX(${dragX}px) scale(${dragging ? 0.96 : 1})`,
            transition: dragging
              ? 'transform 40ms linear'
              : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            boxShadow: isBlocked ? 'none' : '0 2px 6px rgba(15, 23, 42, 0.22)',
          }}
        >
          {isLoading ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            <SlideArrowIcon sx={{ fontSize: 24 }} />
          )}
        </Box>
      </Box>

      {helperText && (
        <Typography
          variant="caption"
          sx={{
            display: 'block',
            textAlign: 'center',
            mt: 0.75,
            color: palette.helperColor,
            fontSize: '0.72rem',
            fontWeight: 500,
          }}
        >
          {helperText}
        </Typography>
      )}
    </Box>
  );
}
