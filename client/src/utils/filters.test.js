import { describe, expect, it } from 'vitest';
import { applyFilter, hasActiveFilters } from './filters.js';

const params = (query) => new URLSearchParams(query);

describe('applyFilter', () => {
  it('resets pagination to page 1 when any filter, search or sort changes', () => {
    expect(applyFilter(params('severity=SEV1&page=4'), 'status', 'open').toString()).toBe('severity=SEV1&status=open');
    expect(applyFilter(params('page=3'), 'q', 'payments').toString()).toBe('q=payments');
    expect(applyFilter(params('page=2'), 'sort', 'severity').toString()).toBe('sort=severity');
  });

  it('keeps the other filters when changing the page', () => {
    expect(applyFilter(params('sla=breached&page=1'), 'page', '2').toString()).toBe('sla=breached&page=2');
  });

  it('removes a filter when its value is empty', () => {
    expect(applyFilter(params('service=search&active=true&page=2'), 'service', '').toString()).toBe('active=true');
  });

  it('does not mutate the params it was given', () => {
    const original = params('page=5');
    applyFilter(original, 'status', 'open');
    expect(original.toString()).toBe('page=5');
  });
});

describe('hasActiveFilters', () => {
  const keys = ['q', 'status', 'sla', 'sort', 'page'];

  it('ignores sort and page', () => {
    expect(hasActiveFilters(params('sort=oldest&page=3'), keys)).toBe(false);
  });

  it('detects any narrowing filter', () => {
    expect(hasActiveFilters(params('sla=at_risk'), keys)).toBe(true);
  });
});
