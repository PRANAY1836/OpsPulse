import { Link } from 'react-router-dom';

/**
 * Simple horizontal bar chart built with CSS (no chart library needed).
 * items: [{ label, value, color?, hint?, to? }]
 * When an item has `to`, the whole row is a link (dashboard drill-down).
 */
export default function BarList({ items, emptyText = 'No data yet' }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  if (max === 0) return <p className="muted small">{emptyText}</p>;

  return (
    <ul className="barlist">
      {items.map((item) => {
        const content = (
          <>
            <span className="barlist__label">{item.label}</span>
            <span className="barlist__track">
              <span
                className="barlist__fill"
                style={{ width: `${(item.value / max) * 100}%`, background: item.color }}
              />
            </span>
            <span className="barlist__value">
              {item.value}
              {item.hint && <span className="muted small"> {item.hint}</span>}
            </span>
          </>
        );
        return (
          <li key={item.label}>
            {item.to ? (
              <Link to={item.to} className="barlist__row barlist__row--link" title={`View ${item.label} incidents`}>
                {content}
              </Link>
            ) : (
              <div className="barlist__row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
