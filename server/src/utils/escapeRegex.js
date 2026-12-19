/** Makes user input safe to put inside a RegExp (matches it literally). */
export function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
