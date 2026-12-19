// Mirrors server/src/constants/incident.js - keep the two in sync.
export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export const SEVERITY_LABELS = {
  SEV1: 'SEV1 · Critical',
  SEV2: 'SEV2 · Major',
  SEV3: 'SEV3 · Minor',
  SEV4: 'SEV4 · Low',
};

export const STATUSES = ['open', 'investigating', 'monitoring', 'resolved'];

export const STATUS_TRANSITIONS = {
  open: ['investigating', 'resolved'],
  investigating: ['monitoring', 'resolved'],
  monitoring: ['investigating', 'resolved'],
  resolved: ['investigating'],
};

/** Button text for moving to a status, given where we are now. */
export function transitionLabel(from, to) {
  if (from === 'resolved' && to === 'investigating') return 'Re-open';
  if (to === 'investigating') return 'Start investigating';
  if (to === 'monitoring') return 'Fix deployed · Monitor';
  return 'Mark resolved';
}
