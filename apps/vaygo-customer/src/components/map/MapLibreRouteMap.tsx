import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  CheckCircle as ConfirmIcon,
  Close as ClearIcon,
  MyLocation as GpsIcon,
  NearMe as DistanceIcon,
  Place as PlaceIcon,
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

interface SearchSuggestion {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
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

async function getCurrentDeviceCoords(): Promise<{ lat: number; lng: number } | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const perm = await Geolocation.checkPermissions().catch(() => null);
      if (perm && perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        await Geolocation.requestPermissions().catch(() => null);
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 25000,
      });
      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
    }
  } catch {
    // fallback browser geolocation
  }
  if (!navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 25000 },
    );
  });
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
  onRecenterGps,
}: {
  pickup?: Partial<StopLocation> | null;
  drop?: Partial<StopLocation> | null;
  riderLocation?: { lat: number; lng: number } | null;
  height?: number | string | Record<string, number | string>;
  borderRadius?: number;
  onRecenterGps?: () => void;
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
      zoom: 13,
      attributionControl: false,
    });
    map.on('styledata', () => reduceClutter(map));
    map.once('load', () => reduceClutter(map));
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
        'width:18px;height:18px;border-radius:50%;background:#10B981;border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(16,185,129,0.45);';
      markersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([pickup!.lng!, pickup!.lat!]).addTo(map),
      );
      bounds.extend([pickup!.lng!, pickup!.lat!]);
      count++;
    }
    if (hasDrop) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:18px;height:18px;border-radius:4px;background:#DC2626;border:3px solid #FFFFFF;box-shadow:0 2px 10px rgba(220,38,38,0.45);';
      markersRef.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([drop!.lng!, drop!.lat!]).addTo(map),
      );
      bounds.extend([drop!.lng!, drop!.lat!]);
      count++;
    }
    if (hasRider) {
      const el = document.createElement('div');
      el.style.cssText =
        'width:22px;height:22px;border-radius:50%;background:#0F172A;border:3px solid #FFFFFF;box-shadow:0 0 0 5px rgba(220,38,38,0.28);';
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
          map.flyTo({ center: pt, zoom: 14.5, duration: 450 });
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
            paint: { 'line-color': '#0F172A', 'line-width': 7, 'line-opacity': 0.2 },
          });
          map.addLayer({
            id: 'vg-route-line',
            type: 'line',
            source: 'vg-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#DC2626', 'line-width': 4.5, 'line-opacity': 0.96 },
          });
        }
        coords.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, {
          padding: { top: 56, right: 48, bottom: 72, left: 48 },
          maxZoom: 15,
          duration: 450,
        });
      };

      if (map.isStyleLoaded()) apply();
      else map.once('load', apply);
    };

    void draw();
    return () => controller.abort();
  }, [mapVersion, hasPickup, hasDrop, hasRider, pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, riderLocation?.lat, riderLocation?.lng]);

  return (
    <Box sx={{ position: 'relative', width: '100%', height, borderRadius, overflow: 'hidden', bgcolor: '#EDF2F7' }}>
      <Box ref={containerRef} sx={{ width: '100%', height: '100%' }} />
      {meta && (
        <Stack direction="row" spacing={0.75} sx={{ position: 'absolute', bottom: 16, left: 14, zIndex: 4 }}>
          <Chip
            size="small"
            className="tnum"
            icon={<DistanceIcon sx={{ fontSize: '14px !important', color: '#FCA5A5 !important' }} />}
            label={`${meta.distanceKm} km`}
            sx={{ bgcolor: 'rgba(15,23,42,0.9)', color: '#FFFFFF', fontWeight: 800, backdropFilter: 'blur(8px)' }}
          />
          <Chip
            size="small"
            className="tnum"
            icon={<EtaIcon sx={{ fontSize: '14px !important', color: '#6EE7B7 !important' }} />}
            label={`~${meta.durationMin} min`}
            sx={{ bgcolor: 'rgba(15,23,42,0.9)', color: '#FFFFFF', fontWeight: 800, backdropFilter: 'blur(8px)' }}
          />
        </Stack>
      )}
      {onRecenterGps && (
        <IconButton
          aria-label="Center map on current GPS"
          onClick={onRecenterGps}
          sx={{
            position: 'absolute',
            right: 14,
            bottom: 16,
            zIndex: 4,
            width: 42,
            height: 42,
            bgcolor: '#FFFFFF',
            color: '#0F172A',
            boxShadow: '0 4px 14px rgba(15,23,42,0.16)',
            '&:hover': { bgcolor: '#F8FAFC' },
          }}
        >
          <GpsIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}

export function MapPinPickerDrawer({
  open,
  title,
  pinColor = '#DC2626',
  initialLat = 12.9716,
  initialLng = 77.5946,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  pinColor?: string;
  initialLat?: number;
  initialLng?: number;
  onClose: () => void;
  onConfirm: (picked: PickedMapAddress) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const suppressNextSearchRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [landmarkNote, setLandmarkNote] = useState('');
  const [picked, setPicked] = useState<PickedMapAddress>({
    lat: initialLat,
    lng: initialLng,
    line1: '',
    city: '',
    state: '',
    pincode: '',
    formattedAddress: '',
  });

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    reverseAbortRef.current?.abort();
    const ctrl = new AbortController();
    reverseAbortRef.current = ctrl;
    setResolvingAddress(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { signal: ctrl.signal },
      );
      if (resp.ok) {
        const data = await resp.json();
        const a = data.address || {};
        const line1 =
          [a.house_number, a.road || a.suburb || a.neighbourhood || a.residential]
            .filter(Boolean)
            .join(', ') ||
          data.display_name?.split(',').slice(0, 2).join(', ') ||
          `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        setPicked({
          lat,
          lng,
          formattedAddress: data.display_name || line1,
          line1,
          city: a.city || a.town || a.village || a.state_district || '',
          state: a.state || '',
          pincode: String(a.postcode || '').replace(/\D/g, '').slice(0, 6),
        });
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    } finally {
      if (!ctrl.signal.aborted) setResolvingAddress(false);
    }
    setPicked((p) => ({
      ...p,
      lat,
      lng,
      line1: p.line1 || `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    }));
  }, []);

  useEffect(() => {
    if (!open) {
      suppressNextSearchRef.current = false;
      setQuery('');
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSearching(false);
      setLandmarkNote('');
      return;
    }

    const timer = window.setTimeout(() => {
      if (!containerRef.current) return;
      const startLat = initialLat || 12.9716;
      const startLng = initialLng || 77.5946;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: CLEAN_STYLE,
        center: [startLng, startLat],
        zoom: 15.5,
        attributionControl: false,
      });

      map.on('movestart', () => setIsPanning(true));
      map.on('moveend', () => {
        setIsPanning(false);
        const c = map.getCenter();
        void reverseGeocode(Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6)));
      });
      map.on('styledata', () => reduceClutter(map));
      map.once('load', () => {
        reduceClutter(map);
        map.resize();
      });

      mapRef.current = map;
      void reverseGeocode(startLat, startLng);
    }, 100);

    return () => {
      window.clearTimeout(timer);
      reverseAbortRef.current?.abort();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [open, initialLat, initialLng, reverseGeocode]);

  // Debounced live autocomplete search (Nominatim + Photon fallback)
  useEffect(() => {
    if (!open || !suggestionsOpen) return;
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      if (suppressNextSearchRef.current) return;
      setSearching(true);
      try {
        const resp = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&addressdetails=1&q=${encodeURIComponent(q)}`,
          { signal: ctrl.signal },
        );
        if (resp.ok) {
          const rows = (await resp.json()) as Array<{
            place_id?: number;
            display_name?: string;
            lat?: string;
            lon?: string;
          }>;
          const mapped: SearchSuggestion[] = rows
            .filter((r) => r.lat && r.lon && r.display_name)
            .map((r, i) => {
              const parts = String(r.display_name).split(',').map((s) => s.trim());
              return {
                id: String(r.place_id || i),
                title: parts.slice(0, 2).join(', '),
                subtitle: parts.slice(2, 5).join(', '),
                lat: Number(parseFloat(r.lat!).toFixed(6)),
                lng: Number(parseFloat(r.lon!).toFixed(6)),
              };
            });
          if (!ctrl.signal.aborted && mapped.length > 0) {
            if (!suppressNextSearchRef.current) {
              setSuggestions(mapped);
            }
            return;
          }
        }
        const pResp = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`,
          { signal: ctrl.signal },
        );
        if (pResp.ok && !ctrl.signal.aborted && !suppressNextSearchRef.current) {
          const pJson = await pResp.json();
          const feats = (pJson?.features || []) as Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: { name?: string; street?: string; city?: string; state?: string; postcode?: string };
          }>;
          setSuggestions(
            feats
              .filter((f) => Array.isArray(f.geometry?.coordinates))
              .map((f, i) => ({
                id: `p-${i}`,
                title: f.properties?.name || f.properties?.street || q,
                subtitle: [f.properties?.city, f.properties?.state, f.properties?.postcode]
                  .filter(Boolean)
                  .join(', '),
                lng: Number(f.geometry!.coordinates![0].toFixed(6)),
                lat: Number(f.geometry!.coordinates![1].toFixed(6)),
              })),
          );
        }
      } catch {
        // abort ignored
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open, suggestionsOpen]);

  const handleSelectSuggestion = (item: SearchSuggestion) => {
    suppressNextSearchRef.current = true;
    setSuggestionsOpen(false);
    setSuggestions([]);
    setSearching(false);
    setQuery(item.title);
    searchInputRef.current?.blur();
    mapRef.current?.flyTo({ center: [item.lng, item.lat], zoom: 16, duration: 500 });
    void reverseGeocode(item.lat, item.lng);
  };

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const coords = await getCurrentDeviceCoords();
      if (coords) {
        mapRef.current?.flyTo({ center: [coords.lng, coords.lat], zoom: 16.5, duration: 500 });
        await reverseGeocode(coords.lat, coords.lng);
      }
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = () => {
    const cleanNote = landmarkNote.trim();
    const finalLine1 = cleanNote
      ? picked.line1
        ? `${cleanNote}, ${picked.line1}`
        : cleanNote
      : picked.line1 || picked.formattedAddress.split(',').slice(0, 2).join(', ');
    onConfirm({
      ...picked,
      line1: finalLine1,
      city: picked.city || 'Local',
      pincode: picked.pincode || '560001',
    });
    onClose();
  };

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: isMobile
          ? {
              height: '100dvh',
              maxHeight: '100dvh',
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }
          : {
              width: 540,
              maxWidth: '94vw',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-12px 0 36px rgba(15,23,42,0.18)',
            },
      }}
    >
      {/* Map Area + Floating Search Overlay + Center Crosshair */}
      <Box sx={{ position: 'relative', flex: 1, minHeight: 0, bgcolor: '#E2E8F0' }}>
        <Box ref={containerRef} sx={{ width: '100%', height: '100%' }} />

        {/* Fixed Center Crosshair Pin (Uber / Ola / Porter style) */}
        <Box
          sx={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -100%)',
            zIndex: 5,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <Box
            sx={{
              px: 1.1,
              py: 0.35,
              borderRadius: 99,
              bgcolor: '#0F172A',
              color: '#FFFFFF',
              fontSize: '0.68rem',
              fontWeight: 800,
              mb: 0.6,
              boxShadow: '0 4px 12px rgba(15,23,42,0.28)',
              opacity: isPanning ? 0.85 : 1,
            }}
          >
            {isPanning ? 'Move map...' : title}
          </Box>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '50% 50% 50% 0',
              transform: `rotate(-45deg) translateY(${isPanning ? '-6px' : '0px'})`,
              transition: 'transform 160ms ease',
              bgcolor: pinColor,
              border: '3px solid #FFFFFF',
              boxShadow: '0 6px 16px rgba(15,23,42,0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: '#FFFFFF', transform: 'rotate(45deg)' }} />
          </Box>
          <Box
            sx={{
              width: isPanning ? 12 : 16,
              height: 5,
              borderRadius: '50%',
              bgcolor: 'rgba(15,23,42,0.28)',
              mt: 0.4,
              transition: 'width 160ms ease',
            }}
          />
        </Box>

        {/* Floating Top Search Pill */}
        <Box
          sx={{
            position: 'absolute',
            top: 'calc(12px + env(safe-area-inset-top, 0px))',
            left: 12,
            right: 12,
            zIndex: 10,
          }}
        >
          <Paper
            elevation={0}
            sx={{
              px: 1,
              py: 0.5,
              borderRadius: 2.5,
              border: '1px solid #CBD5E1',
              boxShadow: '0 8px 24px -6px rgba(15, 23, 42, 0.16)',
              bgcolor: '#FFFFFF',
            }}
          >
            <Stack direction="row" spacing={0.5} alignItems="center">
              <IconButton size="small" onClick={onClose} aria-label="Back to booking" sx={{ color: '#0F172A' }}>
                <BackIcon fontSize="small" />
              </IconButton>
              <TextField
                fullWidth
                size="small"
                inputRef={searchInputRef}
                placeholder="Search street, area or pincode..."
                value={query}
                onChange={(e) => {
                  suppressNextSearchRef.current = false;
                  setSuggestionsOpen(true);
                  setQuery(e.target.value);
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: 'transparent',
                    '& fieldset': { border: 'none' },
                    '&.Mui-focused': { boxShadow: 'none' },
                  },
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: '#64748B' }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      {searching ? (
                        <CircularProgress size={16} />
                      ) : query ? (
                        <IconButton
                          size="small"
                          onClick={() => {
                            suppressNextSearchRef.current = false;
                            setQuery('');
                            setSuggestions([]);
                            setSuggestionsOpen(false);
                            searchInputRef.current?.focus();
                          }}
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      ) : null}
                    </InputAdornment>
                  ),
                }}
              />
            </Stack>
          </Paper>

          {suggestionsOpen && suggestions.length > 0 && (
            <Paper
              elevation={0}
              sx={{
                mt: 0.75,
                borderRadius: 2.5,
                border: '1px solid #CBD5E1',
                boxShadow: '0 16px 36px -8px rgba(15,23,42,0.22)',
                maxHeight: 248,
                overflowY: 'auto',
                bgcolor: '#FFFFFF',
              }}
            >
              <List disablePadding>
                {suggestions.map((item, idx) => (
                  <ListItemButton
                    key={item.id}
                    onClick={() => handleSelectSuggestion(item)}
                    divider={idx < suggestions.length - 1}
                    sx={{ py: 1.15, px: 1.5, '&:hover': { bgcolor: '#F8FAFC' } }}
                  >
                    <ListItemIcon sx={{ minWidth: 32 }}>
                      <Box
                        sx={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          bgcolor: `${pinColor}16`,
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <PlaceIcon sx={{ fontSize: 15, color: pinColor }} />
                      </Box>
                    </ListItemIcon>
                    <ListItemText
                      primary={item.title}
                      secondary={item.subtitle}
                      primaryTypographyProps={{ fontWeight: 700, fontSize: '0.84rem', color: '#0F172A', noWrap: true }}
                      secondaryTypographyProps={{ fontSize: '0.72rem', color: '#64748B', noWrap: true }}
                    />
                  </ListItemButton>
                ))}
              </List>
            </Paper>
          )}
        </Box>

        {/* GPS Recenter FAB */}
        <IconButton
          aria-label="Use current GPS location"
          onClick={() => void handleLocateMe()}
          disabled={locating}
          sx={{
            position: 'absolute',
            right: 14,
            bottom: 16,
            zIndex: 8,
            width: 46,
            height: 46,
            bgcolor: '#FFFFFF',
            color: '#0F172A',
            boxShadow: '0 6px 18px rgba(15,23,42,0.18)',
            '&:hover': { bgcolor: '#F8FAFC' },
          }}
        >
          {locating ? <CircularProgress size={18} /> : <GpsIcon fontSize="small" />}
        </IconButton>
      </Box>

      {/* Bottom Selected Address + Single Optional Post-Pin Landmark Input */}
      <Box
        sx={{
          p: 2,
          pb: isMobile ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : 2,
          bgcolor: '#FFFFFF',
          borderTop: '1px solid #EAECEF',
          boxShadow: '0 -8px 24px rgba(15,23,42,0.08)',
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.25} alignItems="flex-start">
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2,
                bgcolor: `${pinColor}14`,
                color: pinColor,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                mt: 0.2,
              }}
            >
              <PlaceIcon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography fontWeight={800} fontSize="0.95rem" noWrap>
                {resolvingAddress && !picked.line1
                  ? 'Finding street address...'
                  : picked.line1 || 'Move map to place pin'}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" noWrap>
                {[picked.city, picked.state, picked.pincode].filter(Boolean).join(', ') ||
                  picked.formattedAddress ||
                  'Drag map under pin to refine spot'}
              </Typography>
            </Box>
          </Stack>

          <TextField
            fullWidth
            size="small"
            label="House / Flat / Floor / Gate note (optional)"
            placeholder="e.g. Gate 2, 2nd Floor, near Metro Pillar 14"
            value={landmarkNote}
            onChange={(e) => setLandmarkNote(e.target.value)}
          />

          <Button
            fullWidth
            size="large"
            variant="contained"
            color="secondary"
            startIcon={<ConfirmIcon />}
            disabled={!picked.line1 && !picked.lat}
            onClick={handleConfirm}
            sx={{ fontWeight: 800, minHeight: 46, borderRadius: 2 }}
          >
            {title.toLowerCase().includes('pickup') ? 'Confirm Pickup Location' : 'Confirm Drop Destination'}
          </Button>
        </Stack>
      </Box>
    </Drawer>
  );
}
