import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { createEmptyBrief } from '../src/analysis/briefSchema.js';

test('analyzeRequest preserves blank rawRequest verbatim and returns idle brief', () => {
  const original = '   \n\t \r\n  ';
  const result = analyzeRequest(original);

  assert.equal(result.status, 'idle');
  assert.equal(result.rawRequest, original);
  assert.deepEqual(result.clauses, []);
  assert.equal(result.projectClassification.primaryType, 'unknown');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.questions, []);
  assert.equal(result.generatedBrief, null);
  assert.equal(result.validation, null);
  assert.deepEqual(result.sections, createEmptyBrief().sections);
  assert.deepEqual(result.evidence, []);
});

test('analyzeRequest defaults non-string input safely to empty rawRequest', () => {
  const result = analyzeRequest(null);

  assert.equal(result.status, 'idle');
  assert.equal(result.rawRequest, '');
  assert.deepEqual(result.clauses, []);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.questions, []);
});

test('analyzeRequest preserves exact rawRequest and aligns clause offsets to original CRLF text', () => {
  const original = 'Build an onboarding portal\r\nLaunch next quarter';
  const result = analyzeRequest(original);

  assert.equal(result.version, 1);
  assert.equal(result.status, 'placeholder');
  assert.equal(result.rawRequest, original);
  assert.match(result.summary, /2 clause\(s\)/);
  assert.match(result.summary, /2 line\(s\)/);
  assert.equal(result.clauses.length, 2);

  for (const clause of result.clauses) {
    assert.equal(result.rawRequest.slice(clause.start, clause.end), clause.text);
  }

  assert.deepEqual(result.clauses, [
    {
      id: 'clause-1',
      text: 'Build an onboarding portal',
      start: 0,
      end: 26,
    },
    {
      id: 'clause-2',
      text: 'Launch next quarter',
      start: 28,
      end: 47,
    },
  ]);
  assert.ok(result.generatedAt);
  assert.ok(Array.isArray(result.sections.objectives));
  assert.ok(Array.isArray(result.evidence));
});

test('analyzeRequest preserves leading/trailing spaces, tabs, CRLF, and multiple blank lines verbatim', () => {
  const original =
    '   \tFirst requirement:   Client Portal.\r\n\r\n\t\r\n  \tSecond\trequirement!\t\n\n\n   Third line.   ';
  const result = analyzeRequest(original);

  assert.equal(result.rawRequest, original);
  assert.equal(result.clauses.length, 3);
  assert.deepEqual(
    result.clauses.map((c) => c.text),
    [
      'First requirement:   Client Portal.',
      'Second\trequirement!',
      'Third line.',
    ]
  );

  for (const clause of result.clauses) {
    assert.equal(original.slice(clause.start, clause.end), clause.text);
    assert.equal(result.rawRequest.slice(clause.start, clause.end), clause.text);
  }

  assert.ok(Array.isArray(result.findings));
  assert.ok(result.findings.length >= 1);
  for (const finding of result.findings) {
    assert.equal(result.rawRequest.slice(finding.start, finding.end), finding.evidence);
    assert.ok(['confirmed', 'unclear', 'needs_review'].includes(finding.status));
  }
  assert.ok(result.projectClassification);
  assert.ok(Array.isArray(result.missing));
  assert.ok(Array.isArray(result.questions));
  assert.ok(result.firewall);
  assert.ok(result.generatedBrief);
  assert.equal(result.validation.valid, true);
});
