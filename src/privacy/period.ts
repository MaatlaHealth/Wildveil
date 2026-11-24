import type { Sensitivity } from '../types';

export type PeriodGranularity = 'week' | 'month';

export const GRANULARITY_BY_SENSITIVITY: Record<Sensitivity, PeriodGranularity> = {
  standard: 'week',
  elevated: 'month',
  high: 'month',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO-8601 week of a calendar date. */
export function isoWeek(year: number, month: number, day: number): { year: number; week: number } {
  const d = new Date(Date.UTC(year, month - 1, day));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow); // Thursday of this ISO week
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

/** Generalise a local datetime (YYYY-MM-DD[THH:MM]) to a week or month. Time of day is always dropped. */
export function generalisePeriod(localDateTime: string, sensitivity: Sensitivity) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(localDateTime);
  if (!m) throw new Error('Invalid observation date');
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const granularity = GRANULARITY_BY_SENSITIVITY[sensitivity];
  if (granularity === 'month') return { value: `${year}-${pad(month)}`, granularity };
  const w = isoWeek(year, month, day);
  return { value: `${w.year}-W${pad(w.week)}`, granularity };
}

/** Month bucket (YYYY-MM) a period belongs to. ISO weeks are assigned by their Thursday. */
export function periodToMonth(value: string): string {
  const w = /^(\d{4})-W(\d{2})$/.exec(value);
  if (!w) return value;
  const year = Number(w[1]);
  const week = Number(w[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  const thursday = new Date(jan4);
  thursday.setUTCDate(jan4.getUTCDate() - jan4Dow + 4 + (week - 1) * 7);
  return `${thursday.getUTCFullYear()}-${pad(thursday.getUTCMonth() + 1)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatPeriod(value: string): string {
  const w = /^(\d{4})-W(\d{2})$/.exec(value);
  if (w) return `Week ${Number(w[2])}, ${w[1]}`;
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (m) return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return value;
}

export function formatMonthShort(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  return m ? `${MONTHS[Number(m[2]) - 1]} ’${m[1].slice(2)}` : value;
}
