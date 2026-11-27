import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, Star } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS } from '../data/puneSeedData';
import type { NearbyPlace, PlaceCategory } from '../types/citypulse';
import { haversineKm } from '../utils/analytics';

const PLACE_CATEGORIES: PlaceCategory[] = [
  'Healthcare',
  'Public transport',
  'Parking',
  'Emergency services',
  'Food',
  'Shopping',
  'Events',
  'ATMs',
  'Repairs',
];

export function NearMeView() {
  const { selectedArea, places: curatedPlaces, events } = useCityPulse();
  const [category, setCategory] = useState<PlaceCategory>('Healthcare');
  const [origin, setOrigin] = useState<{ lat: number; lng: number; label: string }>(() => {
    const areaObj = PUNE_AREAS.find((a) => a.name === selectedArea) || PUNE_AREAS[0];
    return { lat: areaObj.lat, lng: areaObj.lng, label: areaObj.name };
  });

  const [osmPlaces, setOsmPlaces] = useState<NearbyPlace[]>([]);
  const [osmSource, setOsmSource] = useState<string>('loading');
  const [loading, setLoading] = useState(false);

  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const areaObj = PUNE_AREAS.find((a) => a.name === selectedArea);
    if (areaObj) {
      setOrigin({ lat: areaObj.lat, lng: areaObj.lng, label: areaObj.name });
    }
  }, [selectedArea]);

  useEffect(() => {
    let cancelled = false;
    async function loadOsm() {
      if (category === 'Events') {
        setOsmPlaces([]);
        setOsmSource('events-dataset');
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(
          `/api/places/nearby?lat=${origin.lat}&lng=${origin.lng}&category=${encodeURIComponent(category)}&radius=3500`
        );
        if (res.ok && !cancelled) {
          const json = (await res.json()) as { places: NearbyPlace[]; dataSource: string };
          setOsmPlaces(json.places || []);
          setOsmSource(json.dataSource || 'live-osm');
        }
      } catch {
        if (!cancelled) {
          setOsmPlaces([]);
          setOsmSource('osm-unavailable');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadOsm();
    return () => {
      cancelled = true;
    };
  }, [origin.lat, origin.lng, category]);

  const results = useMemo(() => {
    if (category === 'Events') {
      return events
        .map((ev) => ({
          placeId: ev.eventId,
          city: 'Pune',
          name: ev.name,
          category: 'Events' as PlaceCategory,
          area: ev.area,
          address: `${ev.location} · ${ev.date} ${ev.time}`,
          latitude: ev.latitude,
          longitude: ev.longitude,
          rating: null,
          distanceKm: Math.round(haversineKm(origin.lat, origin.lng, ev.latitude, ev.longitude) * 100) / 100,
          dataSource: ev.dataSource === 'user' ? 'Live event listing' : 'Sample event dataset',
        }))
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }

    if (osmPlaces.length > 0) {
      return osmPlaces;
    }

    // Fallback to curated Pune dataset sorted by distance
    return curatedPlaces
      .filter((p) => p.category === category)
      .map((p) => ({
        ...p,
        distanceKm: Math.round(haversineKm(origin.lat, origin.lng, p.latitude, p.longitude) * 100) / 100,
      }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }, [category, events, osmPlaces, curatedPlaces, origin.lat, origin.lng]);

  // Leaflet map setup
  useEffect(() => {
    if (!mapRef.current || mapInstRef.current) return;
    const map = L.map(mapRef.current, { center: [origin.lat, origin.lng], zoom: 13 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapInstRef.current = map;
    layerRef.current = group;

    return () => {
      map.remove();
      mapInstRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    map.setView([origin.lat, origin.lng], 13);
    group.clearLayers();

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    // User reference marker
    L.circleMarker([origin.lat, origin.lng], {
      radius: 8,
      color: '#FFFFFF',
      fillColor: '#2563EB',
      fillOpacity: 1,
      weight: 2.5,
    })
      .bindPopup(`<strong>Search Origin: ${esc(origin.label)}</strong>`)
      .addTo(group);

    results.forEach((p) => {
      L.circleMarker([p.latitude, p.longitude], {
        radius: 7,
        color: '#FFFFFF',
        fillColor: '#0D9488',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(
          `<div><strong>${esc(p.name)}</strong><br/><span style="font-size:12px">${esc(p.address)}</span><br/><span style="font-size:11px;color:#64748B">${p.distanceKm ?? '?'} km away</span></div>`
        )
        .addTo(group);
    });
  }, [origin, results]);

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setOrigin({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: 'Current GPS Location',
      });
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              What&apos;s Near Me · {origin.label}
            </h2>
            <p className="text-xs text-slate-500">
              {osmPlaces.length > 0
                ? 'Live OpenStreetMap Overpass query around your selected coordinate'
                : osmSource === 'events-dataset'
                  ? 'Sorted from Pune Event Discovery listings'
                  : 'Curated Pune Places dataset fallback (OpenStreetMap returned 0 results or timed out)'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Use My GPS
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PLACE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                category === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Querying OpenStreetMap places...</div>
          ) : results.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No {category.toLowerCase()} listings found within 3.5 km of {origin.label}. Try another Pune locality or category.
            </div>
          ) : (
            results.map((place) => (
              <div key={place.placeId} className="p-4 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{place.name}</div>
                  <div className="text-xs text-slate-500 truncate">{place.address}</div>
                  <div className="text-[11px] text-slate-400">
                    {place.area} · {place.dataSource === 'live-osm' ? 'Live OpenStreetMap' : place.dataSource}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                    {place.distanceKm !== undefined ? `${place.distanceKm} km` : '—'}
                  </div>
                  {place.rating ? (
                    <div className="inline-flex items-center gap-1 text-[11px] text-amber-700 tabular-nums">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      {place.rating}
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div ref={mapRef} className="w-full h-[460px]" />
        </div>
      </div>
    </div>
  );
}
