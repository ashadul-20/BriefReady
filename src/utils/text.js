/**
 * Normalize whitespace and line endings for internal text inspection only.
 * Never use offsets from this normalized string to slice original source text.
 *
 * @param {string} input
 * @returns {string}
 */
export function normalizeRequestText(input) {
  if (typeof input !== 'string') {
    return '';
  }

  return input.replace(/\r\n?/g, '\n').trim();
}

/**
 * Count non-empty lines in a block of text.
 * @param {string} input
 * @returns {number}
 */
export function countLines(input) {
  const normalized = normalizeRequestText(input);
  if (!normalized) {
    return 0;
  }

  return normalized.split('\n').filter((line) => line.trim().length > 0).length;
}
