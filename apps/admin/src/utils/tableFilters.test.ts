import { describe, expect, it } from 'vitest';
import {
  buildDateQueryParams,
  DEFAULT_DATE_FILTER,
  matchesDateFilter,
  matchesSearch,
  resolveDateRange,
} from './tableFilters';

describe('tableFilters date & search utilities', () => {
  // Wednesday, 2 Dec 2026 14:30 local time
  const fixedNow = new Date(2026, 11, 2, 14, 30, 0, 0);

  it('returns inactive range for "all"', () => {
    const resolved = resolveDateRange(DEFAULT_DATE_FILTER, fixedNow);
    expect(resolved.isActive).toBe(false);
    expect(resolved.from).toBeUndefined();
    expect(resolved.to).toBeUndefined();
  });

  it('resolves "today" to local day start and end', () => {
    const resolved = resolveDateRange({ preset: 'today', customFrom: '', customTo: '' }, fixedNow);
    expect(resolved.isActive).toBe(true);
    expect(resolved.from?.getFullYear()).toBe(2026);
    expect(resolved.from?.getMonth()).toBe(11);
    expect(resolved.from?.getDate()).toBe(2);
    expect(resolved.from?.getHours()).toBe(0);
    expect(resolved.to?.getHours()).toBe(23);
    expect(resolved.to?.getMinutes()).toBe(59);

    expect(matchesDateFilter(new Date(2026, 11, 2, 0, 5), { preset: 'today', customFrom: '', customTo: '' }, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 11, 1, 23, 59), { preset: 'today', customFrom: '', customTo: '' }, fixedNow)).toBe(false);
  });

  it('resolves "yesterday" to the previous calendar day', () => {
    const filter = { preset: 'yesterday' as const, customFrom: '', customTo: '' };
    expect(matchesDateFilter(new Date(2026, 11, 1, 10, 0), filter, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 11, 2, 0, 1), filter, fixedNow)).toBe(false);
  });

  it('resolves "this_week" with Monday start across month boundaries', () => {
    // 2 Dec 2026 is Wednesday -> Monday of this week is 30 Nov 2026, Sunday is 6 Dec 2026
    const filter = { preset: 'this_week' as const, customFrom: '', customTo: '' };
    const resolved = resolveDateRange(filter, fixedNow);
    expect(resolved.from?.getMonth()).toBe(10); // Nov
    expect(resolved.from?.getDate()).toBe(30);
    expect(resolved.to?.getMonth()).toBe(11); // Dec
    expect(resolved.to?.getDate()).toBe(6);

    expect(matchesDateFilter(new Date(2026, 10, 30, 8, 0), filter, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 29, 23, 59), filter, fixedNow)).toBe(false);

    // Also test Sunday edge case (6 Dec 2026 -> still Monday 30 Nov .. Sunday 6 Dec)
    const sunday = new Date(2026, 11, 6, 18, 0);
    const resolvedSunday = resolveDateRange(filter, sunday);
    expect(resolvedSunday.from?.getMonth()).toBe(10);
    expect(resolvedSunday.from?.getDate()).toBe(30);
  });

  it('resolves "this_month" and "last_month" accurately', () => {
    const thisMonth = { preset: 'this_month' as const, customFrom: '', customTo: '' };
    const lastMonth = { preset: 'last_month' as const, customFrom: '', customTo: '' };

    expect(matchesDateFilter(new Date(2026, 11, 1, 0, 0), thisMonth, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 11, 31, 23, 59), thisMonth, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 30, 23, 59), thisMonth, fixedNow)).toBe(false);

    expect(matchesDateFilter(new Date(2026, 10, 15, 12, 0), lastMonth, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 30, 23, 59), lastMonth, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 11, 1, 0, 0), lastMonth, fixedNow)).toBe(false);
  });

  it('resolves "custom" range and flags invalid inverted ranges', () => {
    const valid = { preset: 'custom' as const, customFrom: '2026-11-25', customTo: '2026-12-02' };
    expect(matchesDateFilter(new Date(2026, 10, 25, 0, 0), valid, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 11, 2, 23, 59), valid, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 24, 23, 59), valid, fixedNow)).toBe(false);

    const invalid = { preset: 'custom' as const, customFrom: '2026-12-05', customTo: '2026-12-01' };
    const resolvedInvalid = resolveDateRange(invalid, fixedNow);
    expect(resolvedInvalid.isInvalidCustom).toBe(true);
    expect(resolvedInvalid.fromIso).toBeUndefined();
    expect(resolvedInvalid.toIso).toBeUndefined();

    const params = new URLSearchParams();
    buildDateQueryParams(params, invalid, fixedNow);
    expect(params.has('dateFrom')).toBe(false);
    expect(params.has('dateTo')).toBe(false);
  });

  it('resolves "last_7_days", "last_30_days", and "this_year" accurately', () => {
    const last7 = { preset: 'last_7_days' as const, customFrom: '', customTo: '' };
    const last30 = { preset: 'last_30_days' as const, customFrom: '', customTo: '' };
    const thisYear = { preset: 'this_year' as const, customFrom: '', customTo: '' };

    // fixedNow is 2 Dec 2026 -> 6 days back is 26 Nov 2026
    expect(matchesDateFilter(new Date(2026, 10, 26, 0, 0), last7, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 25, 23, 59), last7, fixedNow)).toBe(false);

    // 29 days back from 2 Dec 2026 is 3 Nov 2026
    expect(matchesDateFilter(new Date(2026, 10, 3, 0, 0), last30, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2026, 10, 2, 23, 59), last30, fixedNow)).toBe(false);

    expect(matchesDateFilter(new Date(2026, 0, 1, 0, 0), thisYear, fixedNow)).toBe(true);
    expect(matchesDateFilter(new Date(2025, 11, 31, 23, 59), thisYear, fixedNow)).toBe(false);

    // Missing or invalid date returns false when date filter is active
    expect(matchesDateFilter(null, last7, fixedNow)).toBe(false);
    expect(matchesDateFilter('not-a-date', last7, fixedNow)).toBe(false);
  });

  it('builds URLSearchParams for active date ranges', () => {
    const params = new URLSearchParams();
    buildDateQueryParams(params, { preset: 'today', customFrom: '', customTo: '' }, fixedNow);
    expect(params.get('dateFrom')).toBeTruthy();
    expect(params.get('dateTo')).toBeTruthy();
  });

  it('matches multi-token search across heterogeneous columns', () => {
    const fields = ['ORD-1042', 'Aarav Sharma', '9876543210', 'Bengaluru'];
    expect(matchesSearch('', fields)).toBe(true);
    expect(matchesSearch('aarav', fields)).toBe(true);
    expect(matchesSearch('aarav 3210', fields)).toBe(true);
    expect(matchesSearch('ord-1042 bengaluru', fields)).toBe(true);
    expect(matchesSearch('mumbai', fields)).toBe(false);
  });
});
