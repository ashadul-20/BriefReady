import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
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

test('Case A: online store to sell printed books classifies as ecommerce with no generic website ambiguity', () => {
  const rawRequest = 'I want an online store to sell printed books.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'ecommerce');
  assert.equal(result.projectClassification.status, 'confirmed');
  assert.equal(
    result.findings.some((f) => f.category === 'project_type' && f.status === 'unclear'),
    false
  );
});

test('Case B: e-commerce website with follow-up generic website mention creates no unclear website finding', () => {
  const rawRequest = 'Build an e-commerce website. The website should have a shopping cart.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'ecommerce');
  assert.equal(result.projectClassification.status, 'confirmed');

  const projectFindings = result.findings.filter((f) => f.category === 'project_type');
  assert.equal(projectFindings.length, 1);
  assert.equal(projectFindings[0].status, 'confirmed');
  assert.equal(projectFindings[0].evidence, 'e-commerce website');
  assert.equal(projectFindings[0].resolvedMentions?.[0]?.evidence, 'website');
  assert.equal(rawRequest.slice(projectFindings[0].start, projectFindings[0].end), 'e-commerce website');
  assert.equal(
    result.findings.some((f) => f.field === 'project_type' && f.status === 'unclear'),
    false
  );
  assert.equal(
    result.questions.some((q) => q.field === 'project_type'),
    false
  );
});

test('Case C: photography portfolio website classifies as portfolio with no generic website ambiguity', () => {
  const rawRequest = 'I need a photography portfolio website.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'portfolio');
  const projectFindings = result.findings.filter((f) => f.category === 'project_type');
  assert.equal(projectFindings.length, 1);
  assert.equal(projectFindings[0].status, 'confirmed');
});

test('Case D: bare "I need a website." retains unknown/unclear project type behavior', () => {
  const rawRequest = 'I need a website.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'unknown');
  assert.equal(result.projectClassification.needsReview, true);

  const projectFindings = result.findings.filter((f) => f.category === 'project_type');
  assert.equal(projectFindings.length, 1);
  assert.equal(projectFindings[0].status, 'unclear');
  assert.equal(projectFindings[0].evidence, 'website');
});

test('Case E: online store and separate portfolio website recognizes both without treating either as ambiguous', () => {
  const rawRequest = 'I need an online store and a separate portfolio website.';
  const result = analyzeRequest(rawRequest);

  assert.deepEqual(result.projectClassification.types, ['ecommerce', 'portfolio']);
  assert.equal(result.projectClassification.isMultiType, true);
  assert.equal(result.projectClassification.status, 'confirmed');

  const projectFindings = result.findings.filter((f) => f.category === 'project_type');
  assert.equal(projectFindings.length, 2);
  assert.ok(projectFindings.every((f) => f.status === 'confirmed'));
});

test('resolves generic site, web platform, and online platform mentions even when appearing before explicit type', () => {
  const rawRequest =
    'The web platform needs a gallery. The site is a photography portfolio. Make the online platform fast.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'portfolio');
  const projectFindings = result.findings.filter((f) => f.category === 'project_type');
  assert.equal(projectFindings.length, 1);
  assert.equal(projectFindings[0].status, 'confirmed');
  assert.equal(projectFindings[0].evidence, 'photography portfolio');
  assert.deepEqual(
    projectFindings[0].resolvedMentions.map((m) => m.evidence),
    ['web platform', 'site', 'online platform']
  );
});
