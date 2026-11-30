import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  Repeat,
  Search,
  X,
} from 'lucide-react';
import { PinItem, PlaceMatchResult } from '../types/zihinex';
import {
  extractLinkedPinIds,
  formatPinLocationDisplay,
  getPinColorMeta,
  getPinTypeMeta,
} from '../lib/formatters';
import { matchFallbackIstanbulPlace } from '../lib/parser';
import { isRecurringPin } from '../lib/recurrence';

// Aşama C Madde 14: libraries dizisini bileşen dışında sabit tanımla
const GOOGLE_MAPS_LIBRARIES: ('marker' | 'places')[] = ['marker', 'places'];

interface MapCanvasProps {
  pins: PinItem[];
  selectedPinId: string | null;
  hoveredPinId: string | null;
  flyToTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  onSelectPin: (pinId: string, occurrenceDateKey?: string) => void;
  onDoubleClickMapCreatePin: (
    lat: number,
    lng: number,
    placeMeta?: {
      displayName?: string;
      formattedAddress?: string;
      placeId?: string;
    }
  ) => void;
  darkMode: boolean;
  showExpandToggle?: boolean;
  isMapExpanded?: boolean;
  onToggleExpandMap?: () => void;
  compactMode?: boolean;
  showRecurringFilterToggle?: boolean;
  showRecurringPins?: boolean;
  onToggleShowRecurringPins?: () => void;
  externalSearchRequest?: { query: string; ts: number } | null;
  hiddenFilterNotice?: {
    onClearFilters: () => void;
  } | null;
}

const ISTANBUL_CENTER = { lat: 41.0285, lng: 29.005 };

/**
 * Child component inside <Map> that handles:
 * - Initial fitBounds across visible pins (single pin -> center zoom 15; 0 pins -> Istanbul zoom 11)
 * - Camera flights (`panTo` + `setZoom`) ONLY on explicit click (`flyToTarget` or search), NEVER on row hover!
 * - Dashed polylines between linked pins (`[[pin:<id>]]`).
 */
