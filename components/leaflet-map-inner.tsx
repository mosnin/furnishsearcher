"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Search } from "lucide-react";
import type { MapPoint } from "@/components/search/geo";
import type { Bounds } from "@/components/search/search-params";
import { formatPrice } from "@/lib/utils";

export interface LeafletMapProps {
  points: MapPoint[];
  selectedId?: string | null;
  hoveredId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Shows "Search this area" after the user pans or zooms. */
  onSearchArea?: (bounds: Bounds) => void;
  /** Refit to the points whenever this key changes (e.g. the result set). */
  fitKey?: string;
  /** When set, the map starts on these bounds and does not auto-fit. */
  bounds?: Bounds | null;
}

// Tile provider is configurable; OSM's public server is fine for development only.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type PinState = "default" | "hover" | "selected";
const iconCache = new Map<string, L.DivIcon>();

/** Price-pill marker, centered on the point, brand colors from CSS tokens. Memoized by (price, state). */
function priceIcon(price: number, state: PinState): L.DivIcon {
  const key = `${price}|${state}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const active = state !== "default";
  const html = `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%) scale(${state === "selected" ? 1.12 : 1});transition:transform var(--dur-base) var(--ease-out-expo);background:${active ? "hsl(var(--primary))" : "hsl(var(--card))"};color:${active ? "hsl(var(--primary-foreground))" : "hsl(var(--foreground))"};border:1px solid ${active ? "hsl(var(--primary))" : "hsl(var(--border))"};border-radius:9999px;padding:4px 10px;font:600 12px/1.2 system-ui,-apple-system,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(15,23,42,${active ? 0.3 : 0.18});cursor:pointer">${formatPrice(price)}</div>`;
  const icon = L.divIcon({ className: "", html, iconSize: [0, 0], iconAnchor: [0, 0], popupAnchor: [0, -14] });
  iconCache.set(key, icon);
  return icon;
}

const toBounds = (b: L.LatLngBounds): Bounds => ({
  north: b.getNorth(),
  south: b.getSouth(),
  east: b.getEast(),
  west: b.getWest(),
});

function MapController({
  points,
  fitKey,
  bounds,
  programmaticRef,
  onUserMove,
}: {
  points: MapPoint[];
  fitKey?: string;
  bounds?: Bounds | null;
  programmaticRef: React.RefObject<boolean>;
  onUserMove: () => void;
}) {
  const map = useMap();

  // Keep tiles correct when the container changes size (view toggles, sheets).
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);

  // Initial view from URL bounds.
  useEffect(() => {
    if (!bounds) return;
    programmaticRef.current = true;
    map.fitBounds(
      [
        [bounds.south, bounds.west],
        [bounds.north, bounds.east],
      ],
      { animate: false }
    );
    window.setTimeout(() => (programmaticRef.current = false), 50);
    // Only on mount: later bounds come from the user moving the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refit when the result set changes, unless the user is searching a drawn area.
  useEffect(() => {
    // While a map area is applied the user owns the viewport; once it is cleared
    // (chip removed) the next result set refits again.
    if (bounds) return;
    if (points.length === 0) return;
    programmaticRef.current = true;
    const ll = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(ll, { padding: [48, 48], maxZoom: 13, animate: false });
    window.setTimeout(() => (programmaticRef.current = false), 50);
    // points are keyed by fitKey on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);

  useMapEvents({
    dragend: () => onUserMove(),
    zoomend: () => {
      if (!programmaticRef.current) onUserMove();
    },
  });
  return null;
}

function SearchAreaButton({ onSearch }: { onSearch: (b: Bounds) => void }) {
  const map = useMap();
  return (
    <button
      type="button"
      onClick={() => onSearch(toBounds(map.getBounds()))}
      className="press absolute left-1/2 top-3 z-[500] inline-flex h-10 -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground shadow-md transition-colors duration-fast hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Search className="h-4 w-4" aria-hidden="true" />
      Search this area
    </button>
  );
}

export default function LeafletMapInner({
  points,
  selectedId = null,
  hoveredId = null,
  onSelect,
  onSearchArea,
  fitKey,
  bounds,
}: LeafletMapProps) {
  const markers = useRef(new Map<string, L.Marker>());
  const openId = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(selectedId);
  const programmaticRef = useRef(false);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  // Selection (from a pin click or the list) opens that pin's popup.
  useEffect(() => {
    if (!selectedId) return;
    const m = markers.current.get(selectedId);
    if (!m) return;
    m.openPopup();
  }, [selectedId]);

  // Hovering a card previews its popup; leaving restores the selection.
  useEffect(() => {
    if (hoveredId) {
      markers.current.get(hoveredId)?.openPopup();
      return;
    }
    const sel = selectedRef.current;
    if (sel) markers.current.get(sel)?.openPopup();
    else if (openId.current) markers.current.get(openId.current)?.closePopup();
  }, [hoveredId]);

  const center = useMemo<[number, number]>(() => [39.5, -98.35], []);

  return (
    <div className="relative h-full w-full">
      <MapContainer center={center} zoom={4} scrollWheelZoom className="h-full w-full" style={{ background: "hsl(var(--muted))" }}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        <MapController
          points={points}
          fitKey={fitKey}
          bounds={bounds}
          programmaticRef={programmaticRef}
          onUserMove={() => setMoved(true)}
        />
        {onSearchArea && moved && (
          <SearchAreaButton
            onSearch={(b) => {
              setMoved(false);
              onSearchArea(b);
            }}
          />
        )}
        {points.map((p) => {
          const state: PinState = p.id === selectedId ? "selected" : p.id === hoveredId ? "hover" : "default";
          return (
            <Marker
              key={p.id}
              position={[p.lat, p.lng]}
              icon={priceIcon(p.price, state)}
              zIndexOffset={state === "default" ? 0 : 1000}
              keyboard
              title={`${p.title}, ${formatPrice(p.price)} per month`}
              ref={(m) => {
                if (m) markers.current.set(p.id, m);
                else markers.current.delete(p.id);
              }}
              eventHandlers={{
                click: () => onSelect?.(p.id),
                popupopen: () => {
                  openId.current = p.id;
                },
                popupclose: () => {
                  if (openId.current === p.id) openId.current = null;
                  // Defer: when switching pins, the next popup opens in the same task.
                  window.setTimeout(() => {
                    if (openId.current === null && selectedRef.current === p.id) onSelect?.(null);
                  }, 0);
                },
              }}
            >
              <Popup closeButton={false} autoPan={state === "selected"} minWidth={220} maxWidth={240}>
                <Link href={`/listings/${p.id}`} className="block w-[220px] text-foreground no-underline">
                  {p.photo && (
                    <span className="relative mb-2 block aspect-[16/10] w-full overflow-hidden rounded-lg bg-muted">
                      <Image src={p.photo} alt="" fill sizes="220px" className="object-cover" />
                    </span>
                  )}
                  <span className="block truncate text-sm font-semibold">{p.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {p.city}, {p.state} · {p.bedrooms === 0 ? "Studio" : `${p.bedrooms} bd`} · {p.bathrooms} ba
                  </span>
                  <span className="mt-1 block text-sm font-semibold">
                    {formatPrice(p.price)}
                    <span className="font-normal text-muted-foreground"> /mo</span>
                  </span>
                  {p.approximate && <span className="mt-1 block text-[11px] text-muted-foreground">Approximate area</span>}
                </Link>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
