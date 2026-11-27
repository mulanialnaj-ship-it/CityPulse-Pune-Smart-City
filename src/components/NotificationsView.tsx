import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import type { NotificationPrefs } from '../types/citypulse';
import { formatRelativeTime } from '../utils/analytics';

export function NotificationsView() {
  const {
    firebaseUser,
    userProfile,
    notifications,
    alerts,
    weather,
    reports,
    selectedArea,
    markNotificationRead,
    markAllNotificationsRead,
    updateUserProfilePrefs,
    setAuthModalOpen,
  } = useCityPulse();

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState('');

  const prefs: NotificationPrefs = userProfile?.notificationPrefs || {
    nearbyIssues: true,
    reportUpdates: true,
    nearbyEvents: true,
    trafficAlerts: true,
    weatherAlerts: true,
  };

  const togglePref = async (key: keyof NotificationPrefs) => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setSavingPrefs(true);
    setPrefsMsg('');
    try {
      const updated = { ...prefs, [key]: !prefs[key] };
      await updateUserProfilePrefs({ notificationPrefs: updated });
      setPrefsMsg('Notification preferences saved.');
    } catch (err) {
      setPrefsMsg(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const localReports = reports.filter(
    (r) => r.area === selectedArea && r.status !== 'Resolved' && r.status !== 'Rejected'
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              In-App Notifications & Alerts
            </h2>
            <p className="text-xs text-slate-500">
              Report status changes, municipal advisories, weather warnings, and issues near {selectedArea}.
            </p>
          </div>
          {firebaseUser && notifications.some((n) => n.status === 'unread') && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark All Read
            </button>
          )}
        </div>

        {/* User-scoped Firestore Notifications */}
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {!firebaseUser ? (
            <div className="p-6 flex items-center justify-between gap-4">
              <div className="text-sm text-slate-600">
                Sign in to receive personal report status updates and route alerts.
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg shrink-0"
              >
                Sign In
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 flex items-center gap-2.5">
              <Bell className="w-4 h-4 text-slate-400" />
              <span>No personal notifications yet. Submit a civic report to track live updates here.</span>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.notificationId}
                className={`p-4 flex items-start justify-between gap-4 ${
                  n.status === 'unread' ? 'bg-blue-50/40' : 'bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{n.title}</span>
                    <span>·</span>
                    <span className="tabular-nums">{formatRelativeTime(n.createdAt)}</span>
                    {n.status === 'unread' && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-medium">Unread</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                </div>

                {n.status === 'unread' && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.notificationId)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Contextual Pune Civic & Weather Advisories */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Active Pune & Locality Advisories ({selectedArea})
          </h3>
          <div className="divide-y divide-slate-100">
            {alerts.map((al) => (
              <div key={al.alertId} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{al.title}</span>
                  <span
                    className={
                      al.severity === 'Severe'
                        ? 'text-red-700 font-medium'
                        : al.severity === 'Advisory'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                    }
                  >
                    {al.severity} · {al.area}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{al.message}</p>
              </div>
            ))}
            {prefs.nearbyIssues && localReports.length > 0 && (
              <div className="py-3 space-y-1">
                <div className="text-xs font-semibold text-slate-900">
                  {localReports.length} Unresolved Road/Civic Reports near {selectedArea}
                </div>
                <p className="text-xs text-slate-600">
                  Latest: #{localReports[0].reportId} ({localReports[0].category.replace('_', ' ')}) — {localReports[0].description}
                </p>
              </div>
            )}
            {prefs.weatherAlerts && weather && (
              <div className="py-3 space-y-1">
                <div className="text-xs font-semibold text-slate-900">
                  Weather Advisory · {weather.summary} ({weather.temperatureC}°C)
                </div>
                <p className="text-xs text-slate-600">{weather.recommendation}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preferences Panel */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Alert Preferences
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose which civic triggers appear in your feed.
          </p>
        </div>

        <div className="space-y-3">
          {(
            [
              { key: 'reportUpdates', label: 'My Report Status Updates' },
              { key: 'nearbyIssues', label: 'New Road Problems Near Me' },
              { key: 'nearbyEvents', label: 'Nearby Events Starting Soon' },
              { key: 'trafficAlerts', label: 'Heavy Traffic Corridor Alerts' },
              { key: 'weatherAlerts', label: 'Rain & Air Quality Advisories' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
            >
              <span className="text-xs font-medium text-slate-700">{item.label}</span>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                disabled={savingPrefs}
                onChange={() => void togglePref(item.key)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </label>
          ))}
        </div>

        {prefsMsg && <div className="text-xs text-emerald-700">{prefsMsg}</div>}
      </aside>
    </div>
  );
}
