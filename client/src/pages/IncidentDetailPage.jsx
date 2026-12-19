import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/client.js';
import { incidentApi, userApi } from '../api/endpoints.js';
import { SeverityBadge, StatusBadge } from '../components/Badges.jsx';
import { ErrorBanner, Spinner } from '../components/Feedback.jsx';
import IncidentForm from '../components/IncidentForm.jsx';
import Timeline from '../components/Timeline.jsx';
import { STATUS_TRANSITIONS, transitionLabel } from '../constants/incident.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, incidentDuration } from '../utils/format.js';

export default function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: incident, loading, error, reload, setData } = useApi(() => incidentApi.get(id), [id]);
  const users = useApi(() => userApi.list(), []);

  const [editing, setEditing] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  if (loading && !incident) return <Spinner />;
  if (error) {
    return (
      <div className="stack">
        <Link to="/incidents">← Back to incidents</Link>
        <ErrorBanner message={error} onRetry={reload} />
      </div>
    );
  }

  /** Runs a mutation, swaps in the updated incident, and shows any error. */
  async function run(action) {
    setBusy(true);
    setActionError('');
    try {
      const updated = await action();
      if (updated) setData(updated);
      return true;
    } catch (err) {
      setActionError(getErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleStatus(nextStatus) {
    const ok = await run(() => incidentApi.changeStatus(id, nextStatus, statusNote.trim()));
    if (ok) setStatusNote('');
  }

  async function handleAddNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    const ok = await run(() => incidentApi.addNote(id, note.trim()));
    if (ok) setNote('');
  }

  async function handleUpdate(values) {
    // Let IncidentForm display server validation errors, so don't use run() here.
    const updated = await incidentApi.update(id, values);
    setData(updated);
    setEditing(false);
  }

  async function handleDelete() {
    if (!window.confirm('Delete this incident permanently? This cannot be undone.')) return;
    const ok = await run(() => incidentApi.remove(id).then(() => null));
    if (ok) navigate('/incidents', { replace: true });
  }

  const isReporter = incident.reportedBy?._id === user._id;
  const nextStatuses = STATUS_TRANSITIONS[incident.status];

  return (
    <div className="stack">
      <Link to="/incidents" className="back-link">
        ← Back to incidents
      </Link>

      <div className="page-header">
        <div>
          <div className="inline-badges">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <code>{incident.service}</code>
          </div>
          <h1>{incident.title}</h1>
          <p className="muted">
            Reported by {incident.reportedBy?.name ?? 'deleted user'} · {formatDateTime(incident.createdAt)}
          </p>
        </div>
        {!editing && (
          <div className="page-header__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
              Edit
            </button>
            {isReporter && (
              <button type="button" className="btn btn--danger" onClick={handleDelete} disabled={busy}>
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      <ErrorBanner message={actionError} />

      <div className="detail-grid">
        <div className="stack">
          {editing ? (
            <div className="card">
              <h2>Edit incident</h2>
              <IncidentForm
                initialValues={{
                  title: incident.title,
                  description: incident.description,
                  service: incident.service,
                  severity: incident.severity,
                  assignee: incident.assignee?._id || '',
                }}
                users={users.data || []}
                onSubmit={handleUpdate}
                onCancel={() => setEditing(false)}
                submitLabel="Save changes"
              />
            </div>
          ) : (
            <div className="card">
              <h2>Description</h2>
              <p className="pre-wrap">{incident.description || <span className="muted">No description provided.</span>}</p>
            </div>
          )}

          <div className="card">
            <h2>Timeline</h2>
            <form className="note-form" onSubmit={handleAddNote}>
              <textarea
                rows={2}
                placeholder="Add an update, finding or next step…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={1000}
                aria-label="New note"
              />
              <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !note.trim()}>
                Add note
              </button>
            </form>
            <Timeline entries={incident.timeline} />
          </div>
        </div>

        <aside className="stack">
          <div className="card">
            <h2>Update status</h2>
            <textarea
              rows={2}
              placeholder="Optional note for this change (e.g. root cause)"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              maxLength={1000}
              aria-label="Status change note"
            />
            <div className="status-actions">
              {nextStatuses.map((next) => (
                <button
                  key={next}
                  type="button"
                  className={`btn ${next === 'resolved' ? 'btn--success' : 'btn--secondary'}`}
                  disabled={busy}
                  onClick={() => handleStatus(next)}
                >
                  {transitionLabel(incident.status, next)}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Details</h2>
            <dl className="details">
              <dt>Assignee</dt>
              <dd>{incident.assignee?.name || <span className="muted">Unassigned</span>}</dd>
              <dt>{incident.resolvedAt ? 'Time to resolve' : 'Open for'}</dt>
              <dd>{incidentDuration(incident)}</dd>
              {incident.resolvedAt && (
                <>
                  <dt>Resolved</dt>
                  <dd>{formatDateTime(incident.resolvedAt)}</dd>
                </>
              )}
              <dt>Last updated</dt>
              <dd>{formatDateTime(incident.updatedAt)}</dd>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
