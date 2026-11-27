import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bus,
  CalendarDays,
  CloudSun,
  Compass,
  RefreshCw,
  TrafficCone,
  Wrench,
} from 'lucide-react';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useCityPulse } from '../context/CityPulseContext';
import { formatRelativeTime } from '../utils/analytics';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler);

function StatusLabel({ status }: { status: 'Good' | 'Moderate' | 'Poor' }) {
  const color =
    status === 'Good'
      ? 'text-emerald-700'
      : status === 'Moderate'
        ? 'text-amber-700'
        : 'text-red-700';
  return <span className={`text-xs font-semibold ${color}`}>{status}</span>;
}

export function CitizenDashboard() {
  const {
    selectedArea,
    setActiveView,
    reports,
    events,
    traffic,
    alerts,
    weather,
    weatherLoading,
    refreshWeather,
    dailySummary,
    cityScore,
    hotspots,
    usingSampleFallback,
  } = useCityPulse();

  const activeIssues = reports.filter((r) => r.status !== 'Resolved' && r.status !== 'Rejected');
  const localIssues = activeIssues.filter((r) => r.area === selectedArea);
  const heavyCorridors = traffic.filter((t) => t.trafficLevel === 'Heavy').length;
  const trafficOverall: 'Good' | 'Moderate' | 'Poor' =
    heavyCorridors >= 3 ? 'Poor' : heavyCorridors >= 1 ? 'Moderate' : 'Good';

  const roadStatus: 'Good' | 'Moderate' | 'Poor' =
    localIssues.length >= 3 ? 'Poor' : localIssues.length >= 1 ? 'Moderate' : 'Good';

  const todayAlerts = alerts.filter((a) => a.active);
  const severeAlerts = todayAlerts.filter((a) => a.severity === 'Severe').length;
  const alertStatus: 'Good' | 'Moderate' | 'Poor' =
    severeAlerts > 0 ? 'Poor' : todayAlerts.length > 0 ? 'Moderate' : 'Good';

  const scoreChartData = {
    labels: cityScore.history.map((h) => h.day),
    datasets: [
      {
        label: 'City Pulse Score',
        data: cityScore.history.map((h) => h.score),
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.08)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#2563EB',
        tension: 0.3,
        fill: true,
      },
    ],
  };

  const scoreChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      y: {
        min: 30,
        max: 100,
        grid: { color: '#F1F5F9' },
        ticks: { font: { size: 11 }, color: '#64748B' },
      },
      x: {
        grid: { display: false },
        ticks: { font: { size: 11 }, color: '#64748B' },
      },
    },
  };

  const statusCards = [
    {
      title: 'Traffic Flow',
      value: trafficOverall === 'Good' ? 'Smooth' : trafficOverall === 'Moderate' ? 'Moderate Delays' : 'Heavy Congestion',
      status: trafficOverall,
      detail: `${heavyCorridors} heavy corridors · ${traffic.length} monitored`,
      source: usingSampleFallback.traffic ? 'Sample Pune corridors' : 'Firestore + sample baseline',
      onClick: () => setActiveView('map'),
      icon: TrafficCone,
    },
    {
      title: 'Weather & AQI',
      value: weather ? `${weather.temperatureC}°C · ${weather.summary}` : 'Loading...',
      status: weather?.status || 'Moderate',
      detail: weather ? `US AQI ${weather.aqi} · Humidity ${weather.humidity}%` : 'Fetching Open-Meteo',
      source: weather?.dataSource === 'live-open-meteo' ? 'Live Open-Meteo' : 'Sample fallback',
      onClick: () => setActiveView('near-me'),
      icon: CloudSun,
    },
    {
      title: 'Road & Civic Issues',
      value: `${activeIssues.length} Active Reports`,
      status: roadStatus,
      detail: `${localIssues.length} open in ${selectedArea} · Top hotspot: ${hotspots[0]?.area || 'Katraj'}`,
      source: usingSampleFallback.reports ? 'Sample baseline' : 'Live Firestore reports',
      onClick: () => setActiveView('report'),
      icon: Wrench,
    },
    {
      title: 'Local Events',
      value: `${events.length} Upcoming`,
      status: (events.some((e) => e.expectedCrowd === 'High') ? 'Moderate' : 'Good') as 'Good' | 'Moderate',
      detail: `${events.filter((e) => e.expectedCrowd === 'High').length} high-crowd venues predicted`,
      source: usingSampleFallback.events ? 'Sample + user listings' : 'Live Firestore events',
      onClick: () => setActiveView('events'),
      icon: CalendarDays,
    },
    {
      title: 'Public Transport',
      value: 'Pune Metro & PMPML Normal',
      status: 'Good' as const,
      detail: 'Aqua & Purple Line 7-min headway · Swargate hub active',
      source: 'Sample transit schedule',
      onClick: () => setActiveView('near-me'),
      icon: Bus,
    },
    {
      title: 'Local Alerts',
      value: todayAlerts.length === 0 ? 'No Major Alerts' : `${todayAlerts.length} Active Advisories`,
      status: alertStatus,
      detail: todayAlerts[0]?.title || 'No active municipal disruptions',
      source: usingSampleFallback.alerts ? 'Sample advisories' : 'Live municipal alerts',
      onClick: () => setActiveView('notifications'),
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Lead & Your CityPulse Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-medium text-slate-500">
              Your CityPulse Daily Summary · {selectedArea}, Pune
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight text-balance">
              What you should know before stepping out
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              Source: {dailySummary.source === 'gemini-ai' ? 'Gemini AI synthesis' : 'Live & rule-based synthesis'}
            </span>
            <button
              type="button"
              onClick={() => void refreshWeather()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-4xl">
          {dailySummary.text}
        </p>

        {weather && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              <strong className="font-medium text-slate-800">Activity Advisory:</strong>{' '}
              {weather.recommendation}
            </span>
            <span className="tabular-nums text-slate-400">
              Weather updated {formatRelativeTime(weather.updatedAt)}
            </span>
          </div>
        )}
      </section>

      {/* City Pulse Score + 7-Day Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                City Pulse Score · Pune
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-display text-4xl font-bold tabular-nums text-slate-900">
                  {cityScore.totalScore}
                </span>
                <span className="text-sm text-slate-400 tabular-nums">/ 100</span>
                <span
                  className="text-sm font-semibold"
                  style={{ color: cityScore.colorHex }}
                >
                  {cityScore.grade}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Open Map
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {cityScore.factors.map((f) => (
              <div key={f.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">
                    {f.name} <span className="text-slate-400 font-normal">({f.weightPct}%)</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-800 font-medium">
                    {f.score}/100
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{ width: `${f.score}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500">{f.detail}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                7-Day City Condition Index & Weather Horizon
              </h3>
              <p className="text-xs text-slate-500">
                Computed from traffic flow, unresolved reports, live weather/AQI, and scheduled crowds
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              Good: 80–100 · Moderate: 50–79 · Poor: &lt;50
            </span>
          </div>

          <div className="h-44 w-full">
            <Line data={scoreChartData} options={scoreChartOptions} />
          </div>

          {weather?.forecast && weather.forecast.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-2">
                Upcoming Hours in {selectedArea} ({weather.dataSource === 'live-open-meteo' ? 'Live Open-Meteo' : 'Sample'})
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {weather.forecast.map((slot) => (
                  <div
                    key={slot.time}
                    className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-2 text-center"
                  >
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {slot.time}
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-slate-900 mt-0.5">
                      {slot.tempC}°C
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Rain {slot.rainProb}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6 Actionable City Status Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Live Conditions & Civic Modules
          </h3>
          <span className="text-xs text-slate-500">Select any card to inspect details</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {statusCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors flex flex-col justify-between space-y-4 group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{card.title}</span>
                      <span aria-hidden="true">·</span>
                      <StatusLabel status={card.status} />
                    </div>
                    <div className="font-display text-base font-semibold text-slate-900 truncate">
                      {card.value}
                    </div>
                  </div>
                  <Icon className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5 transition-colors" />
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs text-slate-600 line-clamp-2">{card.detail}</p>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>{card.source}</span>
                    <span className="text-blue-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                      View →
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Traffic Corridors & Top Hotspots Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Pune Corridor Traffic & Next-Hour Prediction
              </h3>
              <p className="text-xs text-slate-500">
                {usingSampleFallback.traffic ? 'Sample corridor dataset' : 'Firestore corridor feed'} · Includes alternate routes & peak windows
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Show on Map
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {traffic.map((t) => {
              const levelColor =
                t.trafficLevel === 'Light'
                  ? 'text-emerald-700'
                  : t.trafficLevel === 'Moderate'
                    ? 'text-amber-700'
                    : 'text-red-700';
              return (
                <div key={t.trafficId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{t.corridor}</div>
                    <div className="text-xs text-slate-500">
                      {t.reason} · Alt: {t.alternativeRoute}
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0 space-y-0.5">
                    <div className={`text-xs font-semibold ${levelColor}`}>
                      {t.trafficLevel} ({t.expectedDuration})
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Next hr forecast: {t.predictedNextHour} · Peak {t.peakHours}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Detected Problem Hotspots
              </h3>
              <p className="text-xs text-slate-500">
                Ranked by spatial complaint density & severity weight
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('near-me')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <Compass className="w-3.5 h-3.5" />
              Near Me
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {hotspots.slice(0, 5).map((h) => (
              <div key={h.area} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900">
                    #{h.rank} {h.area}
                  </div>
                  <div className="text-xs text-slate-500 capitalize">
                    Primary: {h.topCategory.replace('_', ' ')} · {h.activeCount} unresolved
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                    {h.count} reports
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    Severity idx {h.severityScore}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
