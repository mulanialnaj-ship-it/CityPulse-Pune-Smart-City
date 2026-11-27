import React, { useState } from 'react';
import {
  Bell,
  CalendarDays,
  Compass,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS } from '../data/puneSeedData';
import type { AppView } from '../types/citypulse';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    firebaseUser,
    userProfile,
    effectiveRole,
    previewRoleOverride,
    setPreviewRoleOverride,
    selectedArea,
    setSelectedArea,
    activeView,
    setActiveView,
    setAuthModalOpen,
    logout,
    notifications,
    lastUpdatedAt,
  } = useCityPulse();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.status === 'unread').length;

  const citizenNav: NavItem[] = [
    { id: 'dashboard', label: 'City Dashboard', icon: LayoutDashboard },
    { id: 'map', label: 'Live City Map', icon: MapPin },
    { id: 'report', label: 'Report Issue', icon: FilePlus2 },
    { id: 'my-reports', label: 'Track Reports', icon: FileText },
    { id: 'near-me', label: 'Near Me', icon: Compass },
    { id: 'events', label: 'Local Events', icon: CalendarDays },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'profile', label: 'Profile & Settings', icon: User },
  ];

  const roleNav: NavItem[] = [];
  if (effectiveRole === 'organizer' || effectiveRole === 'admin') {
    roleNav.push({ id: 'organizer', label: 'Organizer Studio', icon: Sparkles });
  }
  if (effectiveRole === 'admin') {
    roleNav.push({ id: 'admin', label: 'Admin Analytics', icon: ShieldCheck });
  }

  const handleSelectView = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const viewLabels: Record<AppView, string> = {
    dashboard: 'Pune Overview',
    map: 'Live City Map',
    report: 'Submit Civic Report',
    'my-reports': 'Report Tracking',
    'near-me': 'Near Me Search',
    events: 'Event Discovery',
    notifications: 'Notifications',
    admin: 'Municipal Admin Analytics',
    organizer: 'Organizer Studio',
    profile: 'Profile & Preferences',
  };

  const isActualAdmin = userProfile?.role === 'admin';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200">
          <button
            type="button"
            onClick={() => handleSelectView('dashboard')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              CityPulse
            </span>
          </button>
          <span className="text-xs font-medium text-slate-500 tabular-nums">Pune</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Primary navigation">
          <div className="space-y-1">
            {citizenNav.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectView(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-blue-200' : 'text-blue-700 font-semibold'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {roleNav.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-1">
              <div className="px-3 pb-1 text-xs font-medium text-slate-400">
                Role Workspaces
              </div>
              {roleNav.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectView(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isActualAdmin && (
            <div className="pt-4 border-t border-slate-200 px-3 space-y-2">
              <div className="text-xs font-medium text-slate-500">Viva View Mode</div>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                {(['citizen', 'organizer', 'admin'] as const).map((r) => {
                  const isSelected = effectiveRole === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setPreviewRoleOverride(r === 'admin' ? null : r);
                        if (r === 'citizen' && (activeView === 'admin' || activeView === 'organizer')) {
                          setActiveView('dashboard');
                        }
                      }}
                      className={`py-1 text-[11px] font-medium rounded-md capitalize transition-colors ${
                        isSelected ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200">
          {firebaseUser ? (
            <div className="space-y-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {userProfile?.name || firebaseUser.displayName || 'User'}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {effectiveRole.charAt(0).toUpperCase() + effectiveRole.slice(1)} · {selectedArea}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Pune</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {viewLabels[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="sr-only" htmlFor="pune-area-select">
              Select Pune Area
            </label>
            <select
              id="pune-area-select"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {PUNE_AREAS.map((area) => (
                <option key={area.name} value={area.name}>
                  {area.name}
                </option>
              ))}
            </select>

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => handleSelectView('report')}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Report Issue
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Viewport Canvas */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7 max-w-[1320px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 lg:px-8 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>CityPulse · Pune Smart City Intelligence Platform</span>
          <span className="tabular-nums">
            Last synced {new Date(lastUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </footer>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-slate-900">CityPulse</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {[...citizenNav, ...roleNav].map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectView(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-lg ${
                      active ? 'bg-slate-900 text-white font-medium' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="text-xs font-mono tabular-nums">{item.badge}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-slate-200">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
                >
                  Sign Out ({userProfile?.name || 'User'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="w-full py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
                >
                  Sign In / Register
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
