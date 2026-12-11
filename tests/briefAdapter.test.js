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
  assert.equal(vm.counts.missing, 0);
  assert.equal(vm.groupedFindings.confirmed.length, 2);
  assert.equal(vm.groupedFindings.rejected.length, 1);
  assert.equal(vm.groupedFindings.unclear.length, 1);
  assert.equal(vm.groupedFindings.missing.length, 0);
  assert.equal(
    vm.counts.confirmed +
      vm.counts.unclear +
      vm.counts.missing +
      vm.counts.needsReview +
      vm.counts.rejected +
      vm.counts.superseded +
      vm.counts.deferred,
    vm.counts.total
  );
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
  assert.match(questionsText, /\[MEDIUM \| Impact 60\]/);
  assert.equal(checklistText.includes('- [ ] [UNCLEAR]'), true);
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

test('preserves and exports all evidenceReferences for merged capabilities', () => {
  const analysis = analyzeRequest(
    'Customers can purchase products and place orders online.'
  );
  const fullText = formatFullBriefText(analysis.generatedBrief);
  const confirmedText = formatConfirmedScopeText(analysis.generatedBrief);

  assert.match(fullText, /\(Evidence: "purchase products", "place orders online"\)/);
  assert.match(confirmedText, /\(Evidence: "purchase products", "place orders online"\)/);
});

test('resolves unique confirmed replacement text for superseded brief items without mutating supersededBy', () => {
  const mockBrief = {
    id: 'brief-001',
    title: 'Dental clinic website',
    status: 'draft',
    overview: 'Confirmed project type: Dental clinic website.',
    sections: [
      {
        id: 'functional',
        title: 'Functional Requirements',
        items: [
          {
            id: 'brief-item-004',
            text: 'Email confirmation after receptionist approval',
            generatedText: 'Email confirmation after receptionist approval',
            field: 'email_confirmation',
            category: 'feature',
            status: 'confirmed',
            disposition: 'requested',
            evidence:
              'After the receptionist approves an appointment, the patient should receive an email confirmation.',
            start: 147,
            end: 240,
            sourceFindingIds: ['ai-req-004'],
            edited: false,
          },
        ],
      },
      {
        id: 'superseded',
        title: 'Superseded / Historical Decisions',
        items: [
          {
            id: 'brief-item-012',
            text: 'Appointment confirmations by SMS — Replaced by: later client revision',
            generatedText:
              'Appointment confirmations by SMS — Replaced by: later client revision',
            field: 'sms_confirmation',
            category: 'feature',
            status: 'superseded',
            disposition: 'superseded',
            evidence:
              'Earlier, we discussed sending appointment confirmations by SMS, but that decision has now been replaced',
            reason: 'SMS confirmation decision was superseded by email confirmations.',
            start: 752,
            end: 855,
            sourceFindingIds: ['ai-req-013'],
            supersededBy: null,
            edited: false,
          },
        ],
      },
    ],
  };

  const displaySections = getBriefDisplaySections(mockBrief);
  const supersededSection = displaySections.find((s) => s.id === 'superseded');
  assert.equal(supersededSection.items.length, 1);
  assert.equal(
    supersededSection.items[0].text,
    'Appointment confirmations by SMS — Replaced by: Email confirmation after receptionist approval'
  );
  assert.equal(supersededSection.items[0].replacementTargetItemId, 'brief-item-004');
  // Never fabricate or persist supersededBy on the underlying brief item
  assert.equal(mockBrief.sections[1].items[0].supersededBy, null);

  const exported = formatFullBriefText(mockBrief);
  assert.match(
    exported,
    /Replaced by: Email confirmation after receptionist approval/
  );
});

test('retains safe fallback when replacement match is missing or ambiguous', () => {
  const ambiguousBrief = {
    id: 'brief-002',
    title: 'Clinic website',
    status: 'draft',
    overview: 'Overview',
    sections: [
      {
        id: 'functional',
        title: 'Functional Requirements',
        items: [
          {
            id: 'brief-item-a',
            text: 'Email confirmation for bookings',
            generatedText: 'Email confirmation for bookings',
            status: 'confirmed',
            disposition: 'requested',
            evidence: 'email confirmation for bookings',
            sourceFindingIds: ['req-1'],
            edited: false,
          },
          {
            id: 'brief-item-b',
            text: 'Email confirmation for cancellations',
            generatedText: 'Email confirmation for cancellations',
            status: 'confirmed',
            disposition: 'requested',
            evidence: 'email confirmation for cancellations',
            sourceFindingIds: ['req-2'],
            edited: false,
          },
        ],
      },
      {
        id: 'superseded',
        title: 'Superseded / Historical Decisions',
        items: [
          {
            id: 'brief-item-s',
            text: 'Appointment confirmations by SMS — Replaced by: later client revision',
            generatedText:
              'Appointment confirmations by SMS — Replaced by: later client revision',
            status: 'superseded',
            disposition: 'superseded',
            evidence:
              'Earlier, we discussed sending appointment confirmations by SMS, but that decision has now been replaced',
            reason: 'Superseded by email confirmations.',
            sourceFindingIds: ['req-3'],
            supersededBy: null,
            edited: false,
          },
        ],
      },
    ],
  };

  const displaySections = getBriefDisplaySections(ambiguousBrief);
  const supersededSection = displaySections.find((s) => s.id === 'superseded');
  assert.equal(
    supersededSection.items[0].text,
    'Appointment confirmations by SMS — Replaced by: later client revision'
  );
  assert.equal(supersededSection.items[0].replacementTargetItemId, undefined);
});
