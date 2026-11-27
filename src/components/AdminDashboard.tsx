import React, { useMemo, useState } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Database, Download, Search, ShieldCheck } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { PUNE_AREAS, REPORT_CATEGORY_META } from '../data/puneSeedData';
import type { CivicReport, NearbyPlace, ReportStatus, UserRole } from '../types/citypulse';
import {
  computeAverageResolutionHours,
  computePeakComplaintHours,
  exportReportsToCsv,
  formatRelativeTime,
} from '../utils/analytics';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export function AdminDashboard() {
  const {
    firebaseUser,
    effectiveRole,
    reports,
    events,
    traffic,
    alerts,
    hotspots,
    allUsers,
    usingSampleFallback,
    updateReportAdmin,
    createAlertAdmin,
    toggleAlertAdmin,
    addPlaceAdmin,
    updateUserRoleAdmin,
    seedSampleDataToFirestore,
    seedingInProgress,
    setActiveView,
  } = useCityPulse();

  const [tab, setTab] = useState<'analytics' | 'reports' | 'operations' | 'roles'>('analytics');
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('ALL');
  const [editingReport, setEditingReport] = useState<CivicReport | null>(null);
  const [editStatus, setEditStatus] = useState<ReportStatus>('Assigned');
  const [editVerified, setEditVerified] = useState(true);
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  // Alert creation form state
  const [alertTitle, setAlertTitle] = useState('');
  const [alertArea, setAlertArea] = useState('Katraj');
  const [alertSeverity, setAlertSeverity] = useState<'Info' | 'Advisory' | 'Severe'>('Advisory');
  const [alertMsg, setAlertMsg] = useState('');

  // Place creation form state
  const [placeName, setPlaceName] = useState('');
  const [placeCategory, setPlaceCategory] = useState<NearbyPlace['category']>('Healthcare');
  const [placeArea, setPlaceArea] = useState('Katraj');
  const [placeAddress, setPlaceAddress] = useState('');

  if (!firebaseUser || effectiveRole !== 'admin') {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <ShieldCheck className="w-5 h-5 text-red-600" />
          <h2 className="font-display text-lg font-semibold">Restricted Municipal Admin Console</h2>
        </div>
        <p className="text-sm text-slate-600">
          Citizens and unauthenticated visitors cannot access municipal analytics or report
          verification controls. Sign in with an authorized Admin account.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('dashboard')}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
        >
          Back to Citizen Dashboard
        </button>
      </div>
    );
  }

  const roadComplaints = reports.filter(
    (r) => r.category === 'pothole' || r.category === 'damaged_road'
  ).length;
  const garbageComplaints = reports.filter((r) => r.category === 'garbage').length;
  const trafficIncidents = traffic.filter((t) => t.trafficLevel !== 'Light').length;
  const avgResHours = computeAverageResolutionHours(reports);

  // Chart 1: Complaints by Category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.keys(REPORT_CATEGORY_META).forEach((k) => {
      counts[k] = 0;
    });
    reports.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
    });
    return counts;
  }, [reports]);

  const categoryChartData = {
    labels: Object.keys(categoryCounts).map(
      (k) => REPORT_CATEGORY_META[k as keyof typeof REPORT_CATEGORY_META]?.shortLabel || k
    ),
    datasets: [
      {
        label: 'Complaints',
        data: Object.values(categoryCounts),
        backgroundColor: '#2563EB',
        borderRadius: 4,
      },
    ],
  };

  // Chart 2: Complaints by Area (Hotspots)
  const areaChartData = {
    labels: hotspots.slice(0, 7).map((h) => h.area),
    datasets: [
      {
        label: 'Total Reports',
        data: hotspots.slice(0, 7).map((h) => h.count),
        backgroundColor: '#0F172A',
        borderRadius: 4,
      },
      {
        label: 'Unresolved',
        data: hotspots.slice(0, 7).map((h) => h.activeCount),
        backgroundColor: '#DC2626',
        borderRadius: 4,
      },
    ],
  };

  // Chart 3: Peak Complaint Hours
  const hourBuckets = useMemo(() => computePeakComplaintHours(reports), [reports]);
  const peakHoursChartData = {
    labels: hourBuckets.map((_, h) => `${h.toString().padStart(2, '0')}:00`),
    datasets: [
      {
        label: 'Reports Logged',
        data: hourBuckets,
        backgroundColor: '#0D9488',
        borderRadius: 3,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' as const, labels: { boxWidth: 10, font: { size: 11 } } } },
    scales: {
      y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 11 } }, grid: { color: '#F1F5F9' } },
      x: { ticks: { font: { size: 10 } }, grid: { display: false } },
    },
  };

  const filteredReports = useMemo(() => {
    const q = searchQ.trim().toLowerCase().replace(/^#/, '');
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reportId.toLowerCase().includes(q) ||
        r.area.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q)
      );
    });
  }, [reports, searchQ, statusFilter]);

  const openReportEditor = (r: CivicReport) => {
    setEditingReport(r);
    setEditStatus(r.status);
    setEditVerified(r.verified);
    setEditAssignedTo(r.assignedTo || '');
    setEditNotes(r.adminNotes || '');
    setActionMessage('');
  };

  const handleSaveReportAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setActionMessage('');
    try {
      await updateReportAdmin(editingReport.reportId, {
        status: editStatus,
        verified: editStatus === 'Rejected' ? false : editVerified,
        isPublic: editStatus !== 'Rejected',
        assignedTo: editAssignedTo,
        adminNotes: editNotes,
      });
      setActionMessage(`Updated report #${editingReport.reportId} to ${editStatus}.`);
      setEditingReport(null);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to update report.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Top Header & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Pune Municipal Operations & Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {hotspots[0]
              ? `Hotspot Insight: ${hotspots[0].area} currently has the highest concentration (${hotspots[0].count} reports, top issue: ${hotspots[0].topCategory.replace('_', ' ')}).`
              : 'Real-time civic complaint intelligence across Pune.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {usingSampleFallback.reports && (
            <button
              type="button"
              disabled={seedingInProgress}
              onClick={() => void seedSampleDataToFirestore()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg"
            >
              <Database className="w-3.5 h-3.5" />
              {seedingInProgress ? 'Seeding Firestore...' : 'Seed Pune Dataset to Firestore'}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportReportsToCsv(reports)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Complaints', value: reports.length },
          { label: 'Road Complaints', value: roadComplaints },
          { label: 'Garbage Issues', value: garbageComplaints },
          { label: 'Traffic Incidents', value: trafficIncidents },
          { label: 'Active Events', value: events.length },
          {
            label: 'Avg Resolution',
            value: avgResHours !== null ? `${avgResHours}h` : '—',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-slate-900 mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(
          [
            { id: 'analytics', label: 'Analytics & Hotspots' },
            { id: 'reports', label: `Manage Reports (${reports.length})` },
            { id: 'operations', label: 'Alerts & Places' },
            { id: 'roles', label: 'User Roles' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionMessage && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
          {actionMessage}
        </div>
      )}

      {/* Tab 1: Charts & Hotspots */}
      {tab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Complaints by Category
            </h3>
            <div className="h-64">
              <Bar data={categoryChartData} options={chartOptions} />
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Complaints & Hotspots by Pune Area
            </h3>
            <div className="h-64">
              <Bar data={areaChartData} options={chartOptions} />
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Peak Complaint Hours (24-Hour Distribution)
            </h3>
            <div className="h-56">
              <Bar data={peakHoursChartData} options={chartOptions} />
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Most Problematic Locations Ranking
            </h3>
            <div className="divide-y divide-slate-100">
              {hotspots.map((h) => (
                <div key={h.area} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">
                      #{h.rank} {h.area}
                    </span>
                    <div className="text-slate-500 capitalize">
                      Top: {h.topCategory.replace('_', ' ')} · {h.activeCount} open
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-slate-900">{h.count} total</div>
                    <div className="text-slate-400">score {h.severityScore}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Manage & Verify Reports */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search #ID, area, reporter, description..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReportStatus)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Reported">Reported</option>
              <option value="Assigned">Assigned</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {editingReport && (
            <form
              onSubmit={(e) => void handleSaveReportAction(e)}
              className="bg-white border border-blue-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Update Report #{editingReport.reportId} ({editingReport.area})
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              <p className="text-xs text-slate-600">{editingReport.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ReportStatus)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Reported">Reported</option>
                    <option value="Assigned">Assigned</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Rejected">Rejected (Hide Publicly)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assign Department / Crew
                  </label>
                  <input
                    type="text"
                    value={editAssignedTo}
                    onChange={(e) => setEditAssignedTo(e.target.value)}
                    placeholder="e.g. PMC Road Ward 14"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editVerified}
                      onChange={(e) => setEditVerified(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Verified by Municipal Staff
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Authority Notes (visible to citizen)
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Inspection outcome or scheduled fix..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Save Status Update & Notify Citizen
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">ID</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Area</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">AI Match</th>
                  <th className="py-3 px-4 font-medium">Logged</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((r) => (
                  <tr key={r.reportId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      #{r.reportId}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {REPORT_CATEGORY_META[r.category]?.shortLabel || r.category}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.area}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          r.status === 'Resolved'
                            ? 'text-emerald-700'
                            : r.status === 'Rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {r.status}
                      </span>
                      {r.verified ? ' · Verified' : ''}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      {r.aiConfidence >= 0 ? `${r.aiConfidence}%` : 'Manual'}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-500">
                      {formatRelativeTime(r.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openReportEditor(r)}
                        className="text-blue-600 hover:text-blue-700 font-medium"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Alerts & Places Management */}
      {tab === 'operations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Publish Municipal Alert
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await createAlertAdmin({
                  title: alertTitle,
                  area: alertArea,
                  severity: alertSeverity,
                  message: alertMsg,
                });
                setAlertTitle('');
                setAlertMsg('');
                setActionMessage('Municipal alert published to Pune citizens.');
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                placeholder="Alert title (e.g. Water Main Maintenance)"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={alertArea}
                  onChange={(e) => setAlertArea(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {PUNE_AREAS.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={alertSeverity}
                  onChange={(e) => setAlertSeverity(e.target.value as 'Info' | 'Advisory' | 'Severe')}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Info">Info</option>
                  <option value="Advisory">Advisory</option>
                  <option value="Severe">Severe</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={alertMsg}
                onChange={(e) => setAlertMsg(e.target.value)}
                placeholder="Actionable guidance for Pune commuters..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
              >
                Publish Alert
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
              {alerts.map((a) => (
                <div key={a.alertId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{a.title}</div>
                    <div className="text-slate-500">
                      {a.severity} · {a.area}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleAlertAdmin(a.alertId, !a.active)}
                    className="text-blue-600 hover:text-blue-700 font-medium"
                  >
                    {a.active ? 'Archive' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Add Curated Near Me Facility
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const areaObj = PUNE_AREAS.find((a) => a.name === placeArea) || PUNE_AREAS[0];
                await addPlaceAdmin({
                  name: placeName,
                  category: placeCategory,
                  area: placeArea,
                  address: placeAddress,
                  latitude: areaObj.lat,
                  longitude: areaObj.lng,
                  rating: 4.3,
                });
                setPlaceName('');
                setPlaceAddress('');
                setActionMessage('Facility added to Firestore Near Me directory.');
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="Facility name"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={placeCategory}
                  onChange={(e) => setPlaceCategory(e.target.value as NearbyPlace['category'])}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Healthcare">Healthcare</option>
                  <option value="Parking">Parking</option>
                  <option value="Public transport">Public transport</option>
                  <option value="Emergency services">Emergency services</option>
                  <option value="Food">Food</option>
                  <option value="Shopping">Shopping</option>
                  <option value="ATMs">ATMs</option>
                  <option value="Repairs">Repairs</option>
                </select>
                <select
                  value={placeArea}
                  onChange={(e) => setPlaceArea(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {PUNE_AREAS.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                value={placeAddress}
                onChange={(e) => setPlaceAddress(e.target.value)}
                placeholder="Street address"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
              >
                Save Place to Firestore
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 4: User Role Management */}
      {tab === 'roles' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="p-5 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Team & User Role Assignment
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Promote verified team members to Event Organizer or Municipal Admin for live PBL presentation.
            </p>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">Locality</th>
                <th className="py-3 px-4 font-medium">Assigned Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allUsers.map((u) => (
                <tr key={u.userId}>
                  <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                  <td className="py-3 px-4 text-slate-600">{u.email}</td>
                  <td className="py-3 px-4 text-slate-600">{u.area}</td>
                  <td className="py-3 px-4">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        void updateUserRoleAdmin(u.userId, e.target.value as UserRole, u.email)
                      }
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="citizen">Citizen</option>
                      <option value="organizer">Event Organizer</option>
                      <option value="admin">Admin / Authority</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
