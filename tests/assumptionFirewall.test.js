import test from 'node:test';
import assert from 'node:assert/strict';
import { runAssumptionFirewall } from '../src/analysis/assumptionFirewall.js';

test('accepts only confirmed requested findings with valid exact evidence', () => {
  const rawRequest = 'I need a photography portfolio website with a gallery.';
  const result = runAssumptionFirewall({
    rawRequest,
    findings: [
      {
        id: 'req-001',
        field: 'gallery',
        category: 'feature',
        value: 'Gallery',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'gallery',
        start: 46,
        end: 53,
        clauseId: 'clause-1',
        ruleId: 'feature.gallery',
        reason: 'Explicitly requested.',
      },
    ],
  });

  assert.equal(result.acceptedConfirmed.length, 1);
  assert.equal(result.acceptedConfirmed[0].id, 'req-001');
  assert.equal(result.excludedItems.length, 0);
  assert.equal(result.blockedFindings.length, 0);
  assert.equal(result.validationIssues.length, 0);
});

test('blocks invalid or mismatched evidence and routes to needs_review', () => {
  const rawRequest = 'I need a portfolio website.';
  const result = runAssumptionFirewall({
    rawRequest,
    findings: [
      {
        id: 'req-001',
        field: 'gallery',
        category: 'feature',
        value: 'Gallery',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'gallery',
        start: 0,
        end: 7,
        clauseId: 'clause-1',
        ruleId: 'feature.gallery',
      },
      {
        id: 'req-002',
        field: 'blog',
        category: 'feature',
        value: 'Blog',
        status: 'confirmed',
        disposition: 'requested',
        evidence: '',
        start: 0,
        end: 0,
      },
    ],
  });

  assert.equal(result.acceptedConfirmed.length, 0);
  assert.equal(result.blockedFindings.length, 2);
  assert.ok(result.blockedFindings.every((f) => f.status === 'needs_review'));
  assert.equal(result.validationIssues.length, 2);
  assert.equal(result.validationIssues[0].code, 'INVALID_EVIDENCE');
});

test('routes explicitly rejected findings to excludedItems and never to acceptedConfirmed', () => {
  const rawRequest = "We don't need a contact form.";
  const result = runAssumptionFirewall({
    rawRequest,
    findings: [
      {
        id: 'req-001',
        field: 'contact_form',
        category: 'feature',
        value: 'Contact Form',
        status: 'confirmed',
        disposition: 'explicitly_rejected',
        evidence: 'contact form',
        start: 16,
        end: 28,
        clauseId: 'clause-1',
        ruleId: 'feature.contact_form',
      },
    ],
  });

  assert.equal(result.acceptedConfirmed.length, 0);
  assert.equal(result.rejectedFindings.length, 1);
  assert.equal(result.excludedItems.length, 1);
  assert.equal(result.excludedItems[0].evidence, 'contact form');
});

test('blocks conditional, subjective, contradictory, uninterpretable, and missing findings even if labeled confirmed', () => {
  const rawRequest =
    'Maybe add a blog. Make it premium. Deliver in 3 days. Keep cosmic vibes.';
  const result = runAssumptionFirewall({
    rawRequest,
    findings: [
      {
        id: 'req-001',
        field: 'blog',
        category: 'feature',
        value: 'Blog',
        status: 'confirmed',
        disposition: 'conditional',
        evidence: 'blog',
        start: 12,
        end: 16,
      },
      {
        id: 'req-002',
        field: 'visual_style',
        category: 'design',
        value: 'Premium',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'premium',
        start: 26,
        end: 33,
      },
      {
        id: 'req-003',
        field: 'duration',
        category: 'timeline',
        value: 'in 3 days',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'in 3 days',
        start: 43,
        end: 52,
        conflictId: 'conflict-001',
      },
      {
        id: 'req-004',
        field: 'uninterpreted_statement',
        category: 'uninterpreted',
        value: 'Keep cosmic vibes.',
        status: 'confirmed',
        disposition: 'uncertain',
        evidence: 'Keep cosmic vibes.',
        start: 54,
        end: 72,
      },
      {
        id: 'missing-001',
        field: 'hosting',
        category: 'responsibility',
        value: null,
        status: 'confirmed',
        disposition: 'unknown',
        evidence: null,
      },
    ],
  });

  assert.equal(result.acceptedConfirmed.length, 0);
  assert.equal(result.blockedFindings.length, 5);
  assert.equal(result.validationIssues.length, 5);
});

test('blocks findings whose evidenceReferences contain invalid or mismatched offsets', () => {
  const rawRequest = 'Customers can purchase products and place orders online.';
  const result = runAssumptionFirewall({
    rawRequest,
    findings: [
      {
        id: 'req-001',
        field: 'purchase_order_placement',
        category: 'feature',
        value: 'Purchase / Order Placement',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'purchase products',
        start: 14,
        end: 31,
        evidenceReferences: [
          { evidence: 'purchase products', start: 14, end: 31, clauseId: 'clause-1' },
          { evidence: 'forged reference', start: 0, end: 9, clauseId: 'clause-1' },
        ],
      },
    ],
  });

  assert.equal(result.acceptedConfirmed.length, 0);
  assert.equal(result.blockedFindings.length, 1);
  assert.equal(result.blockedFindings[0].status, 'needs_review');
  assert.equal(result.validationIssues[0].code, 'INVALID_EVIDENCE');
});
