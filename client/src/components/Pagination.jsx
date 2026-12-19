export default function Pagination({ page, totalPages, total, onChange }) {
  if (total === 0) return null;
  return (
    <div className="pagination">
      <span className="muted">
        {total} incident{total === 1 ? '' : 's'} · page {page} of {totalPages}
      </span>
      <div className="pagination__buttons">
        <button type="button" className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          ← Previous
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
