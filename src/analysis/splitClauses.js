const NON_SPLITTING_ABBREVIATIONS = new Set([
  // Titles and honorifics
  'mr',
  'mrs',
  'ms',
  'mx',
  'dr',
  'prof',
  'rev',
  'hon',
  'pres',
  'gov',
  'sen',
  'rep',
  'gen',
  'col',
  'maj',
  'capt',
  'lt',
  'sgt',
  'cpl',
  'pvt',
  'sr',
  'jr',
  'st',
  // Street and place abbreviations
  'ave',
  'blvd',
  'rd',
  'ln',
  'ct',
  'apt',
  'ste',
  'mt',
  'ft',
  // Months and weekdays
  'jan',
  'feb',
  'mar',
  'apr',
  'aug',
  'sep',
  'sept',
  'oct',
  'nov',
  'dec',
  'mon',
  'tue',
  'tues',
  'wed',
  'thu',
  'thur',
  'thurs',
  'fri',
  'sat',
  'sun',
  // Common business, technical, and reference abbreviations
  'vs',
  'v',
  'fig',
  'figs',
  'no',
  'nos',
  'vol',
  'vols',
  'ch',
  'sec',
  'pp',
  'pg',
  'eq',
  'ref',
  'dept',
  'est',
  'approx',
  'min',
  'max',
  'misc',
  'tel',
  'ext',
  'inc',
  'ltd',
  'corp',
  'co',
  'llc',
  'govt',
  'univ',
  'assn',
  'bros',
  'al',
]);

