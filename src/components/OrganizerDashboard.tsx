import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS } from '../data/puneSeedData';
import type { CityEvent, EventCategory } from '../types/citypulse';
import { predictEventCrowd } from '../utils/analytics';

export function OrganizerDashboard() {
  const {
    firebaseUser,
    effectiveRole,
    events,
    createEvent,
    updateEvent,
    deleteEvent,
    setActiveView,
  } = useCityPulse();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EventCategory>('college');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [area, setArea] = useState('Narhe');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('17:00');
  const [entryFee, setEntryFee] = useState('Free');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  if (!firebaseUser || (effectiveRole !== 'organizer' && effectiveRole !== 'admin')) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Organizer Access Required
        </h2>
        <p className="text-sm text-slate-600">
          Only verified Event Organizers or Municipal Admins can publish and edit city events. Ask
          the project administrator to grant your account the Organizer role.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('events')}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
        >
          Return to Event Discovery
        </button>
      </div>
    );
  }

  const livePrediction = useMemo(
    () => predictEventCrowd({ category, area, date, time, entryFee }),
    [category, area, date, time, entryFee]
  );

  const myManagedEvents = useMemo(() => {
    if (effectiveRole === 'admin') return events;
    return events.filter((e) => e.organizerId === firebaseUser.uid);
  }, [events, effectiveRole, firebaseUser.uid]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('college');
    setDescription('');
    setLocation('');
    setArea('Narhe');
    setDate(new Date().toISOString().slice(0, 10));
    setTime('17:00');
    setEntryFee('Free');
  };

  const startEdit = (ev: CityEvent) => {
    setEditingId(ev.eventId);
    setName(ev.name);
    setCategory(ev.category);
    setDescription(ev.description);
    setLocation(ev.location);
    setArea(ev.area);
    setDate(ev.date);
    setTime(ev.time);
    setEntryFee(ev.entryFee);
    setFeedback('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setSaving(true);
    const areaCoords = PUNE_AREAS.find((a) => a.name === area) || PUNE_AREAS[0];
    const payload = {
      name,
      category,
      description,
      location,
      area,
      latitude: areaCoords.lat,
      longitude: areaCoords.lng,
      date,
      time,
      entryFee,
    };
    try {
      if (editingId) {
        await updateEvent(editingId, payload);
        setFeedback('Event updated and crowd forecast recalculated.');
      } else {
        await createEvent(payload);
        setFeedback('Event published to Firestore and Pune discovery feed.');
      }
      resetForm();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save event.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            {editingId ? 'Edit Event Listing' : 'Publish New Pune Event'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Event Name</label>
          <input
            type="text"
            required
            minLength={3}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Narhe Smart Mobility Hackathon"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="college">College Event</option>
              <option value="exhibition">Exhibition</option>
              <option value="sports">Sports</option>
              <option value="workshop">Workshop</option>
              <option value="concert">Concert</option>
              <option value="festival">Festival</option>
              <option value="market">Market</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pune Locality</label>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {PUNE_AREAS.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Venue / Address</label>
          <input
            type="text"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. ZCOER Main Auditorium, Narhe"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Time</label>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Entry Fee</label>
            <input
              type="text"
              value={entryFee}
              onChange={(e) => setEntryFee(e.target.value)}
              placeholder="Free / ₹150"
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
          <textarea
            rows={3}
            required
            minLength={8}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Key highlights, visitor instructions, parking notes..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        {/* Live Crowd Prediction Preview */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between font-semibold text-slate-900">
            <span>Predicted Crowd: {livePrediction.expectedCrowd}</span>
            <span className="font-mono tabular-nums">{livePrediction.score}/100</span>
          </div>
          <div className="text-slate-600">
            Estimated Venue Traffic: <strong>{livePrediction.venueTraffic}</strong>
          </div>
          <div className="text-[11px] text-slate-500">{livePrediction.modelNote}</div>
        </div>

        {feedback && <div className="text-xs text-blue-700 font-medium">{feedback}</div>}

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Saving...' : editingId ? 'Update Event' : 'Publish Event'}
        </button>
      </form>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        <div className="p-5">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Managed Event Listings ({myManagedEvents.length})
          </h3>
          <p className="text-xs text-slate-500">
            Organizers can update or remove their own listings; Admins can manage all city events.
          </p>
        </div>

        {myManagedEvents.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No organizer events found yet.</div>
        ) : (
          myManagedEvents.map((ev) => (
            <div key={ev.eventId} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">{ev.name}</div>
                <div className="text-xs text-slate-500">
                  {ev.area} · {ev.date} {ev.time} · Expected Crowd: {ev.expectedCrowd} ({ev.crowdScore}/100)
                </div>
                <div className="text-[11px] text-slate-400">
                  {ev.dataSource === 'sample' ? 'Sample event baseline' : 'Firestore user listing'}
                </div>
              </div>
              {ev.dataSource !== 'sample' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg"
                    aria-label="Edit event"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteEvent(ev.eventId)}
                    className="p-1.5 text-slate-500 hover:text-red-600 rounded-lg"
                    aria-label="Delete event"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
