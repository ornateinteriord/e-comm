import { useEffect, useState } from 'react';

export type DatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_7_days'
  | 'this_month'
  | 'last_30_days'
  | 'last_month'
  | 'this_year'
  | 'custom';

export interface DateFilterValue {
  preset: DatePreset;
  customFrom: string; // YYYY-MM-DD
  customTo: string;   // YYYY-MM-DD
}

export const DEFAULT_DATE_FILTER: DateFilterValue = {
  preset: 'all',
  customFrom: '',
  customTo: '',
};

export interface DatePresetOption {
  value: DatePreset;
  label: string;
  shortLabel: string;
  quickChip?: boolean;
}

export const DATE_PRESET_OPTIONS: DatePresetOption[] = [
  { value: 'all', label: 'All Time', shortLabel: 'All', quickChip: true },
  { value: 'today', label: 'Today', shortLabel: 'Today', quickChip: true },
  { value: 'yesterday', label: 'Yesterday', shortLabel: 'Yesterday' },
  { value: 'this_week', label: 'This Week', shortLabel: 'This Week', quickChip: true },
  { value: 'last_7_days', label: 'Last 7 Days', shortLabel: 'Last 7d' },
  { value: 'this_month', label: 'This Month', shortLabel: 'This Month', quickChip: true },
  { value: 'last_30_days', label: 'Last 30 Days', shortLabel: 'Last 30d' },
  { value: 'last_month', label: 'Last Month', shortLabel: 'Last Month' },
  { value: 'this_year', label: 'This Year', shortLabel: 'This Year' },
  { value: 'custom', label: 'Custom Range', shortLabel: 'Custom', quickChip: true },
];

