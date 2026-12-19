import { describe, expect, it } from 'vitest';
import { describeSla, formatPercent } from './sla.js';

describe('describeSla', () => {
  it('returns null when the incident has no SLA data', () => {
    expect(describeSla({ status: 'open' })).toBeNull();
  });

  it('describes an active incident within its SLA', () => {
    expect(describeSla({ status: 'open', slaStatus: 'within_sla', slaTargetMinutes: 240, elapsedMinutes: 90 })).toEqual({
      label: 'Within SLA',
      tone: 'ok',
      detail: '2h 30m left of 4h',
    });
  });

  it('describes an at-risk incident', () => {
    const sla = describeSla({ status: 'investigating', slaStatus: 'at_risk', slaTargetMinutes: 60, elapsedMinutes: 50 });
    expect(sla).toEqual({ label: 'SLA At Risk', tone: 'warn', detail: '10m left of 1h' });
  });

  it('describes an active breach with how far over the target it is', () => {
    const sla = describeSla({ status: 'open', slaStatus: 'breached', slaTargetMinutes: 60, elapsedMinutes: 200 });
    expect(sla).toEqual({ label: 'SLA Breached', tone: 'danger', detail: '2h 20m past the 1h target' });
  });

  it('describes resolved incidents that met or missed the SLA', () => {
    expect(describeSla({ status: 'resolved', slaStatus: 'met', slaTargetMinutes: 1440, elapsedMinutes: 540 })).toEqual({
      label: 'SLA Met',
      tone: 'ok',
      detail: 'Resolved in 9h (target 1d)',
    });
    expect(describeSla({ status: 'resolved', slaStatus: 'breached', slaTargetMinutes: 240, elapsedMinutes: 300 }).detail).toBe(
      'Resolved in 5h, 1h over the 4h target',
    );
  });
});

describe('formatPercent', () => {
  it.each([
    [null, '—'],
    [100, '100%'],
    [0, '0%'],
    [66.7, '66.7%'],
  ])('%s -> %s', (input, expected) => {
    expect(formatPercent(input)).toBe(expected);
  });
});
