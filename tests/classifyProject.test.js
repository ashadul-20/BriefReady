import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRequirements } from '../src/analysis/extractRequirements.js';
import { classifyProject } from '../src/analysis/classifyProject.js';

test('classifies photography portfolio as portfolio', () => {
  const rawRequest = 'I need a photography portfolio website with a gallery.';
  const result = classifyProject(extractRequirements(rawRequest), rawRequest);

  assert.equal(result.primaryType, 'portfolio');
  assert.deepEqual(result.types, ['portfolio']);
  assert.equal(result.isMultiType, false);
  assert.equal(result.status, 'confirmed');
  assert.equal(result.needsReview, false);
});

test('classifies business website, ecommerce, dashboard, mobile_app, web_application, and api_backend', () => {
  const cases = [
    ['Build a company website with contact form.', 'business_website'],
    ['Create an e-commerce store with product catalog.', 'ecommerce'],
    ['We need an analytics dashboard for sales metrics.', 'dashboard'],
    ['Build a mobile app for iOS and Android.', 'mobile_app'],
    ['Develop a SaaS platform for onboarding clients.', 'web_application'],
    ['Build a REST API backend for partners.', 'api_backend'],
  ];

  for (const [text, expectedType] of cases) {
    const result = classifyProject(extractRequirements(text), text);
    assert.equal(result.primaryType, expectedType, `Failed for: ${text}`);
    assert.deepEqual(result.types, [expectedType]);
    assert.equal(result.status, 'confirmed');
  }
});

test('supports multiple project types when request genuinely combines categories', () => {
  const rawRequest =
    'We need an e-commerce store and a mobile app for iOS and Android.';
  const result = classifyProject(extractRequirements(rawRequest), rawRequest);

  assert.equal(result.primaryType, 'ecommerce');
  assert.deepEqual(result.types, ['ecommerce', 'mobile_app']);
  assert.equal(result.isMultiType, true);
  assert.equal(result.status, 'confirmed');
  assert.equal(result.needsReview, false);
});

test('returns unknown with needsReview when project type cannot be determined confidently', () => {
  const rawRequest = 'Make it premium and keep the cosmic vibes.';
  const result = classifyProject(extractRequirements(rawRequest), rawRequest);

  assert.equal(result.primaryType, 'unknown');
  assert.deepEqual(result.types, ['unknown']);
  assert.equal(result.status, 'needs_review');
  assert.equal(result.needsReview, true);
});

test('generic website without clear domain returns unknown rather than forcing a template', () => {
  const rawRequest = 'Build a modern website.';
  const result = classifyProject(extractRequirements(rawRequest), rawRequest);

  assert.equal(result.primaryType, 'unknown');
  assert.deepEqual(result.types, ['unknown']);
  assert.equal(result.needsReview, true);
});
