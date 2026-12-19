// SEV1 is the most critical. Values sort correctly as plain strings (SEV1 < SEV2 ...).
export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export const STATUSES = ['open', 'investigating', 'monitoring', 'resolved'];

/**
 * Incident lifecycle as a small state machine.
 * Key = current status, value = statuses it may move to next.
 * "resolved -> investigating" is how an incident gets re-opened.
 */
export const STATUS_TRANSITIONS = {
  open: ['investigating', 'resolved'],
  investigating: ['monitoring', 'resolved'],
  monitoring: ['investigating', 'resolved'],
  resolved: ['investigating'],
};

export const TIMELINE_TYPES = ['created', 'status_change', 'note', 'updated'];
