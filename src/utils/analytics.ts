import { REPORT_CATEGORY_META } from '../data/puneSeedData';
import type {
  CivicReport,
  CrowdLevel,
  EventCategory,
  ReportCategory,
  TrafficLevel,
} from '../types/citypulse';

export interface HotspotCluster {
  area: string;
  count: number;
  activeCount: number;
  topCategory: ReportCategory;
  severityScore: number;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  rank: number;
  categoryBreakdown: Record<string, number>;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Hotspot Detection Module (Area + Spatial Clustering):
 * Groups non-rejected reports by Pune locality, computes centroid coordinates,
 * weights unresolved reports by category severity, and ranks problem clusters.
 */
export function detectHotspots(reports: CivicReport[]): HotspotCluster[] {
  const valid = reports.filter((r) => r.status !== 'Rejected');
  const byArea = new Map<string, CivicReport[]>();

  for (const r of valid) {
    const key = r.area || 'Pune Central';
    const list = byArea.get(key) || [];
    list.push(r);
    byArea.set(key, list);
  }

  const clusters: Omit<HotspotCluster, 'rank'>[] = [];
  for (const [area, items] of byArea.entries()) {
    const count = items.length;
    const activeCount = items.filter((i) => i.status !== 'Resolved').length;
    const centerLat = items.reduce((s, i) => s + i.latitude, 0) / count;
    const centerLng = items.reduce((s, i) => s + i.longitude, 0) / count;

    const categoryBreakdown: Record<string, number> = {};
    let severityScore = 0;
    for (const item of items) {
      categoryBreakdown[item.category] = (categoryBreakdown[item.category] || 0) + 1;
      const weight = REPORT_CATEGORY_META[item.category]?.weight ?? 1.0;
      severityScore += weight * (item.status === 'Resolved' ? 0.35 : 1.0);
    }

    let topCategory: ReportCategory = 'pothole';
    let topCount = -1;
    for (const [cat, c] of Object.entries(categoryBreakdown)) {
      if (c > topCount) {
        topCount = c;
        topCategory = cat as ReportCategory;
      }
    }

    const maxSpreadKm = items.reduce(
      (maxD, i) => Math.max(maxD, haversineKm(centerLat, centerLng, i.latitude, i.longitude)),
      0.35
    );

    clusters.push({
      area,
      count,
      activeCount,
      topCategory,
      severityScore: Math.round(severityScore * 10) / 10,
      centerLat,
      centerLng,
      radiusMeters: Math.min(1800, Math.max(450, Math.round(maxSpreadKm * 1000 + 300))),
      categoryBreakdown,
    });
  }

  return clusters
    .sort((a, b) => b.severityScore - a.severityScore || b.count - a.count)
    .map((c, idx) => ({ ...c, rank: idx + 1 }));
}

export interface CrowdPredictionResult {
  expectedCrowd: CrowdLevel;
  score: number;
  venueTraffic: TrafficLevel;
  factors: string[];
  modelNote: string;
}

const EVENT_TYPE_BASE: Record<EventCategory, number> = {
  festival: 72,
  concert: 68,
  market: 60,
  sports: 54,
  college: 48,
  exhibition: 46,
  workshop: 28,
};

const HIGH_DENSITY_AREAS = new Set([
  'Deccan Gymkhana',
  'Shivajinagar',
  'Katraj',
  'Swargate',
  'Koregaon Park',
  'Viman Nagar',
]);

/**
 * Transparent Multi-Factor Crowd Prediction Model:
 * Combines event type prior, venue locality density, weekend multiplier,
 * evening time window, and free-entry uplift using a sample Pune baseline.
 */
export function predictEventCrowd(input: {
  category: EventCategory;
  area: string;
  date: string;
  time: string;
  entryFee: string;
}): CrowdPredictionResult {
  const factors: string[] = [];
  let score = EVENT_TYPE_BASE[input.category] ?? 45;
  factors.push(`Category baseline (${input.category}): ${score} pts`);

  if (HIGH_DENSITY_AREAS.has(input.area)) {
    score += 12;
    factors.push(`High-footfall Pune hub (${input.area}): +12 pts`);
  } else {
    score += 4;
    factors.push(`Suburban locality (${input.area}): +4 pts`);
  }

  const parsedDate = new Date(input.date);
  if (!Number.isNaN(parsedDate.getTime())) {
    const day = parsedDate.getDay();
    if (day === 0 || day === 6) {
      score += 14;
      factors.push('Weekend schedule: +14 pts');
    } else {
      factors.push('Weekday schedule: +0 pts');
    }
  }

  const hour = Number(String(input.time).split(':')[0]);
  if (!Number.isNaN(hour)) {
    if (hour >= 17 && hour <= 21) {
      score += 10;
      factors.push('Evening peak window (5–9 PM): +10 pts');
    } else if (hour >= 10 && hour < 17) {
      score += 4;
      factors.push('Daytime window: +4 pts');
    }
  }

  if (input.entryFee.trim().toLowerCase() === 'free' || input.entryFee.trim() === '0') {
    score += 8;
    factors.push('Free entry uplift: +8 pts');
  }

  const clamped = Math.max(10, Math.min(98, score));
  const expectedCrowd: CrowdLevel = clamped >= 70 ? 'High' : clamped >= 45 ? 'Medium' : 'Low';
  const venueTraffic: TrafficLevel = clamped >= 75 ? 'Heavy' : clamped >= 48 ? 'Moderate' : 'Light';

  return {
    expectedCrowd,
    score: clamped,
    venueTraffic,
    factors,
    modelNote:
      'Estimated via CityPulse weighted feature model calibrated on sample Pune event data (non-live forecast).',
  };
}

export function extractTimestampMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return null;
}

