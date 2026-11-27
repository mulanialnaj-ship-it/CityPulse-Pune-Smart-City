import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useCityPulse } from '../context/CityPulseContext';
import { REPORT_CATEGORY_META } from '../data/puneSeedData';
import type { ReportStatus } from '../types/citypulse';
import { formatRelativeTime } from '../utils/analytics';

const WORKFLOW_STEPS: ReportStatus[] = ['Reported', 'Assigned', 'In Progress', 'Resolved'];

export function TrackReportsView() {
  const { firebaseUser, reports, myReports, setActiveView, setAuthModalOpen } = useCityPulse();
  const [scope, setScope] = useState<'mine' | 'all'>(firebaseUser ? 'mine' : 'all');
  const [searchId, setSearchId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('ALL');

  const sourceList = useMemo(() => {
    if (scope === 'mine' && firebaseUser) return myReports;
    return reports;
  }, [scope, firebaseUser, myReports, reports]);

  const filtered = useMemo(() => {
    const q = searchId.trim().toLowerCase().replace(/^#/, '');
    return sourceList.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reportId.toLowerCase().includes(q) ||
        r.area.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [sourceList, searchId, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                if (!firebaseUser) {
                  setAuthModalOpen(true);
                  return;
                }
                setScope('mine');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                scope === 'mine' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              My Submitted Reports ({myReports.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                scope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All Pune Public Reports ({reports.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="Search by ID (e.g. CP1021) or area..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReportStatus)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">All Statuses</option>
            <option value="Reported">Reported</option>
            <option value="Assigned">Assigned</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {scope === 'mine' && myReports.length === 0
              ? 'You have not submitted any civic reports yet.'
              : 'No reports match your current ID or status filter.'}
          </p>
          <button
            type="button"
            onClick={() => setActiveView('report')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            Submit First Report
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => {
            const meta = REPORT_CATEGORY_META[r.category];
            const activeStepIdx = WORKFLOW_STEPS.indexOf(r.status);
            return (
              <article
                key={r.reportId}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">#{r.reportId}</span>
                      <span>·</span>
                      <span>{meta?.label || r.category}</span>
                      <span>·</span>
                      <span>{r.area}</span>
                      <span>·</span>
                      <span className="tabular-nums">{formatRelativeTime(r.createdAt)}</span>
                      {r.aiPredictedCategory && r.aiConfidence >= 0 && (
                        <>
                          <span>·</span>
                          <span className="text-blue-700">
                            AI: {r.aiPredictedCategory.replace('_', ' ')} ({r.aiConfidence}%)
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed">{r.description}</p>
                    <div className="text-xs text-slate-500">
                      Location: {r.address} ({r.latitude.toFixed(4)}, {r.longitude.toFixed(4)})
                      {r.assignedTo ? ` · Assigned to ${r.assignedTo}` : ''}
                    </div>
                    {r.adminNotes && (
                      <div className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 mt-1">
                        <strong className="font-medium">Authority Update:</strong> {r.adminNotes}
                      </div>
                    )}
                  </div>

                  {r.imageUrl ? (
                    <img
                      src={r.imageUrl}
                      alt={`Civic report ${r.reportId}`}
                      className="w-28 h-20 object-cover rounded-lg border border-slate-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                </div>

                {/* Status Workflow Bar */}
                {r.status === 'Rejected' ? (
                  <div className="text-xs font-medium text-red-700 pt-2 border-t border-slate-100">
                    Status: Rejected by municipal reviewer
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-100 grid grid-cols-4 gap-2">
                    {WORKFLOW_STEPS.map((step, idx) => {
                      const reached = idx <= activeStepIdx;
                      return (
                        <div key={step} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              reached ? 'bg-blue-600' : 'bg-slate-100'
                            }`}
                          />
                          <div
                            className={`text-[11px] font-medium ${
                              reached ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {step}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
