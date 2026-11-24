/**
 * Deterministic regional aggregation with a minimum-count privacy threshold.
 *
 * Every bucket (grid cell, region, region × species, region × month) whose
 * count is below the threshold k is suppressed: its count is not exposed and
 * it is excluded from anything passed to an AI model.
 *
 * Limitation: this is threshold suppression, not differential privacy. Someone
 * who can compare totals over time, or combine several views, may still infer
 * small counts. Overall totals are reported unsuppressed.
 */
import type { Category, Sensitivity, StoredObservation } from '../types';
import { parentCell, type GridCell } from './location';
import { periodToMonth } from './period';

export interface Bucket<K extends string = string> {
  key: K;
  /** null when suppressed */
  count: number | null;
  suppressed: boolean;
}

export interface RegionSummary {
  label: string;
  count: number | null;
  suppressed: boolean;
  speciesRichness: number | null;
  /** Only species buckets at or above the threshold. */
  species: { name: string; count: number }[];
  suppressedSpeciesBuckets: number;
}

export interface CellSummary {
  cell: GridCell;
  label: string;
  count: number | null;
  suppressed: boolean;
}

export interface StatisticalFlag {
  id: string;
  regionLabel: string;
  month: string;
  count: number;
  baselineMean: number;
  ratio: number;
  topSpecies: { name: string; count: number }[];
}

export interface Aggregates {
  threshold: number;
  totalRecords: number;
  mappedRecords: number;
  speciesCount: number;
  regionCount: number;
  confirmedShare: number;
  shannonIndex: number;
  months: string[];
  trend: { month: string; count: number }[];
  regionTrends: { label: string; series: { month: string; count: number | null }[] }[];
  regions: RegionSummary[];
  cells: CellSummary[];
  species: { name: string; count: number; category: Category; sensitivity: Sensitivity }[];
  suppressedSpeciesCount: number;
  sensitivity: Bucket<Sensitivity>[];
  categories: Bucket<Category>[];
  flags: StatisticalFlag[];
  suppressedBucketCount: number;
}

const inc = <K>(map: Map<K, number>, key: K, by = 1) => map.set(key, (map.get(key) ?? 0) + by);

function monthRange(months: string[]): string[] {
  if (months.length === 0) return [];
  const sorted = [...months].sort();
  const out: string[] = [];
  let [y, m] = sorted[0].split('-').map(Number);
  const [ey, em] = sorted[sorted.length - 1].split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    if (out.length > 240) break;
  }
  return out;
}