const TERMINAL_PUNCTUATION_RE = /[.!?…]/;
const CLOSING_WRAPPER_RE = /["'”’)\]]/;
const WHITESPACE_RE = /\s/;
const TOKEN_CHAR_RE = /[A-Za-z0-9.]/;
const DOTTED_INITIALISM_RE = /^(?:[A-Za-z]{1,2}\.)+[A-Za-z]{1,2}$/;

function findNextNonWhitespaceIndex(input, fromIndex) {
  let idx = fromIndex;
  while (idx < input.length && WHITESPACE_RE.test(input[idx])) {
    idx += 1;
  }
  return idx;
}

function getTokenBeforeIndex(input, dotIndex, minIndex) {
  let start = dotIndex;
  while (start > minIndex && TOKEN_CHAR_RE.test(input[start - 1])) {
    start -= 1;
  }
  return {
    start,
    token: input.slice(start, dotIndex),
  };
}

function shouldSuppressSentenceSplit({
  input,
  clauseStart,
  dotIndex,
  punctCluster,
  punctEnd,
  endCluster,
  nextNonWsIndex,
}) {
  // Always split at end of input or immediately before a line break.
  if (endCluster >= input.length || nextNonWsIndex >= input.length) {
    return false;
  }
  if (input[endCluster] === '\n' || input[endCluster] === '\r') {
    return false;
  }

  const nextChar = input[nextNonWsIndex];
  const closingSlice = input.slice(punctEnd, endCluster);

  // Quoted remark inside a continuing sentence: He asked "Can we launch?" and smiled.
  if (/["'”’]$/.test(closingSlice) && /[a-z]/.test(nextChar)) {
    return true;
  }

  // Ellipsis continuing into lowercase text: Wait... what about mobile?
  if (punctCluster === '...' || punctCluster === '..' || punctCluster === '…') {
    return /[a-z]/.test(nextChar);
  }

  // Only suppress abbreviation/list logic on a single period.
  if (punctCluster !== '.') {
    return false;
  }

  const { start: tokenStart, token } = getTokenBeforeIndex(
    input,
    dotIndex,
    clauseStart
  );

  if (!token) {
    return false;
  }

  // Numbered or single-letter list prefix at the start of a clause: "1. Build..." or "A. Build..."
  if (tokenStart === clauseStart && (/^\d{1,3}$/.test(token) || /^[A-Za-z]$/.test(token))) {
    return true;
  }

  // Dotted initialisms / Latin abbreviations: e.g., i.e., a.m., p.m., U.S., Ph.D.
  if (DOTTED_INITIALISM_RE.test(token) || /^ph\.d$/i.test(token)) {
    return true;
  }

  // Single uppercase initial mid-clause: "Contact J. Smith."
  if (/^[A-Z]$/.test(token) && token !== 'I') {
    return true;
  }

  const lower = token.toLowerCase();

  // "etc." stays inline before lowercase/punctuation, but splits before a new capitalized sentence.
  if (lower === 'etc') {
    return !/[A-Z]/.test(nextChar);
  }

  if (NON_SPLITTING_ABBREVIATIONS.has(lower)) {
    return true;
  }

  return false;
}

/**
 * Split a raw client message into traceable clauses while preserving exact
 * original wording, punctuation, capitalization, and character offsets.
 *
 * @param {string} input
 * @returns {Array<{ id: string, text: string, start: number, end: number }>}
 */
export function splitClauses(input) {
  if (typeof input !== 'string' || input.length === 0) {
    return [];
  }

  const clauses = [];
  let clauseStart = null;

  function pushClause(rawEnd) {
    if (clauseStart === null) {
      return;
    }

    let end = rawEnd;
    while (end > clauseStart && WHITESPACE_RE.test(input[end - 1])) {
      end -= 1;
    }

    if (end > clauseStart) {
      clauses.push({
        id: `clause-${clauses.length + 1}`,
        text: input.slice(clauseStart, end),
        start: clauseStart,
        end,
      });
    }

    clauseStart = null;
  }

  let i = 0;
  while (i < input.length) {
    const ch = input[i];

    if (clauseStart === null) {
      if (WHITESPACE_RE.test(ch)) {
        i += 1;
        continue;
      }
      clauseStart = i;
    }

    // Newline boundary
    if (ch === '\r' || ch === '\n') {
      pushClause(i);
      if (ch === '\r' && input[i + 1] === '\n') {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    // Inline bullet separator preceded by whitespace
    if (ch === '•' && i > clauseStart && WHITESPACE_RE.test(input[i - 1])) {
      pushClause(i);
      clauseStart = i;
      i += 1;
      continue;
    }

    // Semicolon clause separator when followed by whitespace or end of input
    if (ch === ';') {
      const next = input[i + 1];
      if (next === undefined || WHITESPACE_RE.test(next)) {
        pushClause(i + 1);
      }
      i += 1;
      continue;
    }

    // Potential sentence boundary (. ! ? …)
    if (TERMINAL_PUNCTUATION_RE.test(ch)) {
      let punctEnd = i + 1;
      while (punctEnd < input.length && TERMINAL_PUNCTUATION_RE.test(input[punctEnd])) {
        punctEnd += 1;
      }

      let endCluster = punctEnd;
      while (endCluster < input.length) {
        const after = input[endCluster];
        if (CLOSING_WRAPPER_RE.test(after)) {
          endCluster += 1;
          continue;
        }
        // Handle trailing period/punctuation after a closing wrapper, e.g. "(ASAP!)."
        if (endCluster > punctEnd && TERMINAL_PUNCTUATION_RE.test(after)) {
          endCluster += 1;
          continue;
        }
        break;
      }

      const punctCluster = input.slice(i, punctEnd);

      // Must be followed by whitespace or EOF; protects decimals, URLs, emails, versions.
      if (endCluster < input.length && !WHITESPACE_RE.test(input[endCluster])) {
        i = endCluster;
        continue;
      }

      const nextNonWsIndex = findNextNonWhitespaceIndex(input, endCluster);
      const suppress = shouldSuppressSentenceSplit({
        input,
        clauseStart,
        dotIndex: i,
        punctCluster,
        punctEnd,
        endCluster,
        nextNonWsIndex,
      });

      if (!suppress) {
        pushClause(endCluster);
      }

      i = endCluster;
      continue;
    }

    i += 1;
  }

  pushClause(input.length);

  return clauses;
}
