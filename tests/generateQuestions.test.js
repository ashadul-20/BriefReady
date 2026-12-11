import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { generateQuestions } from '../src/analysis/generateQuestions.js';
import {
  IMPACT_WEIGHTS,
  prioritizeQuestions,
} from '../src/analysis/impactPrioritizer.js';

function assertValidQuestions(questions) {
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    assert.equal(q.id, `question-${String(i + 1).padStart(3, '0')}`);
    assert.ok(typeof q.field === 'string' && q.field.length > 0);
    assert.ok(typeof q.question === 'string' && q.question.endsWith('?'));
    assert.ok(['high', 'medium', 'low'].includes(q.priority));
    assert.equal(typeof q.impactScore, 'number');
    assert.ok(Object.hasOwn(IMPACT_WEIGHTS, q.impactCategory));
    assert.ok(typeof q.reason === 'string' && q.reason.length > 0);
    assert.ok(Array.isArray(q.sourceFindingIds) && q.sourceFindingIds.length >= 1);
    assert.equal(q.status, 'open');

    if (i > 0) {
      assert.ok(questions[i - 1].impactScore >= q.impactScore);
    }
  }
}

test('high-priority payment-provider question is ranked first with score 95', () => {
  const result = analyzeRequest(
    'Build an e-commerce store selling physical products with a product catalog where customers can pay online.'
  );

  assertValidQuestions(result.questions);
  const first = result.questions[0];
  assert.equal(first.field, 'payment_provider');
  assert.equal(first.priority, 'high');
  assert.equal(first.impactScore, 95);
  assert.equal(first.impactCategory, 'payment');
  assert.match(first.question, /payment provider/i);
  assert.ok(first.sourceFindingIds.some((id) => id.startsWith('missing-')));
});

test('high-impact missing scope, medium-priority content responsibility, and low-priority design questions rank accurately', () => {
  const result = analyzeRequest(
    'I need a photography portfolio website with a gallery. Make it premium.'
  );

  assertValidQuestions(result.questions);

  const scopeQ = result.questions.find((q) => q.field === 'page_count');
  const responsibilityQ = result.questions.find((q) => q.field === 'domain_hosting');
  const designQ = result.questions.find((q) => q.field === 'visual_style');

  assert.ok(scopeQ);
  assert.equal(scopeQ.priority, 'medium');
  assert.equal(scopeQ.impactScore, 60);
  assert.equal(scopeQ.impactCategory, 'optional_scope');
  assert.equal(scopeQ.question, 'How many pages or sections should the portfolio contain?');
  assert.equal(scopeQ.sourceFindingIds.length, 1);

  assert.ok(responsibilityQ);
  assert.equal(responsibilityQ.priority, 'medium');
  assert.equal(responsibilityQ.impactScore, 58);
  assert.equal(responsibilityQ.impactCategory, 'content_responsibilities');
  assert.equal(responsibilityQ.question, 'Who will manage domain ownership and hosting?');
  assert.equal(responsibilityQ.sourceFindingIds.length, 1);

  assert.ok(designQ);
  assert.equal(designQ.priority, 'low');
  assert.equal(designQ.impactScore, 35);
  assert.equal(designQ.impactCategory, 'visual_preferences');
  assert.match(designQ.question, /"premium"/i);

  assert.ok(scopeQ.impactScore > responsibilityQ.impactScore);
  assert.ok(responsibilityQ.impactScore > designQ.impactScore);
});

test('generic ecommerce request asks product-nature clarification without shipping or inventory questions', () => {
  const result = analyzeRequest('I need an e-commerce store.');

  assertValidQuestions(result.questions);
  const fields = result.questions.map((q) => q.field);

  assert.ok(fields.includes('product_nature'));
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('inventory_management'), false);

  const natureQ = result.questions.find((q) => q.field === 'product_nature');
  assert.match(natureQ.question, /physical, digital, or both/i);
  assert.equal(natureQ.priority, 'high');
});

test('digital-only ecommerce store produces no shipping or inventory questions', () => {
  const result = analyzeRequest(
    'I need an e-commerce store to sell digital downloads and ebooks.'
  );

  assertValidQuestions(result.questions);
  const fields = result.questions.map((q) => q.field);
  assert.equal(fields.includes('product_nature'), false);
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('inventory_management'), false);
});

test('physical-products ecommerce store includes relevant shipping fulfillment and inventory questions', () => {
  const result = analyzeRequest(
    'I need an e-commerce store selling physical products.'
  );

  assertValidQuestions(result.questions);
  const fields = result.questions.map((q) => q.field);
  assert.ok(fields.includes('shipping_fulfilment'));
  assert.ok(fields.includes('inventory_management'));
});

