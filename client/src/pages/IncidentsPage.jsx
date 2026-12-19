import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { incidentApi } from '../api/endpoints.js';
import { SeverityBadge, StatusBadge } from '../components/Badges.jsx';
import { EmptyState, ErrorBanner, Spinner } from '../components/Feedback.jsx';
import Pagination from '../components/Pagination.jsx';
import { SEVERITIES, STATUSES } from '../constants/incident.js';
import { useApi } from '../hooks/useApi.js';
import { capitalize, incidentDuration, timeAgo } from '../utils/format.js';

const FILTER_KEYS = ['q', 'status', 'severity', 'service', 'active', 'assignedToMe', 'sort', 'page'];
const SEARCH_DELAY_MS = 350;

/**
 * Filters live in the URL (?status=open&page=2) so a filtered view can be
 * bookmarked, shared, and survives a refresh or the back button.
 */
export default function IncidentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || '']));
  const page = Number(filters.page) || 1;

  const [searchText, setSearchText] = useState(filters.q);

  const { data, loading, error, reload } = useApi(
    () => incidentApi.list({ ...filters, page, limit: 10 }),
    [searchParams.toString()],
  );

  function updateFilter(key, value) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page'); // any filter change goes back to page 1
      return next;
    });
  }

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  async function handleExport() {
    setExporting(true);
    setExportError('');
    try {
      const blob = await incidentApi.exportCsv({ ...filters, page: '' }); // export every page
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'incidents.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Could not export incidents. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  // Wait until the user stops typing before searching.
  useEffect(() => {
    if (searchText === (searchParams.get('q') || '')) return;
    const timer = setTimeout(() => updateFilter('q', searchText.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when the typed text changes
  }, [searchText]);

  const hasFilters = FILTER_KEYS.some((key) => key !== 'page' && key !== 'sort' && filters[key]);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Incidents</h1>
          <p className="muted">Search, filter and drill into every reported incident.</p>
        </div>
        <div>
          <button type="button" className="btn btn--ghost" onClick={handleExport} disabled={exporting}>
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>{' '}
          <Link to="/incidents/new" className="btn btn--primary">
            + Report incident
          </Link>
        </div>
      </div>

      <div className="card filters">
        <input
          type="search"
          placeholder="Search title or service…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          aria-label="Search incidents"
          className="filters__search"
        />
        <select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {capitalize(s)}
            </option>
          ))}
        </select>
        <select value={filters.severity} onChange={(e) => updateFilter('severity', e.target.value)} aria-label="Severity">
          <option value="">Any severity</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={filters.sort || 'newest'} onChange={(e) => updateFilter('sort', e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="severity">Most severe first</option>
        </select>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={filters.active === 'true'}
            onChange={(e) => updateFilter('active', e.target.checked ? 'true' : '')}
          />
          Active only
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={filters.assignedToMe === 'true'}
            onChange={(e) => updateFilter('assignedToMe', e.target.checked ? 'true' : '')}
          />
          Assigned to me
        </label>
        {hasFilters && (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setSearchText('');
              setSearchParams({});
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={reload} />
      <ErrorBanner message={exportError} />

      <div className="card card--flush">
        {loading && !data ? (
          <Spinner />
        ) : data?.data.length === 0 ? (
          <EmptyState title={hasFilters ? 'No incidents match these filters' : 'No incidents yet'}>
            {hasFilters ? 'Try clearing a filter.' : 'When something breaks, report it here.'}
          </EmptyState>
        ) : (
          data && (
            <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Title</th>
                    <th>Service</th>
                    <th>Status</th>
                    <th>Assignee</th>
                    <th>Reported</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((inc) => (
                    <tr key={inc._id} onClick={() => navigate(`/incidents/${inc._id}`)} className="table__row-link">
                      <td>
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td>
                        <Link to={`/incidents/${inc._id}`} onClick={(e) => e.stopPropagation()}>
                          {inc.title}
                        </Link>
                      </td>
                      <td>
                        <code>{inc.service}</code>
                      </td>
                      <td>
                        <StatusBadge status={inc.status} />
                      </td>
                      <td>{inc.assignee?.name || <span className="muted">Unassigned</span>}</td>
                      <td className="muted">{timeAgo(inc.createdAt)}</td>
                      <td className="muted">{incidentDuration(inc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {data && (
        <Pagination
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          onChange={(p) => updateFilter('page', String(p))}
        />
      )}
    </div>
  );
}
