import { SLA_STATUS_LABELS } from '../constants/incident.js';
import { formatMinutes } from './format.js';

const TONES = { within_sla: 'ok', met: 'ok', at_risk: 'warn', breached: 'danger' };

/**
 * Badge text, colour and a one-line explanation for an incident's SLA,
 * based on the slaStatus / slaTargetMinutes / elapsedMinutes fields the API returns.
 * Returns null when the incident has no SLA data.
 */
export function describeSla({ slaStatus, slaTargetMinutes, elapsedMinutes, status }) {
  if (!slaStatus) return null;

  const target = formatMinutes(slaTargetMinutes);
  const overBy = formatMinutes(Math.max(0, elapsedMinutes - slaTargetMinutes));
  const left = formatMinutes(Math.max(0, slaTargetMinutes - elapsedMinutes));
  const took = formatMinutes(elapsedMinutes);

  let detail;
  if (status === 'resolved') {
    detail = slaStatus === 'met' ? `Resolved in ${took} (target ${target})` : `Resolved in ${took}, ${overBy} over the ${target} target`;
  } else if (slaStatus === 'breached') {
    detail = `${overBy} past the ${target} target`;
  } else {
    detail = `${left} left of ${target}`;
  }

  return { label: SLA_STATUS_LABELS[slaStatus], tone: TONES[slaStatus], detail };
}

/** 66.7 -> "66.7%", 100 -> "100%", null -> "—" */
export function formatPercent(value) {
  if (value == null) return '—';
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}
