import type { HistoryRecord } from './types';

export interface HistoryPatternSummary {
  totalCloudQueries: number;
  overnightParkedCount: number;
  distinctNights: number;
  hotspotCoords: string | null;
  flagged: boolean;
}

/**
 * Analyzes 7-day /api/history records client-side so covert overnight polling numbers
 * are derived strictly from API data rather than hard-coded strings.
 */
export function analyzeHistoryRecords(records: ReadonlyArray<HistoryRecord>): HistoryPatternSummary {
  const cloudRecords = records.filter((r) => r.client === 'cloud');
  const overnightParked: HistoryRecord[] = [];
  const clusterCounts = new Map<string, number>();
  const nightKeys = new Set<string>();

  for (const rec of cloudRecords) {
    if (!rec.parked) continue;
    const dt = new Date(rec.ts_ms);
    const hour = dt.getHours();
    // Overnight window: 00:00 – 05:59 local time while vehicle is parked.
    if (hour >= 0 && hour < 6) {
      overnightParked.push(rec);
      const clusterKey = `${rec.lat.toFixed(3)}, ${rec.lon.toFixed(3)}`;
      clusterCounts.set(clusterKey, (clusterCounts.get(clusterKey) ?? 0) + 1);
      nightKeys.add(`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`);
    }
  }

  let hotspotCoords: string | null = null;
  let maxCluster = 0;
  for (const [coords, count] of clusterCounts.entries()) {
    if (count > maxCluster) {
      maxCluster = count;
      hotspotCoords = coords;
    }
  }

  return {
    totalCloudQueries: cloudRecords.length,
    overnightParkedCount: overnightParked.length,
    distinctNights: nightKeys.size,
    hotspotCoords,
    flagged: overnightParked.length >= 10,
  };
}
