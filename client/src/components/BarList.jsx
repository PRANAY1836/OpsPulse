/**
 * Simple horizontal bar chart built with CSS (no chart library needed).
 * items: [{ label, value, color?, hint? }]
 */
export default function BarList({ items, emptyText = 'No data yet' }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  if (max === 0) return <p className="muted small">{emptyText}</p>;

  return (
    <ul className="barlist">
      {items.map((item) => (
        <li key={item.label} className="barlist__row">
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
        </li>
      ))}
    </ul>
  );
}