const MapControllerAndLinks: React.FC<{
  pins: PinItem[];
  visibleMapPins: PinItem[];
  flyToTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  internalFlyTarget: {
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null;
  onSelectPin: (pinId: string) => void;
  darkMode: boolean;
  isMapExpanded?: boolean;
}> = ({
  pins,
  visibleMapPins,
  flyToTarget,
  internalFlyTarget,
  onSelectPin,
  darkMode,
  isMapExpanded,
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const hasFittedInitialRef = useRef<string>('');

  // Fit bounds when visible pins list signature changes or when map expands
  const pinsCoordSignature = useMemo(
    () =>
      `${Boolean(isMapExpanded)}::` +
      visibleMapPins
        .map(
          (p) =>
            `${p.id}:${p.konum.koordinat?.lat.toFixed(4)},${p.konum.koordinat?.lng.toFixed(4)}`
        )
        .join('|'),
    [visibleMapPins, isMapExpanded]
  );

  useEffect(() => {
    if (!map || !coreLib) return;
    if (hasFittedInitialRef.current === pinsCoordSignature) return;
    hasFittedInitialRef.current = pinsCoordSignature;

    if (visibleMapPins.length === 0) {
      map.setCenter(ISTANBUL_CENTER);
      map.setZoom(11);
      return;
    }

    if (visibleMapPins.length === 1) {
      const only = visibleMapPins[0].konum.koordinat!;
      map.setCenter(only);
      map.setZoom(15);
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    for (const p of visibleMapPins) {
      if (p.konum.koordinat) {
        bounds.extend(p.konum.koordinat);
      }
    }
    map.fitBounds(bounds, { top: 56, right: 48, bottom: 48, left: 48 });
  }, [map, coreLib, pinsCoordSignature, visibleMapPins]);

  // Smooth flyTo ONLY when explicit flyToTarget is triggered (e.g., clicking a row or saving in Command Palette)
  useEffect(() => {
    if (!map || !flyToTarget) return;
    map.panTo({ lat: flyToTarget.lat, lng: flyToTarget.lng });
    map.setZoom(flyToTarget.zoom ?? 15);
  }, [map, flyToTarget]);

  // Smooth flyTo when user searches a place or clicks "Konumum" inside the map search bar
  useEffect(() => {
    if (!map || !internalFlyTarget) return;
    map.panTo({ lat: internalFlyTarget.lat, lng: internalFlyTarget.lng });
    map.setZoom(internalFlyTarget.zoom ?? 15);
  }, [map, internalFlyTarget]);

  // Compute unique pairs of pins connected via [[pin:<id>]] in their notes (Karar 5)
  const linkedPairs = useMemo(() => {
    const pinMap = new globalThis.Map<string, PinItem>();
    for (const p of pins) {
      if (
        p.durum !== 'arsiv' &&
        p.konum.tur === 'fiziksel' &&
        p.konum.koordinat
      ) {
        pinMap.set(p.id, p);
      }
    }

    const seenKeys = new Set<string>();
    const pairs: { from: PinItem; to: PinItem }[] = [];

    for (const pin of pinMap.values()) {
      const targetIds = extractLinkedPinIds(pin);
      for (const targetId of targetIds) {
        const targetPin = pinMap.get(targetId);
        if (!targetPin) continue;
        const pairKey = [pin.id, targetPin.id].sort().join('::');
        if (!seenKeys.has(pairKey)) {
          seenKeys.add(pairKey);
          pairs.push({ from: pin, to: targetPin });
        }
      }
    }
    return pairs;
  }, [pins]);

  // Render dashed google.maps.Polyline for each linked pin pair
  useEffect(() => {
    if (!map || !mapsLib) return;

    const polylines: Array<InstanceType<typeof mapsLib.Polyline>> = [];
    const lineSymbol = {
      path: 'M 0,-1 0,1',
      strokeOpacity: 0.85,
      strokeWeight: 2,
      scale: 3,
    };

    for (const pair of linkedPairs) {
      if (!pair.from.konum.koordinat || !pair.to.konum.koordinat) continue;
      const poly = new mapsLib.Polyline({
        path: [pair.from.konum.koordinat, pair.to.konum.koordinat],
        strokeOpacity: 0,
        strokeColor: darkMode ? '#9B9A97' : '#787774',
        icons: [
          {
            icon: lineSymbol,
            offset: '0',
            repeat: '12px',
          },
        ],
        map,
        clickable: true,
      });

      poly.addListener('click', () => {
        onSelectPin(pair.to.id);
      });

      polylines.push(poly);
    }

    return () => {
      for (const poly of polylines) {
        poly.setMap(null);
      }
    };
  }, [map, mapsLib, linkedPairs, darkMode, onSelectPin]);

  return null;
};

export const MapCanvas: React.FC<MapCanvasProps> = ({
  pins,
  selectedPinId,
  hoveredPinId,
  flyToTarget,
  onSelectPin,
  onDoubleClickMapCreatePin,
  darkMode,
  showExpandToggle = false,
  isMapExpanded = false,
  onToggleExpandMap,
  compactMode = false,
  showRecurringFilterToggle = false,
  showRecurringPins = true,
  onToggleShowRecurringPins,
  externalSearchRequest = null,
  hiddenFilterNotice = null,
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
  const mapId =
    (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string) || 'DEMO_MAP_ID';

  // Map Search Bar State
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceMatchResult[]>(
    []
  );
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchedPreviewPlace, setSearchedPreviewPlace] =
    useState<PlaceMatchResult | null>(null);
  const [internalFlyTarget, setInternalFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Aşama C Madde 13: Coordinate-less location click ("Haritada bul") populates search bar
  useEffect(() => {
    if (externalSearchRequest && externalSearchRequest.query.trim()) {
      setSearchQuery(externalSearchRequest.query.trim());
      setIsDropdownOpen(true);
    }
  }, [externalSearchRequest]);

  const visibleMapPins = useMemo(
    () =>
      pins.filter(
        (p) =>
          p.durum !== 'arsiv' &&
          p.konum.tur === 'fiziksel' &&
          p.konum.koordinat &&
          typeof p.konum.koordinat.lat === 'number' &&
          typeof p.konum.koordinat.lng === 'number'
      ),
    [pins]
  );

  // Filter existing Zihinex pins matching the search input
  const matchingLocalPins = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (q.length < 2) return [];
    return visibleMapPins
      .filter(
        (p) =>
          p.baslik.toLocaleLowerCase('tr-TR').includes(q) ||
          p.konum.metin.toLocaleLowerCase('tr-TR').includes(q) ||
          (p.taranan_metin || '').toLocaleLowerCase('tr-TR').includes(q) ||
          p.etiketler.some((t) => t.toLocaleLowerCase('tr-TR').includes(q))
      )
      .slice(0, 4);
  }, [searchQuery, visibleMapPins]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(ev.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced Places API search as user types
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setPlaceSuggestions([]);
      setIsSearchingPlaces(false);
      return;
    }

    debounceTimerRef.current = setTimeout(async () => {
      setIsSearchingPlaces(true);
      try {
        const res = await fetch('/api/places-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmed }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          const list: PlaceMatchResult[] = Array.isArray(data.places)
            ? data.places
            : data.place?.matched
            ? [data.place]
            : [];
          setPlaceSuggestions(list);
        } else {
          const fb = matchFallbackIstanbulPlace(trimmed);
          setPlaceSuggestions(fb && fb.matched ? [fb] : []);
        }
      } catch {
        const fb = matchFallbackIstanbulPlace(trimmed);
        setPlaceSuggestions(fb && fb.matched ? [fb] : []);
      } finally {
        setIsSearchingPlaces(false);
      }
    }, 260);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchQuery]);

  const handleSelectPlaceSuggestion = (place: PlaceMatchResult) => {
    if (!place.location) return;
    setSearchedPreviewPlace(place);
    setSearchQuery(place.displayName || place.formattedAddress || '');
    setIsDropdownOpen(false);
    setInternalFlyTarget({
      lat: place.location.lat,
      lng: place.location.lng,
      zoom: 16,
      ts: Date.now(),
    });
  };

  const handleSearchFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    if (placeSuggestions.length > 0 && placeSuggestions[0].location) {
      handleSelectPlaceSuggestion(placeSuggestions[0]);
      return;
    }

    if (matchingLocalPins.length > 0 && matchingLocalPins[0].konum.koordinat) {
      const pin = matchingLocalPins[0];
      onSelectPin(pin.id);
      setInternalFlyTarget({
        lat: pin.konum.koordinat!.lat,
        lng: pin.konum.koordinat!.lng,
        zoom: 16,
        ts: Date.now(),
      });
      setIsDropdownOpen(false);
      return;
    }

    setIsSearchingPlaces(true);
    try {
      const res = await fetch('/api/places-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const first: PlaceMatchResult | undefined =
          data.places?.[0] || (data.place?.matched ? data.place : undefined);
        if (first && first.location) {
          handleSelectPlaceSuggestion(first);
        }
      }
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingUser(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setSearchedPreviewPlace({
          matched: true,
          displayName: 'Mevcut Konumunuz',
          formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          location: { lat, lng },
        });
        setInternalFlyTarget({
          lat,
          lng,
          zoom: 15,
          ts: Date.now(),
        });
      },
      () => {
        setIsLocatingUser(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="relative w-full h-full bg-[#F1F1EF] dark:bg-[#191919] overflow-hidden">
      {/* Top-Right Expand/Collapse Button (⛶) for Bugün View (Aşama 1 Madde 1) */}
      {showExpandToggle && onToggleExpandMap && (
        <button
          type="button"
          onClick={onToggleExpandMap}
          aria-label={isMapExpanded ? 'Haritayı küçült' : 'Haritayı genişlet'}
          title={
            isMapExpanded
              ? 'Haritayı küçült (Önizleme şeridi)'
              : 'Haritayı genişlet (⛶)'
          }
          className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#FBFBFA]/95 dark:bg-[#202020]/95 border border-[#E9E9E7] dark:border-[#333332] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] shadow-sm transition-colors cursor-pointer"
        >
          <span className="text-sm leading-none">⛶</span>
          <span className="hidden sm:inline text-[11px]">
            {isMapExpanded ? 'Küçült' : 'Genişlet'}
          </span>
        </button>
      )}

      {/* Top-Right "Tekrarlananları göster" Filter Toggle on Harita Tab (Madde 5) */}
      {showRecurringFilterToggle && onToggleShowRecurringPins && !compactMode && (
        <button
          type="button"
          onClick={onToggleShowRecurringPins}
          className={`absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-xs font-medium shadow-sm transition-colors cursor-pointer ${
            showRecurringPins
              ? 'bg-[#E7F3F8]/95 dark:bg-[#1E3240]/95 text-[#2383E2] dark:text-[#6EB5FF] border-[#D3E7F2] dark:border-[#2C485C]'
              : 'bg-[#FBFBFA]/95 dark:bg-[#202020]/95 text-[#787774] border-[#E9E9E7] dark:border-[#333332]'
          }`}
          title="Haritada tekrarlayan kayıtları göster / gizle"
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>Tekrarlananları göster</span>
          <span
            className={`w-2 h-2 rounded-full ${
              showRecurringPins ? 'bg-[#2383E2]' : 'bg-[#787774]/40'
            }`}
          />
        </button>
      )}

      {/* Aşama C Madde 13: Hidden-by-filter temporary reveal banner */}
      {hiddenFilterNotice && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-2 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] border border-[#F2D9C2] dark:border-[#5C3D1E] text-xs text-[#D9730D] dark:text-[#F6AD55] shadow-md whitespace-nowrap">
          <span>Bu kayıt filtre nedeniyle gizliydi</span>
          <span>·</span>
          <button
            type="button"
            onClick={hiddenFilterNotice.onClearFilters}
            className="font-semibold underline hover:opacity-85 cursor-pointer"
          >
            Filtreleri temizle
          </button>
        </div>
      )}

      {/* Floating Map Location & Place Search Bar */}
      {!compactMode && (
        <div
          ref={searchContainerRef}
          className="
            absolute top-2.5 left-2.5 right-14 sm:right-auto sm:w-[340px] z-20
            flex flex-col gap-1.5
          "
        >
          <form
            onSubmit={handleSearchFormSubmit}
            className="
              flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px]
              bg-[#FBFBFA]/95 dark:bg-[#202020]/95 backdrop-blur-xs
              border border-[#E9E9E7] dark:border-[#333332]
              shadow-sm focus-within:border-[#2383E2] transition-colors
            "
          >
            {isSearchingPlaces ? (
              <Loader2 className="w-3.5 h-3.5 text-[#2383E2] animate-spin shrink-0" />
            ) : (
              <Search className="w-3.5 h-3.5 text-[#787774] shrink-0" />
            )}

            <input
              type="text"
              value={searchQuery}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder="Haritada konum, mekan veya adres ara..."
              className="flex-1 bg-transparent text-xs text-[#37352F] dark:text-[#EDEDEC] placeholder-[#787774] focus:outline-none min-w-0"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPlaceSuggestions([]);
                  setSearchedPreviewPlace(null);
                }}
                className="p-0.5 rounded text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
                title="Aramayı temizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="h-3.5 w-px bg-[#E9E9E7] dark:bg-[#333332] mx-0.5" />

            <button
              type="button"
              onClick={handleLocateMe}
              disabled={isLocatingUser}
              className="p-1 rounded-[5px] text-[#787774] hover:text-[#2383E2] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors shrink-0"
              title="Mevcut konumuma git"
            >
              <LocateFixed
                className={`w-3.5 h-3.5 ${
                  isLocatingUser ? 'animate-pulse text-[#2383E2]' : ''
                }`}
              />
            </button>
          </form>

          {/* Search Suggestions Dropdown */}
          {isDropdownOpen &&
            searchQuery.trim().length >= 2 &&
            (matchingLocalPins.length > 0 ||
              placeSuggestions.length > 0 ||
              !isSearchingPlaces) && (
              <div className="rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#333332] shadow-lg overflow-hidden max-h-64 overflow-y-auto divide-y divide-[#E9E9E7] dark:divide-[#2F2F2F] text-xs">
                {matchingLocalPins.length > 0 && (
                  <div className="p-1.5 space-y-0.5">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#787774]">
                      Zihinex Kayıtlarınız ({matchingLocalPins.length})
                    </div>
                    {matchingLocalPins.map((pin) => (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => {
                          onSelectPin(pin.id);
                          if (pin.konum.koordinat) {
                            setInternalFlyTarget({
                              lat: pin.konum.koordinat.lat,
                              lng: pin.konum.koordinat.lng,
                              zoom: 16,
                              ts: Date.now(),
                            });
                          }
                          setIsDropdownOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[5px] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] text-left transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm shrink-0">{pin.emoji}</span>
                          <div className="min-w-0">
                            <div className="font-medium text-[#37352F] dark:text-[#EDEDEC] truncate">
                              {pin.baslik}
                            </div>
                            <div className="text-[11px] text-[#787774] truncate">
                              {formatPinLocationDisplay(pin)}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] text-[#2383E2] shrink-0">
                          Pine Git →
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {placeSuggestions.length > 0 && (
                  <div className="p-1.5 space-y-0.5">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#787774]">
                      Harita Konum ve Mekân Sonuçları
                    </div>
                    {placeSuggestions.map((place, idx) => (
                      <div
                        key={`${place.placeId || idx}`}
                        className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-[5px] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPlaceSuggestion(place)}
                          className="flex-1 flex items-start gap-2 min-w-0 text-left"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#2383E2] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-medium text-[#37352F] dark:text-[#EDEDEC] truncate">
                              {place.displayName}
                            </div>
                            {place.formattedAddress &&
                              place.formattedAddress !== place.displayName && (
                                <div className="text-[11px] text-[#787774] truncate">
                                  {place.formattedAddress}
                                </div>
                              )}
                          </div>
                        </button>

                        {place.location && (
                          <button
                            type="button"
                            onClick={() => {
                              onDoubleClickMapCreatePin(
                                place.location!.lat,
                                place.location!.lng,
                                {
                                  displayName: place.displayName,
                                  formattedAddress: place.formattedAddress,
                                  placeId: place.placeId,
                                }
                              );
                              setSearchedPreviewPlace(null);
                              setIsDropdownOpen(false);
                            }}
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold hover:opacity-90"
                            title="Bu konuma yeni Zihinex pini ekle"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Pin Ekle</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!isSearchingPlaces &&
                  matchingLocalPins.length === 0 &&
                  placeSuggestions.length === 0 && (
                    <div className="px-3 py-3 text-center text-[#787774] text-xs">
                      “{searchQuery}” için eşleşen bir konum bulunamadı.
                    </div>
                  )}
              </div>
            )}

          {searchedPreviewPlace && searchedPreviewPlace.location && (
            <div className="p-2.5 rounded-[6px] bg-[#FBFBFA]/95 dark:bg-[#202020]/95 border border-[#2383E2]/50 shadow-md flex items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 min-w-0">
                <Navigation className="w-3.5 h-3.5 text-[#2383E2] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
                    {searchedPreviewPlace.displayName}
                  </div>
                  {searchedPreviewPlace.formattedAddress && (
                    <div className="text-[11px] text-[#787774] truncate">
                      {searchedPreviewPlace.formattedAddress}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onDoubleClickMapCreatePin(
                      searchedPreviewPlace.location!.lat,
                      searchedPreviewPlace.location!.lng,
                      {
                        displayName: searchedPreviewPlace.displayName,
                        formattedAddress: searchedPreviewPlace.formattedAddress,
                        placeId: searchedPreviewPlace.placeId,
                      }
                    );
                    setSearchedPreviewPlace(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#2383E2] text-white font-semibold text-[11px] hover:opacity-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>Pin Ekle</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSearchedPreviewPlace(null)}
                  className="p-1 rounded text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
                  title="Kapat"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <APIProvider
        apiKey={apiKey}
        language="tr"
        region="TR"
        libraries={GOOGLE_MAPS_LIBRARIES}
      >
        <Map
          mapId={mapId}
          defaultCenter={ISTANBUL_CENTER}
          defaultZoom={11}
          gestureHandling="greedy"
          disableDefaultUI={true}
          zoomControl={!compactMode}
          disableDoubleClickZoom={true}
          colorScheme={darkMode ? 'DARK' : 'LIGHT'}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onDblclick={(ev) => {
            const latLng = ev.detail.latLng;
            if (latLng) {
              onDoubleClickMapCreatePin(latLng.lat, latLng.lng);
            }
          }}
          className="w-full h-full"
        >
          <MapControllerAndLinks
            pins={pins}
            visibleMapPins={visibleMapPins}
            flyToTarget={flyToTarget}
            internalFlyTarget={internalFlyTarget}
            onSelectPin={onSelectPin}
            darkMode={darkMode}
            isMapExpanded={isMapExpanded}
          />

          {/* Temporary Preview Marker for Searched Place */}
          {searchedPreviewPlace && searchedPreviewPlace.location && (
            <AdvancedMarker
              position={searchedPreviewPlace.location}
              title={searchedPreviewPlace.displayName}
              zIndex={60}
            >
              <div className="relative flex flex-col items-center">
                <div className="px-2 py-0.5 mb-1 rounded-[5px] bg-[#2383E2] text-white text-[11px] font-semibold shadow-md whitespace-nowrap">
                  📍 {searchedPreviewPlace.displayName}
                </div>
                <div className="w-4 h-4 rounded-full bg-[#2383E2] border-2 border-white shadow-md animate-bounce" />
              </div>
            </AdvancedMarker>
          )}

          {visibleMapPins.map((pin) => {
            const meta = getPinTypeMeta(pin.tip);
            const isSelected = pin.id === selectedPinId;
            const isHovered = pin.id === hoveredPinId;
            const isInbox = pin.durum === 'gelen_kutusu';
            const isCompleted = pin.durum === 'tamamlandi';
            const isRecurring = isRecurringPin(pin);
            // Madde 5: On Map tab, recurring pins due today are vivid; other days are faded
            const isFadedRecurring =
              isRecurring && pin._bugun_sirasi === false;

            return (
              <AdvancedMarker
                key={`${pin.id}-${pin._tekrar_tarihi || 'master'}`}
                position={pin.konum.koordinat!}
                title={pin.baslik}
                zIndex={isSelected ? 50 : isHovered ? 45 : 10}
                onClick={() => onSelectPin(pin.id, pin._tekrar_tarihi)}
              >
                <div
                  className={`group relative flex items-center justify-center w-9 h-9 rounded-full border-2 shadow-sm transition-transform duration-150 cursor-pointer select-none ${
                    isInbox || isFadedRecurring
                      ? 'opacity-45 saturate-50'
                      : 'opacity-100'
                  } ${
                    isSelected || isHovered
                      ? 'scale-125 ring-4 ring-[#2383E2]/35 opacity-100!'
                      : 'hover:scale-110'
                  }`}
                  style={{
                    backgroundColor: isHovered ? '#E7F3F8' : meta.pinHex,
                    borderColor:
                      isSelected || isHovered ? '#2383E2' : meta.pinBorderHex,
                  }}
                >
                  <span
                    className={`text-base leading-none ${
                      isCompleted ? 'grayscale opacity-60' : ''
                    }`}
                  >
                    {pin.emoji || meta.defaultEmoji}
                  </span>

                  {/* Recurring ↻ Badge on Pin (Madde 5) */}
                  {isRecurring && (
                    <span
                      className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#2383E2] text-white text-[10px] font-bold flex items-center justify-center border border-white dark:border-[#202020] shadow-2xs"
                      title={
                        pin._bugun_sirasi
                          ? 'Tekrarlayan kayıt (Bugün sırası)'
                          : 'Tekrarlayan kayıt (Başka gün)'
                      }
                    >
                      ↻
                    </span>
                  )}

                  {/* Priority P1 Dot Indicator */}
                  {pin.oncelik === 'P1' && !isCompleted && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D44C47] border border-white dark:border-[#202020]" />
                  )}

                  {/* Floating Title Pill on Hover / Select */}
                  <div
                    className={`pointer-events-none absolute bottom-full mb-1.5 px-2 py-0.5 rounded-[6px] bg-[#37352F] text-white text-[11px] font-medium whitespace-nowrap shadow-sm transition-opacity duration-150 ${
                      isSelected || isHovered
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {isRecurring ? '↻ ' : ''}
                    {pin.baslik.length > 34
                      ? `${pin.baslik.slice(0, 34)}…`
                      : pin.baslik}
                  </div>
                </div>
              </AdvancedMarker>
            );
          })}
        </Map>
      </APIProvider>
    </div>
  );
};
