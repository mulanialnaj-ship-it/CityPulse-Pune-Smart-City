import React, { useMemo, useState } from 'react';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import type { EventCategory } from '../types/citypulse';
import { predictEventCrowd } from '../utils/analytics';

const EVENT_CATEGORIES: Array<{ id: 'all' | EventCategory; label: string }> = [
  { id: 'all', label: 'All Events' },
  { id: 'college', label: 'College' },
  { id: 'exhibition', label: 'Exhibitions' },
  { id: 'sports', label: 'Sports' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'concert', label: 'Concerts' },
  { id: 'festival', label: 'Festivals' },
  { id: 'market', label: 'Markets' },
];

export function EventsView() {
  const { events, effectiveRole, setActiveView } = useCityPulse();
  const [catFilter, setCatFilter] = useState<'all' | EventCategory>('all');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return events.filter((e) => (catFilter === 'all' ? true : e.category === catFilter));
  }, [events, catFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Local Event Discovery & Crowd Intelligence
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Crowd levels (Low / Medium / High) are predicted using event type, Pune locality density, day, time, and entry fee.
          </p>
        </div>

        {(effectiveRole === 'organizer' || effectiveRole === 'admin') && (
          <button
            type="button"
            onClick={() => setActiveView('organizer')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap self-start"
          >
            Manage / Add Events
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {EVENT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              catFilter === c.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((ev) => {
          const crowdColor =
            ev.expectedCrowd === 'High'
              ? 'text-red-700'
              : ev.expectedCrowd === 'Medium'
                ? 'text-amber-700'
                : 'text-emerald-700';

          const explanation = predictEventCrowd({
            category: ev.category,
            area: ev.area,
            date: ev.date,
            time: ev.time,
            entryFee: ev.entryFee,
          });
          const expanded = selectedEventId === ev.eventId;

          return (
            <article
              key={ev.eventId}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="capitalize">
                    {ev.category} · {ev.area}
                  </span>
                  <span>
                    {ev.dataSource === 'sample' ? 'Sample Pune listing' : 'Organizer submitted'}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900">{ev.name}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{ev.description}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {ev.location}
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    {ev.date} · {ev.time}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-600">
                    Entry Fee: <strong className="font-medium text-slate-900">{ev.entryFee}</strong> · Venue Traffic:{' '}
                    <strong className="font-medium text-slate-900">{ev.venueTraffic}</strong>
                  </span>
                  <span className={`inline-flex items-center gap-1 font-semibold ${crowdColor}`}>
                    <Users className="w-3.5 h-3.5" />
                    {ev.expectedCrowd} Crowd ({ev.crowdScore}/100)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedEventId(expanded ? null : ev.eventId)}
                  className="text-[11px] font-medium text-blue-600 hover:text-blue-700"
                >
                  {expanded ? 'Hide crowd prediction breakdown' : 'View crowd prediction factors'}
                </button>

                {expanded && (
                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-1 text-[11px] text-slate-600">
                    {explanation.factors.map((f) => (
                      <div key={f}>• {f}</div>
                    ))}
                    <div className="text-slate-400 pt-1">{explanation.modelNote}</div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
