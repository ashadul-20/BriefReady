import test from 'node:test';
import assert from 'node:assert/strict';
import { splitClauses } from '../src/analysis/splitClauses.js';

function assertTraceableAndLossless(input, clauses) {
  let cursor = 0;

  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i];
    assert.equal(clause.id, `clause-${i + 1}`);
    assert.ok(Number.isInteger(clause.start) && clause.start >= cursor);
    assert.ok(Number.isInteger(clause.end) && clause.end > clause.start);
    assert.ok(clause.end <= input.length);
    assert.equal(input.slice(clause.start, clause.end), clause.text);

    // Gap before this clause must be pure whitespace
    const gap = input.slice(cursor, clause.start);
    assert.match(gap, /^\s*$/);
    cursor = clause.end;
  }

  // Trailing gap must be pure whitespace
  assert.match(input.slice(cursor), /^\s*$/);

  // Every non-whitespace character in input is preserved in order
  const expectedNonWs = input.replace(/\s+/g, '');
  const actualNonWs = clauses.map((c) => c.text.replace(/\s+/g, '')).join('');
  assert.equal(actualNonWs, expectedNonWs);
}

test('empty and whitespace-only inputs return an empty array', () => {
  assert.deepEqual(splitClauses(''), []);
  assert.deepEqual(splitClauses('   \t\n\r\n  '), []);
  assert.deepEqual(splitClauses(null), []);
  assert.deepEqual(splitClauses(undefined), []);
});

test('single sentence preserves exact wording, punctuation, capitalization, and offsets', () => {
  const input = 'I need a photography portfolio website.';
  const clauses = splitClauses(input);

  assert.deepEqual(clauses, [
    {
      id: 'clause-1',
      text: 'I need a photography portfolio website.',
      start: 0,
      end: 39,
    },
  ]);
  assertTraceableAndLossless(input, clauses);
});

test('multiple sentences split accurately with exact offsets', () => {
  const input = 'We need a client portal. It must work on mobile! Can we launch in Q3?';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'We need a client portal.',
      'It must work on mobile!',
      'Can we launch in Q3?',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('multiple lines and CRLF newlines split cleanly without discarding text', () => {
  const input = 'Line one without period\r\n\r\nLine two here\n\n\n- Bullet item one\n- Bullet item two';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'Line one without period',
      'Line two here',
      '- Bullet item one',
      '- Bullet item two',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('extra leading, trailing, and inter-clause whitespace is handled accurately', () => {
  const input = '   First   clause.     Second\tclause!   \n   Third line   ';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    ['First   clause.', 'Second\tclause!', 'Third line']
  );
  assertTraceableAndLossless(input, clauses);
});

test('decimal numbers, versions, currency, and URLs do not cause false splits', () => {
  const input =
    'Budget is $2.5k for v1.2.0 with 99.9% uptime on example.com. Target version is 2.0. Next we test.';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'Budget is $2.5k for v1.2.0 with 99.9% uptime on example.com.',
      'Target version is 2.0.',
      'Next we test.',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('common abbreviations and initials do not cause false splits', () => {
  const input =
    'Dr. Sarah Lee and J. R. Smith want integrations (e.g. Stripe, HubSpot, etc. and Slack). Launch is Jan. 15 at 9 a.m. in the U.S. market.';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'Dr. Sarah Lee and J. R. Smith want integrations (e.g. Stripe, HubSpot, etc. and Slack).',
      'Launch is Jan. 15 at 9 a.m. in the U.S. market.',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('etc. splits before a new capitalized sentence while staying inline before lowercase', () => {
  const input = 'Include login, roles, etc. Also add dark mode.';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    ['Include login, roles, etc.', 'Also add dark mode.']
  );
  assertTraceableAndLossless(input, clauses);
});

test('mixed punctuation, quotes, parentheses, semicolons, numbered lists, and bullets work cleanly', () => {
  const input =
    'Wait, really?! He asked "Can we ship Friday?" and smiled. Build login; add billing. 1. Setup repo. (Urgent!). Next: review.';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'Wait, really?!',
      'He asked "Can we ship Friday?" and smiled.',
      'Build login;',
      'add billing.',
      '1. Setup repo.',
      '(Urgent!).',
      'Next: review.',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('ellipses continue inline before lowercase and split before capitalized sentence', () => {
  const input = 'Maybe... we add exports later. Not sure yet... Let us decide tomorrow.';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    [
      'Maybe... we add exports later.',
      'Not sure yet...',
      'Let us decide tomorrow.',
    ]
  );
  assertTraceableAndLossless(input, clauses);
});

test('exact reconstruction of original input from clauses and original whitespace gaps', () => {
  const input =
    '  Hi team,\r\nWe need an MVP (approx. $3.5k).  Include auth;  billing; and reports!  \n\n  • Fast load • Mobile ready  ';
  const clauses = splitClauses(input);

  assertTraceableAndLossless(input, clauses);

  // Full verbatim reconstruction using slice gaps + clause.text
  let rebuilt = '';
  let pos = 0;
  for (const clause of clauses) {
    rebuilt += input.slice(pos, clause.start);
    rebuilt += clause.text;
    pos = clause.end;
  }
  rebuilt += input.slice(pos);

  assert.equal(rebuilt, input);
});

test('preserves exact offsets across leading/trailing spaces, tabs, CRLF, and multiple blank lines', () => {
  const input =
    ' \t  Lead with spaces.\r\n\r\n\t  \t\r\nSecond\twith\ttabs.\r\n\n\n\tTrailing line. \t  ';
  const clauses = splitClauses(input);

  assert.deepEqual(
    clauses.map((c) => c.text),
    ['Lead with spaces.', 'Second\twith\ttabs.', 'Trailing line.']
  );
  assertTraceableAndLossless(input, clauses);
  assert.equal(clauses[0].start, 4);
  assert.equal(input.slice(clauses[0].start, clauses[0].end), 'Lead with spaces.');
  assert.equal(input.slice(clauses[1].start, clauses[1].end), 'Second\twith\ttabs.');
  assert.equal(input.slice(clauses[2].start, clauses[2].end), 'Trailing line.');
});