test('rejected features generate no questions', () => {
  const result = analyzeRequest(
    "We need a company website. We don't need a contact form."
  );

  assertValidQuestions(result.questions);
  const fields = result.questions.map((q) => q.field);
  assert.equal(fields.includes('contact_form'), false);
  assert.equal(fields.includes('contact_method'), false);
});

test('confirmed features generate no unnecessary questions', () => {
  const result = analyzeRequest(
    'I need a 5-page photography portfolio website with 30 photos, a gallery, and contact form. We own the domain and will handle hosting on Vercel.'
  );

  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.questions, []);
});

test('unclear findings generate targeted clarification questions', () => {
  const result = analyzeRequest(
    'Build a company website. Maybe add a contact form. Tight budget, launch ASAP.'
  );

  assertValidQuestions(result.questions);

  const contactQ = result.questions.find((q) => q.field === 'contact_form');
  const budgetQ = result.questions.find((q) => q.field === 'budget_constraint');
  const timelineQ = result.questions.find((q) => q.field === 'deadline');

  assert.ok(contactQ);
  assert.match(contactQ.question, /contact form/i);
  assert.ok(budgetQ);
  assert.equal(budgetQ.priority, 'high');
  assert.ok(timelineQ);
  assert.equal(timelineQ.priority, 'medium');
});

test('uninterpretable needs_review phrases do not become client questions, while conflictIds emit one neutral question', () => {
  const result = analyzeRequest(
    'Keep the rainy jazz cafe energy. Deliver it within three days. Actually, deliver it next month.'
  );

  assert.ok(result.findings.every((f) => f.status === 'needs_review'));
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].field, 'conflict_conflict-001');
  assert.match(result.questions[0].question, /within three days/i);
  assert.match(result.questions[0].question, /next month/i);
  assert.equal(result.questions.some((q) => /jazz cafe/i.test(q.question)), false);
});

test('prevents duplicate questions for repeated unclear mentions of the same field', () => {
  const questions = generateQuestions({
    projectClassification: { primaryType: 'business_website', types: ['business_website'] },
    findings: [
      {
        id: 'req-001',
        field: 'contact_form',
        category: 'feature',
        value: 'Contact Form',
        status: 'unclear',
        disposition: 'conditional',
        evidence: 'contact form',
        reason: 'Conditional phrasing.',
      },
      {
        id: 'req-002',
        field: 'contact_form',
        category: 'feature',
        value: 'Contact Form',
        status: 'unclear',
        disposition: 'uncertain',
        evidence: 'contact form',
        reason: 'Uncertain phrasing.',
      },
    ],
    missing: [],
  });

  assertValidQuestions(questions);
  assert.equal(questions.length, 1);
  assert.deepEqual(questions[0].sourceFindingIds, ['req-001', 'req-002']);
});

test('deterministic question ordering produces identical results across repeated runs', () => {
  const input =
    'Build an analytics dashboard with a tight budget and maybe dark mode. Needs to feel modern.';

  const run1 = analyzeRequest(input).questions;
  const run2 = analyzeRequest(input).questions;
  const run3 = prioritizeQuestions([...run1].reverse());

  assert.deepEqual(run1, run2);
  assert.deepEqual(run1, run3);
});

test('unknown project type avoids irrelevant domain-specific questions', () => {
  const result = analyzeRequest('Build a modern website.');

  assert.equal(result.projectClassification.primaryType, 'unknown');
  assert.deepEqual(result.missing, []);
  assertValidQuestions(result.questions);

  const fields = result.questions.map((q) => q.field);
  assert.equal(fields.includes('product_catalog'), false);
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('data_sources'), false);
  assert.ok(fields.includes('project_type'));
  assert.ok(fields.includes('visual_style'));
});

test('preserves uppercase acronyms like SMS in unclear feature clarification questions', () => {
  const questions = generateQuestions({
    projectClassification: { primaryType: 'booking_platform', types: ['booking_platform'] },
    findings: [
      {
        id: 'ai-req-009',
        field: 'sms_reminders',
        category: 'feature',
        value: 'SMS reminders',
        status: 'unclear',
        disposition: 'uncertain',
        evidence: 'We are considering SMS reminders, but we have not decided whether to include them.',
        reason: 'Client is considering SMS reminders but has not decided.',
      },
    ],
    missing: [],
  });

  assertValidQuestions(questions);
  assert.equal(questions.length, 1);
  assert.match(questions[0].question, /^Should SMS reminders /);
});
