"use client";
import { useState } from "react";
import { useEffect, useRef, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./public-experience/search.css";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";
import type { MapListing } from "./map-view";
import { wrapLongitude } from "@/lib/geo";
import type { Bounds, Point } from "@/lib/geo";
import { monthlyPrice, roomsLabel } from "./listing-card";
import {
  useListingObservation,
  observationsAllowed,
} from "./use-listing-observation";
type Props = {
  listings: MapListing[];
  observeSearch?: boolean;
  selectedId?: string | null;
  onSelectListing?: (id: string | null) => void;
  onViewport?: (bounds: Bounds | null) => void;
  fitKey?: string;
  bounds?: Bounds;
  reference?: Point;
};
function Viewport({
  listings,
  onViewport,
  fitKey,
  bounds,
  reference,
}: {
  listings: MapListing[];
  onViewport?: Props["onViewport"];
  fitKey?: string;
  bounds?: Bounds;
  reference?: Point;
}) {
  const map = useMap(),
    fitted = useRef<string | null>(null);
  useMapEvents({
    moveend() {
      const b = map.getBounds();
      const west = wrapLongitude(b.getWest()),
        east = wrapLongitude(b.getEast());
      if (b.getEast() - b.getWest() >= 180) {
        onViewport?.(null);
        return;
      }
      if (west !== east)
        onViewport?.({
          south: Math.max(-85, b.getSouth()),
          north: Math.min(85, b.getNorth()),
          west,
          east,
        });
    },
  });
  useEffect(() => {
    const key = fitKey ?? "initial";
    if (fitted.current === key) return;
    if (bounds) {
      map.fitBounds(
        [
          [bounds.south, bounds.west],
          [
            bounds.north,
            bounds.east < bounds.west ? bounds.east + 360 : bounds.east,
          ],
        ],
        { animate: false },
      );
      fitted.current = key;
    } else if (listings.length) {
      map.fitBounds(L.latLngBounds(listings.map((l) => [l.lat, l.lng])), {
        padding: [45, 45],
        maxZoom: 13,
        animate: false,
      });
      fitted.current = key;
    } else if (reference) {
      map.setView([reference.latitude, reference.longitude], 11, {
        animate: false,
      });
      fitted.current = key;
    }
  }, [map, listings, bounds, reference, fitKey]);
  return null;
}
function MapAppearances({
  listings,
  selectedId,
}: {
  listings: MapListing[];
  selectedId?: string | null;
}) {
  const map = useMap(),
    record = useListingObservation("impressions"),
    [revision, setRevision] = useState(0);
  const inView = useRef(false);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    const observer = new IntersectionObserver(
      (entries) => {
        inView.current = entries.some(
          (e) => e.isIntersecting && e.intersectionRatio >= 0.5,
        );
        refresh();
      },
      { threshold: 0.5 },
    );
    observer.observe(map.getContainer());
    document.addEventListener("visibilitychange", refresh);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [map]);
  useMapEvents({
    moveend: () => setRevision((n) => n + 1),
    zoomend: () => setRevision((n) => n + 1),
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!inView.current || !observationsAllowed()) return;
      const rectangle = map.getContainer().getBoundingClientRect();
      if (
        rectangle.width <= 0 ||
        rectangle.height <= 0 ||
        rectangle.bottom <= 0 ||
        rectangle.top >= window.innerHeight ||
        rectangle.right <= 0 ||
        rectangle.left >= window.innerWidth
      )
        return;
      const counts = new Map<string, number>();
      for (const l of listings) {
        const key = `${l.lat},${l.lng}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      record(
        listings
          .filter(
            (l) =>
              (counts.get(`${l.lat},${l.lng}`) === 1 || l.id === selectedId) &&
              map.getBounds().contains([l.lat, l.lng]),
          )
          .map((l) => l.id),
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [map, listings, selectedId, revision, record]);
  return null;
}
export default function LeafletMapInner(p: Props) {
  const groups = useMemo(() => {
    const groups = new Map<string, MapListing[]>();
    for (const l of p.listings) {
      const key = `${l.lat},${l.lng}`;
      groups.set(key, [...(groups.get(key) ?? []), l]);
    }
    return [...groups.entries()];
  }, [p.listings]);
  const selected = p.listings.find((l) => l.id === p.selectedId),
    group = selected
      ? (groups.find(([, rows]) =>
          rows.some((r) => r.id === selected.id),
        )?.[1] ?? [])
      : [];
  const index = selected ? group.findIndex((l) => l.id === selected.id) : 0;
  return (
    <MapContainer
      center={[39.5, -98.35]}
      zoom={4}
      scrollWheelZoom
      zoomControl={false}
      style={{ width: "100%", height: "100%", borderRadius: "0.75rem" }}
      className="z-0"
      worldCopyJump
    >
      <ZoomControl position="topright" />
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      {p.observeSearch && (
        <MapAppearances listings={p.listings} selectedId={p.selectedId} />
      )}
      <Viewport
        listings={p.listings}
        onViewport={p.onViewport}
        fitKey={p.fitKey}
        bounds={p.bounds}
        reference={p.reference}
      />
      {p.reference && (
        <Circle
          center={[p.reference.latitude, p.reference.longitude]}
          radius={100}
          pathOptions={{
            color: "#222",
            weight: 2,
            fillColor: "#fff",
            fillOpacity: 0.9,
          }}
        />
      )}
      {groups.map(([key, rows]) => {
        const active = rows.some((r) => r.id === p.selectedId),
          price = Math.min(...rows.map((r) => r.price));
        const icon = L.divIcon({
          className: "w-map-pin-icon",
          html: `<span class="w-map-pin" data-active="${active}">${monthlyPrice(Math.round(price))}${rows.length > 1 ? ` +${rows.length - 1}` : ""}</span>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        return (
          <Marker
            key={key}
            position={[rows[0].lat, rows[0].lng]}
            icon={icon}
            title={`${rows.length} loaded ${rows.length === 1 ? "rental" : "rentals"} in this approximate area`}
            eventHandlers={{
              click: () => p.onSelectListing?.(active ? null : rows[0].id),
            }}
          />
        );
      })}
      {selected && (
        <>
          <Circle
            center={[selected.lat, selected.lng]}
            radius={800}
            pathOptions={{
              color: "#222",
              weight: 1,
              fillColor: "#222",
              fillOpacity: 0.06,
            }}
          />
          <Popup
            position={[selected.lat, selected.lng]}
            closeButton={false}
            autoPan
          >
            <div className="w-map-popup">
              <div className="w-map-popup-head">
                <strong>{selected.title}</strong>
                <button
                  type="button"
                  className="w-icon-button"
                  aria-label="Close map listing"
                  onClick={() => p.onSelectListing?.(null)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p>
                {selected.city}, {selected.state}
              </p>
              <p className="w-map-popup-price">
                {monthlyPrice(selected.price)} / month ·{" "}
                {roomsLabel(selected.bedrooms)} · {selected.bathrooms} ba
              </p>
              <p>Approximate area. The exact address is private.</p>
              {group.length > 1 && (
                <div className="w-map-popup-group">
                  <button
                    type="button"
                    className="w-icon-button"
                    aria-label="Previous listing in map group"
                    onClick={() =>
                      p.onSelectListing?.(
                        group[(index - 1 + group.length) % group.length].id,
                      )
                    }
                  >
                    <CaretLeft size={14} aria-hidden="true" />
                  </button>
                  <span>
                    {index + 1} of {group.length} here
                  </span>
                  <button
                    type="button"
                    className="w-icon-button"
                    aria-label="Next listing in map group"
                    onClick={() =>
                      p.onSelectListing?.(group[(index + 1) % group.length].id)
                    }
                  >
                    <CaretRight size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
              <a
                href={selected.href ?? `/listings/${selected.id}`}
                className="w-black-button"
              >
                View listing
              </a>
            </div>
          </Popup>
        </>
      )}
    </MapContainer>
  );
}
