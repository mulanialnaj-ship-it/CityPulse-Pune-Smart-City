import React from 'react';
import { CityPulseProvider, useCityPulse } from './context/CityPulseContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { AuthModal } from './components/AuthModal';
import { CitizenDashboard } from './components/CitizenDashboard';
import { LiveCityMap } from './components/LiveCityMap';
import { ReportIssueForm } from './components/ReportIssueForm';
import { TrackReportsView } from './components/TrackReportsView';
import { NearMeView } from './components/NearMeView';
import { EventsView } from './components/EventsView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { OrganizerDashboard } from './components/OrganizerDashboard';
import { AdminDashboard } from './components/AdminDashboard';

function CityPulseRouter() {
  const { activeView, authReady } = useCityPulse();

  if (!authReady) {
    return (
      <div className="py-20 text-center text-sm text-slate-500">
        Connecting to CityPulse Pune services...
      </div>
    );
  }

  switch (activeView) {
    case 'dashboard':
      return <CitizenDashboard />;
    case 'map':
      return <LiveCityMap />;
    case 'report':
      return <ReportIssueForm />;
    case 'my-reports':
      return <TrackReportsView />;
    case 'near-me':
      return <NearMeView />;
    case 'events':
      return <EventsView />;
    case 'notifications':
      return <NotificationsView />;
    case 'organizer':
      return <OrganizerDashboard />;
    case 'admin':
      return <AdminDashboard />;
    case 'profile':
      return <ProfileView />;
    default:
      return <CitizenDashboard />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <CityPulseProvider>
        <LayoutShell>
          <CityPulseRouter />
        </LayoutShell>
        <AuthModal />
      </CityPulseProvider>
    </ErrorBoundary>
  );
}
