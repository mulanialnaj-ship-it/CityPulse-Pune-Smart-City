import React, { useState } from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS } from '../data/puneSeedData';

export function ProfileView() {
  const {
    firebaseUser,
    userProfile,
    effectiveRole,
    selectedArea,
    updateUserProfilePrefs,
    setAuthModalOpen,
  } = useCityPulse();

  const [name, setName] = useState(userProfile?.name || '');
  const [area, setArea] = useState(userProfile?.area || selectedArea);
  const [savedLocs, setSavedLocs] = useState<string[]>(
    userProfile?.savedLocations || [selectedArea]
  );
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!firebaseUser || !userProfile) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          User Profile & City Preferences
        </h2>
        <p className="text-sm text-slate-600">
          Sign in with Google or email to save your preferred Pune localities, track submitted civic
          reports, and unlock role-based dashboards.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const toggleSavedLoc = (loc: string) => {
    setSavedLocs((prev) => {
      if (prev.includes(loc)) return prev.filter((x) => x !== loc);
      if (prev.length >= 5) return prev;
      return [...prev, loc];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      await updateUserProfilePrefs({
        name: name.trim() || userProfile.name,
        area,
        savedLocations: savedLocs,
      });
      setStatusMsg('Profile and saved Pune localities updated.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Account & Saved Pune Locations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalizes your daily CityPulse summary and route advisories.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 capitalize">
            <UserCheck className="w-4 h-4 text-blue-600" />
            {effectiveRole}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email (Verified)</label>
            <input
              type="text"
              disabled
              value={userProfile.email}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Primary Pune Locality
          </label>
          <select
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {PUNE_AREAS.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name} ({a.zone})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-700">
            Saved Commute Localities (up to 5)
          </div>
          <div className="flex flex-wrap gap-2">
            {PUNE_AREAS.map((a) => {
              const active = savedLocs.includes(a.name);
              return (
                <button
                  key={a.name}
                  type="button"
                  onClick={() => toggleSavedLoc(a.name)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {a.name}
                </button>
              );
            })}
          </div>
        </div>

        {statusMsg && <div className="text-xs text-emerald-700 font-medium">{statusMsg}</div>}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
        >
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <Shield className="w-4 h-4 text-blue-600" />
          <h3 className="font-display text-base font-semibold">Role-Based Access & PBL Demo Guide</h3>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          CityPulse enforces server-verified Firestore security rules across three roles:
        </p>
        <ul className="text-xs text-slate-600 space-y-2">
          <li>
            <strong className="text-slate-900">1. Citizen:</strong> Default role upon sign-in. Can
            view live city data, submit reports with AI detection, and track their own complaints.
          </li>
          <li>
            <strong className="text-slate-900">2. Event Organizer:</strong> Can publish, edit, and
            delete local Pune events with automated crowd prediction.
          </li>
          <li>
            <strong className="text-slate-900">3. Admin / Municipal Authority:</strong> Can verify
            or reject reports, assign crews, manage alerts, inspect hotspot analytics, export CSV,
            and assign team member roles under <em>Admin Analytics → User Roles</em>.
          </li>
        </ul>
      </aside>
    </div>
  );
}