export function formatRelativeTime(ts: unknown): string {
  const ms = extractTimestampMs(ts);
  if (!ms) return 'Just now';
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  return `${diffDays}d ago`;
}

export function computePeakComplaintHours(reports: CivicReport[]): number[] {
  const buckets = new Array<number>(24).fill(0);
  for (const r of reports) {
    const ms = extractTimestampMs(r.createdAt);
    if (!ms) continue;
    const hr = new Date(ms).getHours();
    buckets[hr] += 1;
  }
  return buckets;
}

export function computeAverageResolutionHours(reports: CivicReport[]): number | null {
  const resolved = reports.filter((r) => r.status === 'Resolved');
  if (resolved.length === 0) return null;
  let totalHours = 0;
  let count = 0;
  for (const r of resolved) {
    const createdMs = extractTimestampMs(r.createdAt);
    const resolvedMs = extractTimestampMs(r.resolvedAt || r.updatedAt);
    if (createdMs && resolvedMs && resolvedMs >= createdMs) {
      totalHours += (resolvedMs - createdMs) / 3600000;
      count += 1;
    }
  }
  return count === 0 ? null : Math.round((totalHours / count) * 10) / 10;
}

export function exportReportsToCsv(reports: CivicReport[]): void {
  const headers = [
    'Report ID',
    'Category',
    'Area',
    'Address',
    'Status',
    'Verified',
    'Assigned To',
    'AI Predicted',
    'AI Confidence',
    'Reporter',
    'Latitude',
    'Longitude',
    'Description',
  ];
  const escape = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const rows = reports.map((r) =>
    [
      r.reportId,
      r.category,
      r.area,
      r.address,
      r.status,
      r.verified ? 'Yes' : 'No',
      r.assignedTo || '-',
      r.aiPredictedCategory || '-',
      r.aiConfidence >= 0 ? `${r.aiConfidence}%` : 'N/A',
      r.reporterName,
      r.latitude,
      r.longitude,
      r.description,
    ]
      .map(escape)
      .join(',')
  );

  const csv = [headers.map(escape).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `citypulse-pune-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
