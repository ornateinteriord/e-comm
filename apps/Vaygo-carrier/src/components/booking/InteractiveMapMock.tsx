import React, { useEffect, useState } from 'react';
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import { CARRIER_LOCATIONS } from '@/data/locations';
import { CarrierLocation, ShipmentStatus } from '@/types/booking';

interface InteractiveMapMockProps {
  pickup: CarrierLocation | null;
  drop: CarrierLocation | null;
  intermediateStop?: CarrierLocation | null;
  activeStatus?: ShipmentStatus;
  onSelectHub?: (loc: CarrierLocation) => void;
}

export const InteractiveMapMock: React.FC<InteractiveMapMockProps> = ({
  pickup,
  drop,
  intermediateStop,
  activeStatus,
  onSelectHub,
}) => {
  const [zoom, setZoom] = useState(1);
  const [progress, setProgress] = useState(0.2);

  useEffect(() => {
    if (!activeStatus || activeStatus === 'delivered' || activeStatus === 'cancelled') {
      setProgress(0.2);
      return;
    }
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 0.95 ? 0.12 : prev + 0.04));
    }, 650);
    return () => window.clearInterval(timer);
  }, [activeStatus]);

  const hasRoute = Boolean(pickup && drop && pickup.id !== drop.id);
  const startX = pickup?.mapX ?? 205;
  const startY = pickup?.mapY ?? 130;
  const endX = drop?.mapX ?? 615;
  const endY = drop?.mapY ?? 420;
  const ctrlX = intermediateStop ? intermediateStop.mapX : (startX + endX) / 2;
  const ctrlY = intermediateStop ? intermediateStop.mapY : Math.min(startY, endY) - 65;

  const t = progress;
  const truckX = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * ctrlX + t * t * endX;
  const truckY = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * ctrlY + t * t * endY;

  return (
    <Box sx={{ position: 'relative', height: '100%', minHeight: 400, bgcolor: '#F8FAFC' }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ position: 'absolute', top: 14, left: 14, right: 14, zIndex: 4, pointerEvents: 'none' }}
      >
        <Chip
          size="small"
          icon={<Compass size={14} />}
          label="Light Freight Map (Simulated)"
          sx={{
            pointerEvents: 'auto',
            bgcolor: '#FFFFFF',
            color: '#DC2626',
            border: '1px solid #FECACA',
            boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
            '& .MuiChip-icon': { color: '#DC2626' },
          }}
        />

        <Stack direction="row" spacing={0.5} sx={{ pointerEvents: 'auto' }}>
          <Tooltip title="Zoom in">
            <IconButton
              size="small"
              onClick={() => setZoom((z) => Math.min(1.35, +(z + 0.15).toFixed(2)))}
              sx={{ bgcolor: '#FFFFFF', border: '1px solid #E5E7EB', '&:hover': { bgcolor: '#FEF2F2' } }}
            >
              <Plus size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Zoom out">
            <IconButton
              size="small"
              onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))}
              sx={{ bgcolor: '#FFFFFF', border: '1px solid #E5E7EB', '&:hover': { bgcolor: '#FEF2F2' } }}
            >
              <Minus size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reset view">
            <IconButton
              size="small"
              onClick={() => setZoom(1)}
              sx={{ bgcolor: '#FFFFFF', border: '1px solid #E5E7EB', '&:hover': { bgcolor: '#FEF2F2' } }}
            >
              <RotateCcw size={15} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Box sx={{ width: '100%', height: '100%', minHeight: 400, overflow: 'hidden' }}>
        <svg
          viewBox="0 0 1000 620"
          style={{
            width: '100%',
            height: '100%',
            minHeight: 400,
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.25s ease',
            display: 'block',
          }}
          role="img"
          aria-label="Simulated light freight route map"
        >
          <defs>
            <pattern id="vaygoLightGrid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#E2E8F0" strokeWidth="1" />
            </pattern>
          </defs>

          <rect width="1000" height="620" fill="#F8FAFC" />
          <rect width="1000" height="620" fill="url(#vaygoLightGrid)" />

          {/* Clean city blocks & corridors */}
          <rect x="120" y="90" width="170" height="110" rx="14" fill="#EEF2F6" />
          <rect x="570" y="180" width="190" height="140" rx="14" fill="#EEF2F6" />
          <rect x="330" y="380" width="210" height="130" rx="14" fill="#EEF2F6" />
          <path d="M 40 260 Q 480 230 960 290" fill="none" stroke="#CBD5E1" strokeWidth="14" strokeLinecap="round" />
          <path d="M 465 30 Q 485 310 420 590" fill="none" stroke="#CBD5E1" strokeWidth="12" strokeLinecap="round" />
          <ellipse cx="490" cy="285" rx="280" ry="185" fill="none" stroke="#E2E8F0" strokeWidth="8" />

          {hasRoute && (
            <>
              <path
                d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke="#FCA5A5"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke="#DC2626"
                strokeWidth="4.5"
                strokeLinecap="round"
                className="vaygo-route-line"
              />
            </>
          )}

          {CARRIER_LOCATIONS.map((loc) => {
            const isPickup = pickup?.id === loc.id;
            const isDrop = drop?.id === loc.id;
            const isStop = intermediateStop?.id === loc.id;
            return (
              <g
                key={loc.id}
                style={{ cursor: onSelectHub ? 'pointer' : 'default' }}
                onClick={() => onSelectHub?.(loc)}
              >
                <circle
                  cx={loc.mapX}
                  cy={loc.mapY}
                  r={isPickup || isDrop || isStop ? 12 : 6}
                  fill={isPickup ? '#DC2626' : isStop ? '#F87171' : isDrop ? '#111827' : '#94A3B8'}
                  stroke="#FFFFFF"
                  strokeWidth={isPickup || isDrop || isStop ? 3.5 : 2}
                />
                <text
                  x={loc.mapX}
                  y={loc.mapY - 16}
                  textAnchor="middle"
                  fill={isPickup ? '#B91C1C' : isDrop ? '#111827' : '#475569'}
                  fontSize={isPickup || isDrop || isStop ? '13' : '11'}
                  fontWeight={isPickup || isDrop || isStop ? '800' : '600'}
                >
                  {loc.name}
                </text>
              </g>
            );
          })}

          {hasRoute && (
            <g transform={`translate(${truckX}, ${truckY})`}>
              <circle r="14" fill="#DC2626" stroke="#FFFFFF" strokeWidth="3" />
              <text x="0" y="4" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800">
                VGO
              </text>
            </g>
          )}
        </svg>
      </Box>

      <Box
        sx={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          right: 12,
          bgcolor: 'rgba(255, 255, 255, 0.95)',
          border: '1px solid #E5E7EB',
          color: '#374151',
          px: 2,
          py: 1,
          borderRadius: 2.5,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
          boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
        }}
      >
        <Typography variant="caption" fontWeight={600}>
          Click map hub · Red = Pickup · Black = Drop
        </Typography>
        <Typography variant="caption" sx={{ color: '#DC2626', fontWeight: 800 }}>
          {pickup && drop ? `${pickup.name} → ${drop.name}` : 'Select pickup & drop'}
        </Typography>
      </Box>
    </Box>
  );
};
