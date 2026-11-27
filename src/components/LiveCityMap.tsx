import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, Search } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS, REPORT_CATEGORY_META } from '../data/puneSeedData';
import { formatRelativeTime } from '../utils/analytics';

type MapLayerFilter = 'all' | 'issues' | 'hotspots' | 'traffic' | 'events' | 'services' | 'parking';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function LiveCityMap({
  pickerMode = false,
  pickedCoords,
  onPickLocation,
  heightClass = 'h-[560px]',
}: {
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickLocation?: (lat: number, lng: number, nearestArea: string) => void;
  heightClass?: string;
}) {
  const { reports, traffic, events, places, hotspots, selectedArea } = useCityPulse();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);

  const [filter, setFilter] = useState<MapLayerFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [geoStatus, setGeoStatus] = useState('');

  const areaCenter = useMemo(
    () => PUNE_AREAS.find((a) => a.name === selectedArea) || PUNE_AREAS[0],
    [selectedArea]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [areaCenter.lat, areaCenter.lng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Recenter when selected Pune locality changes (non-picker mode)
  useEffect(() => {
    if (!mapInstanceRef.current || pickerMode) return;
    mapInstanceRef.current.setView([areaCenter.lat, areaCenter.lng], 13, { animate: true });
  }, [areaCenter.lat, areaCenter.lng, pickerMode]);

  // Picker mode click handler
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !pickerMode || !onPickLocation) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      let nearest = PUNE_AREAS[0].name;
      let bestDist = Infinity;
      for (const a of PUNE_AREAS) {
        const d = Math.hypot(a.lat - lat, a.lng - lng);
        if (d < bestDist) {
          bestDist = d;
          nearest = a.name;
        }
      }
      onPickLocation(Number(lat.toFixed(6)), Number(lng.toFixed(6)), nearest);
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickerMode, onPickLocation]);

  // Render picked pin marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.remove();
      pickerMarkerRef.current = null;
    }

    if (pickerMode && pickedCoords) {
      const marker = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 10,
        color: '#1D4ED8',
        fillColor: '#2563EB',
        fillOpacity: 0.9,
        weight: 3,
      }).addTo(map);
      marker.bindPopup('<strong>Selected Report Location</strong>').openPopup();
      pickerMarkerRef.current = marker;
    }
  }, [pickerMode, pickedCoords]);

  // Render filtered Pune markers & hotspots
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = (text: string) => !q || text.toLowerCase().includes(q);

    // 1. Hotspots
    if (filter === 'all' || filter === 'hotspots') {
      hotspots.forEach((h) => {
        if (h.count < 2) return;
        if (!matchesSearch(`${h.area} ${h.topCategory}`)) return;
        const circle = L.circle([h.centerLat, h.centerLng], {
          radius: h.radiusMeters,
          color: '#DC2626',
          fillColor: '#EF4444',
          fillOpacity: 0.12,
          weight: 1.5,
          dashArray: '4 4',
        });
        circle.bindPopup(
          `<div style="min-width:190px">
            <div style="font-size:11px;color:#B91C1C;font-weight:600">Hotspot Rank #${h.rank}</div>
            <div style="font-size:14px;font-weight:600;margin-top:2px">${escapeHtml(h.area)}</div>
            <div style="font-size:12px;color:#475569;margin-top:4px">${h.count} total reports (${h.activeCount} unresolved)</div>
            <div style="font-size:12px;color:#475569">Dominant issue: ${escapeHtml(h.topCategory.replace('_', ' '))}</div>
          </div>`
        );
        circle.addTo(group);
      });
    }

    // 2. Civic Reports
    if (filter === 'all' || filter === 'issues') {
      reports
        .filter((r) => r.status !== 'Rejected')
        .forEach((r) => {
          if (!matchesSearch(`${r.reportId} ${r.category} ${r.area} ${r.description} ${r.address}`)) return;
          const meta = REPORT_CATEGORY_META[r.category];
          const marker = L.circleMarker([r.latitude, r.longitude], {
            radius: 7,
            color: '#FFFFFF',
            fillColor: meta?.color || '#DC2626',
            fillOpacity: 0.95,
            weight: 2,
          });
          marker.bindPopup(
            `<div style="min-width:210px">
              <div style="font-size:11px;color:#64748B">#${escapeHtml(r.reportId)} · ${escapeHtml(meta?.label || r.category)}</div>
              <div style="font-size:13px;font-weight:600;margin-top:2px">${escapeHtml(r.area)}</div>
              <div style="font-size:12px;color:#334155;margin-top:4px">${escapeHtml(r.description)}</div>
              <div style="font-size:11px;color:#64748B;margin-top:6px">
                Status: <strong>${escapeHtml(r.status)}</strong> · ${escapeHtml(formatRelativeTime(r.createdAt))}
              </div>
              <div style="font-size:11px;color:#94A3B8;margin-top:2px">
                ${r.dataSource === 'sample' ? 'Sample baseline report' : 'Live citizen report'}
              </div>
            </div>`
          );
          marker.addTo(group);
        });
    }

    // 3. Traffic Corridors
    if (filter === 'all' || filter === 'traffic') {
      traffic.forEach((t) => {
        if (!matchesSearch(`${t.corridor} ${t.area} ${t.reason}`)) return;
        const fillColor =
          t.trafficLevel === 'Heavy' ? '#B91C1C' : t.trafficLevel === 'Moderate' ? '#D97706' : '#16A34A';
        const marker = L.circleMarker([t.latitude, t.longitude], {
          radius: 8,
          color: '#0F172A',
          fillColor,
          fillOpacity: 0.85,
          weight: 1.5,
        });
        marker.bindPopup(
          `<div style="min-width:210px">
            <div style="font-size:11px;color:#64748B">Traffic Corridor · ${escapeHtml(t.trafficLevel)}</div>
            <div style="font-size:13px;font-weight:600;margin-top:2px">${escapeHtml(t.corridor)}</div>
            <div style="font-size:12px;color:#334155;margin-top:4px">${escapeHtml(t.reason)}</div>
            <div style="font-size:11px;color:#475569;margin-top:5px">Delay: ${escapeHtml(t.expectedDuration)}</div>
            <div style="font-size:11px;color:#475569">Alt route: ${escapeHtml(t.alternativeRoute)}</div>
          </div>`
        );
        marker.addTo(group);
      });
    }

    // 4. Events
    if (filter === 'all' || filter === 'events') {
      events.forEach((ev) => {
        if (!matchesSearch(`${ev.name} ${ev.area} ${ev.location} ${ev.category}`)) return;
        const marker = L.circleMarker([ev.latitude, ev.longitude], {
          radius: 7,
          color: '#FFFFFF',
          fillColor: '#7C3AED',
          fillOpacity: 0.9,
          weight: 2,
        });
        marker.bindPopup(
          `<div style="min-width:210px">
            <div style="font-size:11px;color:#6D28D9">Event · ${escapeHtml(ev.category)}</div>
            <div style="font-size:13px;font-weight:600;margin-top:2px">${escapeHtml(ev.name)}</div>
            <div style="font-size:12px;color:#334155;margin-top:4px">${escapeHtml(ev.location)} (${escapeHtml(ev.area)})</div>
            <div style="font-size:11px;color:#475569;margin-top:5px">
              ${escapeHtml(ev.date)} at ${escapeHtml(ev.time)} · Expected crowd: <strong>${escapeHtml(ev.expectedCrowd)}</strong>
            </div>
          </div>`
        );
        marker.addTo(group);
      });
    }

    // 5. Services & Parking
    if (filter === 'all' || filter === 'services' || filter === 'parking') {
      places.forEach((p) => {
        if (filter === 'parking' && p.category !== 'Parking') return;
        if (filter === 'services' && p.category === 'Parking') return;
        if (!matchesSearch(`${p.name} ${p.area} ${p.category}`)) return;
        const color = p.category === 'Parking' ? '#0284C7' : '#0D9488';
        const marker = L.circleMarker([p.latitude, p.longitude], {
          radius: 6,
          color: '#FFFFFF',
          fillColor: color,
          fillOpacity: 0.9,
          weight: 1.5,
        });
        marker.bindPopup(
          `<div style="min-width:190px">
            <div style="font-size:11px;color:#0F766E">${escapeHtml(p.category)}</div>
            <div style="font-size:13px;font-weight:600;margin-top:2px">${escapeHtml(p.name)}</div>
            <div style="font-size:12px;color:#475569;margin-top:3px">${escapeHtml(p.address)}</div>
            <div style="font-size:11px;color:#64748B;margin-top:4px">Area: ${escapeHtml(p.area)}${p.rating ? ` · Rating ${p.rating}/5` : ''}</div>
          </div>`
        );
        marker.addTo(group);
      });
    }
  }, [filter, searchQuery, reports, traffic, events, places, hotspots]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGeoStatus('Requesting GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        mapInstanceRef.current?.setView([latitude, longitude], 15, { animate: true });
        if (pickerMode && onPickLocation) {
          let nearest = PUNE_AREAS[0].name;
          let bestDist = Infinity;
          for (const a of PUNE_AREAS) {
            const d = Math.hypot(a.lat - latitude, a.lng - longitude);
            if (d < bestDist) {
              bestDist = d;
              nearest = a.name;
            }
          }
          onPickLocation(Number(latitude.toFixed(6)), Number(longitude.toFixed(6)), nearest);
        }
        setGeoStatus(`Centered on GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
      },
      () => {
        setGeoStatus('Location permission denied. Click on the map or select a Pune locality.');
      }
    );
  };

  return (
    <div className="space-y-4">
      {!pickerMode && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All Layers' },
                { id: 'issues', label: 'Civic Issues' },
                { id: 'hotspots', label: 'Hotspots' },
                { id: 'traffic', label: 'Traffic' },
                { id: 'events', label: 'Events' },
                { id: 'services', label: 'Hospitals & Services' },
                { id: 'parking', label: 'Parking' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area, #CP1021, event..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={handleLocateMe}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              My Location
            </button>
          </div>
        </div>
      )}

      {pickerMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>Click anywhere on the Pune map to drop a pin, or use GPS.</span>
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Use Current GPS
          </button>
        </div>
      )}

      {geoStatus && <div className="text-xs text-slate-500">{geoStatus}</div>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div ref={mapContainerRef} className={`w-full ${heightClass}`} />
        {!pickerMode && (
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Pothole / Signal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" /> Garbage / Moderate Traffic
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" /> Events
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" /> Healthcare & Services
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" /> Parking
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border border-dashed border-red-600 bg-red-500/15 inline-block" /> Hotspot Zone
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
