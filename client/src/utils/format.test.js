import { describe, expect, it } from 'vitest';
import { formatDuration, formatMinutes, formatUpdatedAgo, incidentDuration, timeAgo } from './format.js';

const MIN = 60 * 1000;

describe('formatDuration', () => {
  it.each([
    [null, '—'],
    [30 * 1000, '<1m'],
    [5 * MIN, '5m'],
    [60 * MIN, '1h'],
    [95 * MIN, '1h 35m'],
    [24 * 60 * MIN, '1d'],
    [26 * 60 * MIN + 10 * MIN, '1d 2h'],
  ])('%s ms -> %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('formatMinutes', () => {
  it('handles null (no resolved incidents yet)', () => {
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(90)).toBe('1h 30m');
  });
});

describe('timeAgo', () => {
  it('uses the largest unit only', () => {
    const now = Date.parse('2026-01-01T12:00:00Z');
    expect(timeAgo('2026-01-01T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-01-01T09:30:00Z', now)).toBe('2h ago');
  });
});

describe('incidentDuration', () => {
  it('uses resolvedAt when the incident is resolved', () => {
    const incident = { createdAt: '2026-01-01T10:00:00Z', resolvedAt: '2026-01-01T11:30:00Z' };
    expect(incidentDuration(incident)).toBe('1h 30m');
  });

  it('uses "now" while the incident is still open', () => {
    const now = Date.parse('2026-01-01T10:45:00Z');
    expect(incidentDuration({ createdAt: '2026-01-01T10:00:00Z', resolvedAt: null }, now)).toBe('45m');
  });
});

describe('formatUpdatedAgo', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  it.each([
    [null, 'never'],
    [now - 2_000, 'just now'],
    [now - 25_000, '25s ago'],
    [now - 3 * 60_000, '3m ago'],
    [now - 2 * 60 * 60_000, '2h ago'],
  ])('%s -> %s', (timestamp, expected) => {
    expect(formatUpdatedAgo(timestamp, now)).toBe(expected);
  });
});
