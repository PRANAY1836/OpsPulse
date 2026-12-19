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

/**
 * Resolution targets (SLA) per severity, in minutes.
 * An incident "meets" its SLA when it is resolved within this time after being reported.
 */
export const SLA_TARGET_MINUTES = {
  SEV1: 60, // 1 hour
  SEV2: 240, // 4 hours
  SEV3: 1440, // 1 day
  SEV4: 4320, // 3 days
};

/** An active incident is "at risk" once this share of its SLA has elapsed. */
export const SLA_AT_RISK_RATIO = 0.75;

// Resolved incidents are 'met' or 'breached'; active ones are 'within_sla', 'at_risk' or 'breached'.
export const SLA_STATUSES = ['within_sla', 'at_risk', 'breached', 'met'];
