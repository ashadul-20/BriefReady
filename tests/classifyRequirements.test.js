import test from 'node:test';
import assert from 'node:assert/strict';
import { splitClauses } from '../src/analysis/splitClauses.js';
import { extractRequirements } from '../src/analysis/extractRequirements.js';
import { classifyRequirements } from '../src/analysis/classifyRequirements.js';

function classifyText(rawRequest) {
  const clauses = splitClauses(rawRequest);
  const extracted = extractRequirements(rawRequest, clauses);
  return classifyRequirements(extracted, rawRequest, clauses);
}

function assertAllOffsetsMatch(rawRequest, classified) {
  for (const item of classified) {
    assert.ok(
      ['confirmed', 'unclear', 'needs_review'].includes(item.status),
      `Unexpected status: ${item.status}`
    );
    assert.ok(typeof item.reason === 'string' && item.reason.length > 0);
    assert.equal(rawRequest.slice(item.start, item.end), item.evidence);
  }
}

test('explicitly requested gallery is classified as confirmed with disposition requested', () => {
  const rawRequest = 'I need a photography portfolio website with a gallery.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const gallery = classified.find((f) => f.field === 'gallery');
  assert.equal(gallery.status, 'confirmed');
  assert.equal(gallery.disposition, 'requested');
  assert.equal(gallery.evidence, 'gallery');
  assert.equal(gallery.conflictId, null);
});

test('explicitly rejected contact form is confirmed decision with explicitly_rejected disposition', () => {
  const rawRequest = "We don't need a contact form.";
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  assert.equal(classified.length, 1);
  assert.equal(classified[0].field, 'contact_form');
  assert.equal(classified[0].status, 'confirmed');
  assert.equal(classified[0].disposition, 'explicitly_rejected');
});

test('conditional requirements like maybe contact form are classified as unclear', () => {
  const rawRequest = 'Maybe add a contact form. Add a blog if possible.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const contact = classified.find((f) => f.field === 'contact_form');
  const blog = classified.find((f) => f.field === 'blog');

  assert.equal(contact.status, 'unclear');
  assert.equal(contact.disposition, 'conditional');
  assert.equal(blog.status, 'unclear');
  assert.equal(blog.disposition, 'conditional');
});

test('ambiguous or subjective requirements (premium, modern website, fully functional) are classified as unclear', () => {
  const rawRequest = 'Make it premium. Build a modern website. Make it fully functional.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);

  const premium = classified.find((f) => f.evidence.toLowerCase() === 'premium');
  const modern = classified.find((f) => f.evidence.toLowerCase() === 'modern');
  const website = classified.find((f) => f.ruleId === 'project_type.website');
  const functional = classified.find((f) => f.field === 'subjective_quality');

  assert.equal(premium.status, 'unclear');
  assert.equal(modern.status, 'unclear');
  assert.equal(website.status, 'unclear');
  assert.equal(functional.status, 'unclear');
});

test('clear two-week deadline is classified as confirmed', () => {
  const rawRequest = 'Deliver the landing page within 2 weeks.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const timeline = classified.find((f) => f.category === 'timeline');
  assert.equal(timeline.status, 'confirmed');
  assert.equal(timeline.disposition, 'requested');
  assert.equal(timeline.evidence, 'within 2 weeks');
});

test('conflicting deadlines preserve both findings, share a conflictId, and are marked needs_review', () => {
  const rawRequest = 'Deliver it within three days. Actually, deliver it next month.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const timelines = classified.filter((f) => f.category === 'timeline');
  assert.equal(timelines.length, 2);

  assert.equal(timelines[0].status, 'needs_review');
  assert.equal(timelines[1].status, 'needs_review');
  assert.ok(timelines[0].conflictId);
  assert.equal(timelines[0].conflictId, timelines[1].conflictId);
  assert.equal(timelines[0].evidence, 'within three days');
  assert.equal(timelines[1].evidence, 'next month');
});

test('contradictory feature request and rejection are linked with a conflictId as needs_review', () => {
  const rawRequest = 'Add a contact form. Actually no contact form.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const forms = classified.filter((f) => f.field === 'contact_form');
  assert.equal(forms.length, 2);
  assert.equal(forms[0].status, 'needs_review');
  assert.equal(forms[1].status, 'needs_review');
  assert.ok(forms[0].conflictId);
  assert.equal(forms[0].conflictId, forms[1].conflictId);
});

test('unknown and uninterpretable phrases are classified as needs_review with preserved evidence', () => {
  const rawRequest = 'I need a gallery and cosmic vibes. Keep the rainy jazz cafe mood.';
  const classified = classifyText(rawRequest);

  assertAllOffsetsMatch(rawRequest, classified);
  const gallery = classified.find((f) => f.field === 'gallery');
  const unknownItems = classified.filter((f) => f.category === 'uninterpreted');

  assert.equal(gallery.status, 'confirmed');
  assert.equal(unknownItems.length, 2);
  for (const item of unknownItems) {
    assert.equal(item.status, 'needs_review');
    assert.equal(rawRequest.slice(item.start, item.end), item.evidence);
  }
});

test('invalid offset on manufactured finding fails validation cleanly to needs_review', () => {
  const classified = classifyRequirements(
    [
      {
        id: 'req-001',
        field: 'gallery',
        category: 'feature',
        value: 'Gallery',
        disposition: 'requested',
        evidence: 'manufactured text',
        start: 0,
        end: 5,
        clauseId: 'clause-1',
        ruleId: 'feature.gallery',
      },
    ],
    'hello world',
    []
  );

  assert.equal(classified[0].status, 'needs_review');
  assert.match(classified[0].reason, /validation failed/i);
});