export interface ResolvedDateRange {
  from?: Date;
  to?: Date;
  fromIso?: string;
  toIso?: string;
  label: string;
  rangeText?: string;
  isActive: boolean;
  isInvalidCustom: boolean;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function parseLocalDateInput(yyyyMmDd: string): Date | null {
  const trimmed = yyyyMmDd.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatCompactSpan(from?: Date, to?: Date): string | undefined {
  if (!from && !to) return undefined;
  if (from && to) {
    const sameDay =
      from.getFullYear() === to.getFullYear() &&
      from.getMonth() === to.getMonth() &&
      from.getDate() === to.getDate();
    if (sameDay) return formatShortDate(from);
    const sameYear = from.getFullYear() === to.getFullYear();
    const left = from.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
    const right = formatShortDate(to);
    return `${left} – ${right}`;
  }
  if (from) return `From ${formatShortDate(from)}`;
  if (to) return `Until ${formatShortDate(to)}`;
  return undefined;
}

export function toInputDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveDateRange(
  filter: DateFilterValue,
  now: Date = new Date(),
): ResolvedDateRange {
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  switch (filter.preset) {
    case 'all':
      return { label: 'All Time', isActive: false, isInvalidCustom: false };

    case 'today': {
      return {
        from: todayStart,
        to: todayEnd,
        fromIso: todayStart.toISOString(),
        toIso: todayEnd.toISOString(),
        label: 'Today',
        rangeText: formatCompactSpan(todayStart, todayEnd),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'yesterday': {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      const from = startOfDay(y);
      const to = endOfDay(y);
      return {
        from,
        to,
        fromIso: from.toISOString(),
        toIso: to.toISOString(),
        label: 'Yesterday',
        rangeText: formatCompactSpan(from, to),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'this_week': {
      // Monday-start week (ISO / India standard)
      const dayOfWeek = now.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
      const diffToMonday = (dayOfWeek + 6) % 7;
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
      const from = startOfDay(monday);
      const to = endOfDay(sunday);
      return {
        from,
        to,
        fromIso: from.toISOString(),
        toIso: to.toISOString(),
        label: 'This Week',
        rangeText: formatCompactSpan(from, to),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'last_7_days': {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      const from = startOfDay(start);
      return {
        from,
        to: todayEnd,
        fromIso: from.toISOString(),
        toIso: todayEnd.toISOString(),
        label: 'Last 7 Days',
        rangeText: formatCompactSpan(from, todayEnd),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'this_month': {
      const from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return {
        from,
        to,
        fromIso: from.toISOString(),
        toIso: to.toISOString(),
        label: 'This Month',
        rangeText: formatCompactSpan(from, to),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'last_30_days': {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      const from = startOfDay(start);
      return {
        from,
        to: todayEnd,
        fromIso: from.toISOString(),
        toIso: todayEnd.toISOString(),
        label: 'Last 30 Days',
        rangeText: formatCompactSpan(from, todayEnd),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'last_month': {
      const from = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      const to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return {
        from,
        to,
        fromIso: from.toISOString(),
        toIso: to.toISOString(),
        label: 'Last Month',
        rangeText: formatCompactSpan(from, to),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'this_year': {
      const from = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      const to = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      return {
        from,
        to,
        fromIso: from.toISOString(),
        toIso: to.toISOString(),
        label: 'This Year',
        rangeText: formatCompactSpan(from, to),
        isActive: true,
        isInvalidCustom: false,
      };
    }

    case 'custom': {
      const parsedFrom = filter.customFrom ? parseLocalDateInput(filter.customFrom) : null;
      const parsedTo = filter.customTo ? parseLocalDateInput(filter.customTo) : null;
      const from = parsedFrom ? startOfDay(parsedFrom) : undefined;
      const to = parsedTo ? endOfDay(parsedTo) : undefined;
      const isInvalidCustom = Boolean(from && to && from.getTime() > to.getTime());
      const hasAnyBound = Boolean(from || to);

      return {
        from,
        to,
        fromIso: !isInvalidCustom && from ? from.toISOString() : undefined,
        toIso: !isInvalidCustom && to ? to.toISOString() : undefined,
        label: 'Custom Range',
        rangeText: formatCompactSpan(from, to),
        isActive: hasAnyBound,
        isInvalidCustom,
      };
    }

    default:
      return { label: 'All Time', isActive: false, isInvalidCustom: false };
  }
}

export function matchesDateFilter(
  dateInput: string | Date | number | null | undefined,
  filter: DateFilterValue,
  now: Date = new Date(),
): boolean {
  const resolved = resolveDateRange(filter, now);
  if (!resolved.isActive || resolved.isInvalidCustom) {
    return true;
  }
  if (!dateInput) return false;
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const ms = parsed.getTime();
  if (Number.isNaN(ms)) return false;

  if (resolved.from && ms < resolved.from.getTime()) return false;
  if (resolved.to && ms > resolved.to.getTime()) return false;
  return true;
}

export function matchesSearch(
  query: string,
  fields: Array<string | number | boolean | null | undefined>,
): boolean {
  const clean = query.trim().toLowerCase();
  if (!clean) return true;

  const haystack = fields
    .filter((f) => f !== null && f !== undefined && String(f).trim() !== '')
    .map((f) => String(f).toLowerCase())
    .join(' ');

  if (!haystack) return false;
  if (haystack.includes(clean)) return true;

  const tokens = clean.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

export function buildDateQueryParams(
  params: URLSearchParams,
  filter: DateFilterValue,
  now: Date = new Date(),
): void {
  const resolved = resolveDateRange(filter, now);
  if (!resolved.isActive || resolved.isInvalidCustom) return;
  if (resolved.fromIso) params.set('dateFrom', resolved.fromIso);
  if (resolved.toIso) params.set('dateTo', resolved.toIso);
}

export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportRowsToCsv<T>(
  filename: string,
  columns: Array<CsvColumn<T>>,
  rows: T[],
): void {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(c.value(row))).join(','),
  );
  const csv = ['\uFEFF' + headerLine, ...dataLines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
