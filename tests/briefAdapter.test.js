import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import {
  buildDashboardViewModel,
  editBriefItem,
  formatConfirmedScopeText,
  formatFullBriefText,
  formatQuestionsText,
  formatUnresolvedChecklistText,
  getBriefDisplaySections,
  isValidStoredWorkspace,
  MAX_REQUEST_LENGTH,
  resetBriefItem,
  validateRequestInput,
} from '../src/utils/briefAdapter.js';

test('validateRequestInput rejects blank and oversized inputs cleanly', () => {
  assert.equal(validateRequestInput('').valid, false);
  assert.equal(validateRequestInput('   \n\t ').valid, false);
  assert.equal(validateRequestInput('a'.repeat(MAX_REQUEST_LENGTH + 1)).valid, false);
  assert.equal(validateRequestInput('Build a portfolio website.').valid, true);
});

test('buildDashboardViewModel derives exact counts and groups from analyzeRequest output', () => {
  const analysis = analyzeRequest(
    "I need a photography portfolio website with a gallery. We don't need a contact form. Make it premium."
  );
  const vm = buildDashboardViewModel(analysis);

  assert.equal(vm.projectTypeLabel, 'Portfolio Website');
  assert.equal(vm.validationValid, true);
  assert.equal(vm.counts.confirmed, 2);
  assert.equal(vm.counts.rejected, 1);
  assert.equal(vm.counts.unclear, 1);
  assert.equal(vm.counts.missing, 4);
  assert.equal(vm.groupedFindings.confirmed.length, 2);
  assert.equal(vm.groupedFindings.rejected.length, 1);
  assert.equal(vm.groupedFindings.unclear.length, 1);
  assert.equal(vm.groupedFindings.missing.length, 4);
});

test('editBriefItem and resetBriefItem preserve evidence, status, and generated wording', () => {
  const analysis = analyzeRequest('I need a photography portfolio website with a gallery.');
  const brief = analysis.generatedBrief;
  const functional = brief.sections.find((s) => s.id === 'functional');
  const gallery = functional.items[0];

  const edited = editBriefItem(brief, 'functional', gallery.id, 'Responsive photo gallery');
  const editedItem = edited.sections.find((s) => s.id === 'functional').items[0];

  assert.equal(editedItem.text, 'Responsive photo gallery');
  assert.equal(editedItem.generatedText, 'Gallery');
  assert.equal(editedItem.edited, true);
  assert.equal(editedItem.evidence, 'gallery');
  assert.equal(editedItem.status, 'confirmed');

  const reset = resetBriefItem(edited, 'functional', gallery.id);
  const resetItem = reset.sections.find((s) => s.id === 'functional').items[0];
  assert.equal(resetItem.text, 'Gallery');
  assert.equal(resetItem.edited, false);
});

test('getBriefDisplaySections surfaces Payment & Integrations when payment or tech items exist', () => {
  const analysis = analyzeRequest(
    'Build an e-commerce store using React where customers can pay online with Stripe.'
  );
  const display = getBriefDisplaySections(analysis.generatedBrief);

  const paymentSection = display.find((s) => s.id === 'payment_integrations');
  assert.ok(paymentSection);
  assert.equal(paymentSection.title, 'Payment & Integrations');
  assert.ok(paymentSection.items.some((i) => i.field === 'technology_preference'));
  assert.ok(paymentSection.items.some((i) => i.field === 'payment_provider'));
  assert.ok(paymentSection.items.every((i) => i.sourceSectionId === 'functional'));
});

test('export formatters produce clean brief, confirmed scope, questions, and unresolved checklist', () => {
  const analysis = analyzeRequest(
    "I need a photography portfolio website with a gallery. We don't need a contact form. Make it premium."
  );
  const edited = editBriefItem(
    analysis.generatedBrief,
    'functional',
    analysis.generatedBrief.sections.find((s) => s.id === 'functional').items[0].id,
    'Curated photo gallery'
  );

  const fullText = formatFullBriefText(edited);
  const confirmedOnly = formatConfirmedScopeText(edited);
  const questionsText = formatQuestionsText(analysis.questions);
  const checklistText = formatUnresolvedChecklistText(edited);

  assert.match(fullText, /\[Edited by you — Original generated: "Gallery"\]/);
  assert.match(fullText, /Client Exclusions/);
  assert.match(confirmedOnly, /Curated photo gallery/);
  assert.equal(confirmedOnly.includes('Client Exclusions'), false);
  assert.equal(confirmedOnly.includes('Excluded: Contact Form'), false);
  assert.match(questionsText, /\[HIGH \| Impact 80\]/);
  assert.match(checklistText, /- \[ \] \[MISSING\]/);
});

test('isValidStoredWorkspace safely rejects malformed or outdated payloads', () => {
  assert.equal(isValidStoredWorkspace(null), false);
  assert.equal(isValidStoredWorkspace({ version: 0, rawRequest: 'hi' }), false);
  assert.equal(isValidStoredWorkspace({ version: 1, rawRequest: 'hi', analysis: {} }), false);

  const analysis = analyzeRequest('I need a photography portfolio website.');
  assert.equal(
    isValidStoredWorkspace({ version: 1, rawRequest: 'I need a photography portfolio website.', analysis }),
    true
  );
  assert.equal(
    isValidStoredWorkspace({ version: 1, rawRequest: '', analysis: null }),
    true
  );
});
