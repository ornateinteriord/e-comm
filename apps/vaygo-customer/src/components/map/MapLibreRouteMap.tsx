import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  CheckCircle as ConfirmIcon,
  Close as CloseIcon,
  MyLocation as GpsIcon,
  NearMe as DistanceIcon,
  Schedule as EtaIcon,
  Search as SearchIcon,
} from '@mui/icons-material';

export interface StopLocation {
  name?: string;
  phone?: string;
  line1: string;
  city: string;
  state?: string;
  pincode: string;
  lat?: number;
  lng?: number;
}

export interface PickedMapAddress {
  lat: number;
  lng: number;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  formattedAddress: string;
}

const CLEAN_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

function reduceClutter(map: maplibregl.Map) {
  try {
    const layers = map.getStyle()?.layers;
    if (!layers) return;
    for (const layer of layers) {
      if (/^(poi|housenumber|roadname_|watername_lake_pois)/i.test(layer.id)) {
        map.setLayoutProperty(layer.id, 'visibility', 'none');
      }
    }
  } catch {
    // ignore
  }
}

async function fetchOsrmRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  signal: AbortSignal,
) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const resp = await fetch(url, { signal });
    if (!resp.ok) return null;
    const json = await resp.json();
    const r = json?.routes?.[0];
    if (!r?.geometry?.coordinates?.length) return null;
    return {
      coordinates: r.geometry.coordinates as [number, number][],
      distanceKm: Number(((r.distance || 0) / 1000).toFixed(1)),
      durationMin: Math.max(5, Math.round((r.duration || 0) / 60)),
    };
  } catch {
    return null;
  }
}

