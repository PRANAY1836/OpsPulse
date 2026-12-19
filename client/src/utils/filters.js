/**
 * Returns new URL search params with one filter changed.
 * - an empty value removes the filter from the URL
 * - changing anything other than the page resets pagination to page 1,
 *   so you never land on "page 4 of 1" after narrowing the results.
 */
export function applyFilter(params, key, value) {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  if (key !== 'page') next.delete('page');
  return next;
}

/** True when any filter that narrows the results is set (sort and page don't count). */
export function hasActiveFilters(params, keys) {
  return keys.some((key) => key !== 'page' && key !== 'sort' && params.get(key));
}