export function aggregate(records: StoredObservation[], threshold: number): Aggregates {
  const k = Math.max(1, Math.floor(threshold));
  let suppressedBuckets = 0;
  const gate = (n: number) => {
    if (n < k) {
      suppressedBuckets += 1;
      return { count: null, suppressed: true };
    }
    return { count: n, suppressed: false };
  };

  const byRegion = new Map<string, number>();
  const byRegionSpecies = new Map<string, Map<string, number>>();
  const byRegionMonth = new Map<string, Map<string, number>>();
  const byRegionMonthSpecies = new Map<string, Map<string, number>>();
  const byCell = new Map<string, { cell: GridCell; label: string; n: number }>();
  const bySpecies = new Map<string, { n: number; category: Category; sensitivity: Sensitivity }>();
  const byMonth = new Map<string, number>();
  const bySens = new Map<Sensitivity, number>();
  const byCat = new Map<Category, number>();
  let confirmed = 0;
  let mapped = 0;

  for (const r of records) {
    const month = periodToMonth(r.period.value);
    const name = r.species.commonName;
    inc(byMonth, month);
    inc(bySens, r.sensitivity);
    inc(byCat, r.category);
    if (r.identification.status === 'confirmed') confirmed += 1;
    const sp = bySpecies.get(name);
    if (sp) sp.n += 1;
    else bySpecies.set(name, { n: 1, category: r.category, sensitivity: r.sensitivity });

    if (!r.region) continue;
    mapped += 1;
    const label = r.region.label;
    inc(byRegion, label);
    if (!byRegionSpecies.has(label)) byRegionSpecies.set(label, new Map());
    inc(byRegionSpecies.get(label)!, name);
    if (!byRegionMonth.has(label)) byRegionMonth.set(label, new Map());
    inc(byRegionMonth.get(label)!, month);
    const rmKey = `${label}|${month}`;
    if (!byRegionMonthSpecies.has(rmKey)) byRegionMonthSpecies.set(rmKey, new Map());
    inc(byRegionMonthSpecies.get(rmKey)!, name);

    const parent = parentCell(r.region.cellId);
    const c = byCell.get(parent.cellId);
    if (c) c.n += 1;
    else byCell.set(parent.cellId, { cell: parent, label, n: 1 });
  }

  const months = monthRange([...byMonth.keys()]);

  const regions: RegionSummary[] = [...byRegion.entries()]
    .map(([label, n]) => {
      const g = gate(n);
      const speciesMap = byRegionSpecies.get(label)!;
      const visible: { name: string; count: number }[] = [];
      let hidden = 0;
      if (!g.suppressed) {
        for (const [name, c] of speciesMap) {
          if (c >= k) visible.push({ name, count: c });
          else {
            hidden += 1;
            suppressedBuckets += 1;
          }
        }
      }
      visible.sort((a, b) => b.count - a.count);
      return {
        label,
        ...g,
        speciesRichness: g.suppressed ? null : visible.length,
        species: visible,
        suppressedSpeciesBuckets: hidden,
      };
    })
    .sort((a, b) => (b.count ?? -1) - (a.count ?? -1));

  const cells: CellSummary[] = [...byCell.values()].map(({ cell, label, n }) => ({ cell, label, ...gate(n) }));

  const speciesAll = [...bySpecies.entries()].map(([name, v]) => ({ name, count: v.n, category: v.category, sensitivity: v.sensitivity }));
  const species = speciesAll.filter((s) => s.count >= k).sort((a, b) => b.count - a.count);
  const suppressedSpeciesCount = speciesAll.length - species.length;
  suppressedBuckets += suppressedSpeciesCount;

  // Shannon diversity over species that clear the threshold.
  const visibleTotal = species.reduce((n, s) => n + s.count, 0);
  const shannon = visibleTotal
    ? -species.reduce((h, s) => {
        const p = s.count / visibleTotal;
        return h + p * Math.log(p);
      }, 0)
    : 0;

  const visibleRegions = regions.filter((r) => !r.suppressed);
  const regionTrends = visibleRegions.map((r) => ({
    label: r.label,
    series: months.map((month) => {
      const n = byRegionMonth.get(r.label)?.get(month) ?? 0;
      return { month, count: n === 0 ? 0 : n >= k ? n : null };
    }),
  }));

  // Statistical flags: a region-month at least 2x the mean of the preceding 3 months.
  const flags: StatisticalFlag[] = [];
  for (const r of visibleRegions) {
    const series = months.map((m) => byRegionMonth.get(r.label)?.get(m) ?? 0);
    for (let i = 3; i < months.length; i += 1) {
      const baseline = (series[i - 1] + series[i - 2] + series[i - 3]) / 3;
      const n = series[i];
      if (n >= k && baseline >= 1 && n >= 2 * baseline && n - baseline >= k) {
        const sp = byRegionMonthSpecies.get(`${r.label}|${months[i]}`) ?? new Map<string, number>();
        flags.push({
          id: `${r.label}|${months[i]}`,
          regionLabel: r.label,
          month: months[i],
          count: n,
          baselineMean: Math.round(baseline * 10) / 10,
          ratio: Math.round((n / baseline) * 10) / 10,
          topSpecies: [...sp.entries()]
            .filter(([, c]) => c >= k)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([name, count]) => ({ name, count })),
        });
      }
    }
  }
  flags.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : b.ratio - a.ratio));

  const bucketList = <K extends string>(map: Map<K, number>): Bucket<K>[] =>
    [...map.entries()].map(([key, n]) => ({ key, ...gate(n) }));

  return {
    threshold: k,
    totalRecords: records.length,
    mappedRecords: mapped,
    speciesCount: species.length,
    regionCount: visibleRegions.length,
    confirmedShare: records.length ? confirmed / records.length : 0,
    shannonIndex: Math.round(shannon * 100) / 100,
    months,
    trend: months.map((month) => ({ month, count: byMonth.get(month) ?? 0 })),
    regionTrends,
    regions,
    cells,
    species,
    suppressedSpeciesCount,
    sensitivity: bucketList(bySens),
    categories: bucketList(byCat),
    flags: flags.slice(0, 6),
    suppressedBucketCount: suppressedBuckets,
  };
}

/**
 * The minimum, threshold-safe digest handed to the cloud model.
 * Contains only buckets that cleared the threshold. No record ids, no cell ids, no notes.
 */
export function cloudDigest(a: Aggregates, datasetLabel: string) {
  return {
    dataset: datasetLabel,
    privacyThreshold: a.threshold,
    totalApprovedObservations: a.totalRecords,
    months: a.months,
    monthlyTotals: a.trend,
    regions: a.regions
      .filter((r) => !r.suppressed)
      .map((r) => ({
        region: r.label,
        observations: r.count,
        speciesAboveThreshold: r.species,
        monthly: a.regionTrends
          .find((t) => t.label === r.label)
          ?.series.filter((p) => p.count !== null)
          .map((p) => ({ month: p.month, count: p.count })),
      })),
    species: a.species.map((s) => ({ name: s.name, count: s.count, category: s.category, sensitivity: s.sensitivity })),
    statisticalFlags: a.flags.map((f) => ({
      region: f.regionLabel,
      month: f.month,
      count: f.count,
      previousThreeMonthMean: f.baselineMean,
      ratio: f.ratio,
      topSpecies: f.topSpecies,
    })),
  };
}