export function MapLibreRouteMap({
  pickup,
  drop,
  riderLocation,
  height = '100%',
  borderRadius = 0,
}: {
  pickup?: Partial<StopLocation> | null;
  drop?: Partial<StopLocation> | null;
  riderLocation?: { lat: number; lng: number } | null;
  height?: number | string | Record<string, number | string>;
  borderRadius?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapVersion, setMapVersion] = useState(0);
  const [meta, setMeta] = useState<{ distanceKm: number; durationMin: number } | null>(null);

  const hasPickup = typeof pickup?.lat === 'number' && typeof pickup?.lng === 'number';
  const hasDrop = typeof drop?.lat === 'number' && typeof drop?.lng === 'number';
  const hasRider = typeof riderLocation?.lat === 'number' && typeof riderLocation?.lng === 'number';

  useEffect(() => {
    if (!containerRef.current) return;
    const center: [number, number] = hasPickup
      ? [pickup!.lng!, pickup!.lat!]
      : hasDrop
        ? [drop!.lng!, drop!.lat!]
        : [77.5946, 12.9716];

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CLEAN_STYLE,
      center,
      zoom: 12.5,
      attributionControl: false,
    });
    map.on('styledata', () => reduceClutter(map));
    map.once('load', () => reduceClutter(map));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    mapRef.current = map;
    setMapVersion((v) => v + 1);

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    const bounds = new maplibregl.LngLatBounds();
    let count = 0;

    if (hasPickup) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:18px;height:18px;border-radius:50%;background:#10B981;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);';
      markersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([pickup!.lng!, pickup!.lat!]).addTo(map),
      );
      bounds.extend([pickup!.lng!, pickup!.lat!]);
      count++;
    }
    if (hasDrop) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:18px;height:18px;border-radius:4px;background:#DC2626;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);';
      markersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([drop!.lng!, drop!.lat!]).addTo(map),
      );
      bounds.extend([drop!.lng!, drop!.lat!]);
      count++;
    }
    if (hasRider) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:22px;height:22px;border-radius:50%;background:#111827;border:3px solid #FFFFFF;box-shadow:0 0 0 5px rgba(220,38,38,0.28);';
      markersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([riderLocation!.lng, riderLocation!.lat])
          .addTo(map),
      );
      bounds.extend([riderLocation!.lng, riderLocation!.lat]);
      count++;
    }

    const controller = new AbortController();
    const draw = async () => {
      if (!hasPickup || !hasDrop) {
        setMeta(null);
        if (map.isStyleLoaded()) {
          if (map.getLayer('vg-route-line')) map.removeLayer('vg-route-line');
          if (map.getLayer('vg-route-casing')) map.removeLayer('vg-route-casing');
          if (map.getSource('vg-route')) map.removeSource('vg-route');
        }
        if (count === 1) {
          const pt: [number, number] = hasPickup
            ? [pickup!.lng!, pickup!.lat!]
            : [drop!.lng!, drop!.lat!];
          map.flyTo({ center: pt, zoom: 14, duration: 450 });
        }
        return;
      }

      const route = await fetchOsrmRoute(
        { lat: pickup!.lat!, lng: pickup!.lng! },
        { lat: drop!.lat!, lng: drop!.lng! },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      const coords: [number, number][] = route?.coordinates?.length
        ? route.coordinates
        : [
            [pickup!.lng!, pickup!.lat!],
            [drop!.lng!, drop!.lat!],
          ];
      if (route) setMeta({ distanceKm: route.distanceKm, durationMin: route.durationMin });

      const apply = () => {
        reduceClutter(map);
        const data: GeoJSON.Feature<GeoJSON.LineString> = {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: coords },
        };
        const existing = map.getSource('vg-route') as maplibregl.GeoJSONSource | undefined;
        if (existing) {
          existing.setData(data);
        } else {
          map.addSource('vg-route', { type: 'geojson', data });
          map.addLayer({
            id: 'vg-route-casing',
            type: 'line',
            source: 'vg-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#111827', 'line-width': 8, 'line-opacity': 0.25 },
          });
          map.addLayer({
            id: 'vg-route-line',
            type: 'line',
            source: 'vg-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#DC2626', 'line-width': 5, 'line-opacity': 0.96 },
          });
        }
        coords.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { padding: { top: 52, right: 52, bottom: 72, left: 52 }, maxZoom: 15, duration: 450 });
      };

      if (map.isStyleLoaded()) apply();
      else map.once('load', apply);
    };

    void draw();
    return () => controller.abort();
  }, [mapVersion, hasPickup, hasDrop, hasRider, pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, riderLocation?.lat, riderLocation?.lng]);

  return (
    <Box sx={{ position: 'relative', width: '100%', height, borderRadius, overflow: 'hidden', bgcolor: '#F3F4F6' }}>
      <Box ref={containerRef} sx={{ width: '100%', height: '100%' }} />
      {meta && (
        <Stack direction="row" spacing={0.75} sx={{ position: 'absolute', top: 12, left: 12, zIndex: 4 }}>
          <Chip
            size="small"
            icon={<DistanceIcon sx={{ fontSize: '14px !important', color: '#DC2626 !important' }} />}
            label={`${meta.distanceKm} km`}
            sx={{ bgcolor: 'rgba(255,255,255,0.96)', color: '#111827', fontWeight: 800, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
          />
          <Chip
            size="small"
            icon={<EtaIcon sx={{ fontSize: '14px !important', color: '#10B981 !important' }} />}
            label={`~${meta.durationMin} min`}
            sx={{ bgcolor: 'rgba(255,255,255,0.96)', color: '#111827', fontWeight: 800, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
          />
        </Stack>
      )}
    </Box>
  );
}

export function MapPinPickerDrawer({
  open,
  title,
  initialLat = 12.9716,
  initialLng = 77.5946,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  initialLat?: number;
  initialLng?: number;
  onClose: () => void;
  onConfirm: (picked: PickedMapAddress) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [picked, setPicked] = useState<PickedMapAddress>({
    lat: initialLat,
    lng: initialLng,
    line1: '',
    city: '',
    state: '',
    pincode: '',
    formattedAddress: '',
  });

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      );
      if (resp.ok) {
        const data = await resp.json();
        const a = data.address || {};
        setPicked({
          lat,
          lng,
          formattedAddress: data.display_name || '',
          line1:
            [a.house_number, a.road || a.suburb || a.neighbourhood || a.residential]
              .filter(Boolean)
              .join(', ') || data.display_name?.split(',').slice(0, 2).join(', ') || '',
          city: a.city || a.town || a.village || a.state_district || '',
          state: a.state || '',
          pincode: a.postcode || '',
        });
        return;
      }
    } catch {
      // ignore
    }
    setPicked((p) => ({ ...p, lat, lng }));
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (!containerRef.current) return;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: CLEAN_STYLE,
        center: [initialLng, initialLat],
        zoom: 14,
        attributionControl: false,
      });
      const marker = new maplibregl.Marker({ draggable: true, color: '#DC2626' })
        .setLngLat([initialLng, initialLat])
        .addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLngLat();
        void reverseGeocode(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });
      map.on('click', (e) => {
        const lat = Number(e.lngLat.lat.toFixed(6));
        const lng = Number(e.lngLat.lng.toFixed(6));
        marker.setLngLat([lng, lat]);
        void reverseGeocode(lat, lng);
      });
      map.on('styledata', () => reduceClutter(map));
      map.once('load', () => {
        reduceClutter(map);
        map.resize();
      });
      mapRef.current = map;
      markerRef.current = marker;
      void reverseGeocode(initialLat, initialLng);
    }, 120);

    return () => {
      window.clearTimeout(timer);
      markerRef.current?.remove();
      mapRef.current?.remove();
    };
  }, [open, initialLat, initialLng]);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`,
      );
      if (resp.ok) {
        const rows = await resp.json();
        if (rows?.[0]?.lat && rows?.[0]?.lon) {
          const lat = Number(parseFloat(rows[0].lat).toFixed(6));
          const lng = Number(parseFloat(rows[0].lon).toFixed(6));
          markerRef.current?.setLngLat([lng, lat]);
          mapRef.current?.flyTo({ center: [lng, lat], zoom: 15 });
          await reverseGeocode(lat, lng);
        }
      }
    } finally {
      setSearching(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        markerRef.current?.setLngLat([lng, lat]);
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 15.5 });
        void reverseGeocode(lat, lng).finally(() => setLocating(false));
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: isMobile
          ? {
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              maxHeight: '92vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }
          : {
              width: 520,
              maxWidth: '94vw',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-8px 0 32px rgba(17,24,39,0.16)',
            },
      }}
    >
      <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid #E5E7EB' }}>
        <Box sx={{ width: 40, height: 4, borderRadius: 99, bgcolor: '#CBD5E1', mx: 'auto', mb: 1 }} />
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography fontWeight={800}>{title}</Typography>
          <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
        </Stack>
      </Box>
      <Box sx={{ p: 2, flex: 1, overflowY: 'auto' }}>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search area, street or pincode..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void handleSearch())}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>
                ),
              }}
            />
            <Button variant="outlined" onClick={() => void handleSearch()} disabled={searching}>
              {searching ? <CircularProgress size={16} /> : 'Find'}
            </Button>
            <Button variant="outlined" onClick={handleLocateMe} disabled={locating} sx={{ minWidth: 44, px: 1 }}>
              {locating ? <CircularProgress size={16} /> : <GpsIcon fontSize="small" />}
            </Button>
          </Stack>
          <Box ref={containerRef} sx={{ width: '100%', height: { xs: '48vh', sm: 380 }, borderRadius: 3, overflow: 'hidden', border: '1px solid #E5E7EB' }} />
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            {picked.formattedAddress || 'Tap map or drag pin to select exact address'}
          </Typography>
        </Stack>
      </Box>
      <Stack direction="row" spacing={1.25} sx={{ p: 2, borderTop: '1px solid #E5E7EB', bgcolor: '#FFFFFF' }}>
        <Button onClick={onClose} color="inherit" sx={{ fontWeight: 700 }}>Cancel</Button>
        <Button
          fullWidth
          variant="contained"
          color="secondary"
          startIcon={<ConfirmIcon />}
          onClick={() => {
            onConfirm(picked);
            onClose();
          }}
          sx={{ fontWeight: 800 }}
        >
          Confirm Pin
        </Button>
      </Stack>
    </Drawer>
  );
}
