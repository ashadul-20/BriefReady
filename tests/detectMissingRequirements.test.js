import test from 'node:test';
import assert from 'node:assert/strict';
import { splitClauses } from '../src/analysis/splitClauses.js';
import { extractRequirements } from '../src/analysis/extractRequirements.js';
import { classifyProject } from '../src/analysis/classifyProject.js';
import { classifyRequirements } from '../src/analysis/classifyRequirements.js';
import { detectMissingRequirements } from '../src/analysis/detectMissingRequirements.js';

function runPipeline(rawRequest) {
  const clauses = splitClauses(rawRequest);
  const extracted = extractRequirements(rawRequest, clauses);
  const projectClassification = classifyProject(extracted, rawRequest);
  const classified = classifyRequirements(extracted, rawRequest, clauses);
  const missing = detectMissingRequirements(projectClassification, classified);
  return { projectClassification, classified, missing };
}

function assertMissingContract(missing) {
  for (let i = 0; i < missing.length; i += 1) {
    const item = missing[i];
    assert.equal(item.id, `missing-${String(i + 1).padStart(3, '0')}`);
    assert.equal(item.value, null);
    assert.equal(item.evidence, null);
    assert.equal(item.status, 'missing');
    assert.equal(item.disposition, 'unknown');
    assert.ok(typeof item.reason === 'string' && item.reason.length > 0);
  }
}

test('portfolio request does not receive ecommerce or payment-related questions', () => {
  const { projectClassification, missing } = runPipeline(
    'I need a photography portfolio website with a gallery.'
  );

  assert.equal(projectClassification.primaryType, 'portfolio');
  assertMissingContract(missing);

  const fields = missing.map((m) => m.field);
  assert.deepEqual(fields, []);
  assert.equal(fields.includes('content_volume'), false);
  assert.equal(fields.includes('domain'), false);
  assert.equal(fields.includes('hosting'), false);
  assert.equal(fields.includes('product_catalog'), false);

  const complexPortfolio = runPipeline(
    'I need a multi-page photography portfolio website with case studies.'
  );
  assert.equal(
    complexPortfolio.missing.some((m) => m.field === 'page_count'),
    true
  );
  assert.equal(fields.includes('checkout_payment'), false);
  assert.equal(fields.includes('payment_provider'), false);
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('inventory_management'), false);
});

test('ecommerce with unspecified product type marks product_nature as missing and omits shipping and inventory', () => {
  const { projectClassification, missing } = runPipeline('I need an e-commerce store.');

  assert.equal(projectClassification.primaryType, 'ecommerce');
  assertMissingContract(missing);

  const fields = missing.map((m) => m.field);
  assert.deepEqual(fields, ['product_nature', 'checkout_payment']);
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('inventory_management'), false);
});

test('digital-products ecommerce store satisfies product_nature and does not mark shipping or inventory as missing', () => {
  const { projectClassification, missing } = runPipeline(
    'I need an e-commerce store to sell digital downloads and ebooks.'
  );

  assert.equal(projectClassification.primaryType, 'ecommerce');
  assertMissingContract(missing);

  const fields = missing.map((m) => m.field);
  assert.equal(fields.includes('product_nature'), false);
  assert.equal(fields.includes('shipping_fulfilment'), false);
  assert.equal(fields.includes('inventory_management'), false);
  assert.deepEqual(fields, ['checkout_payment']);
});

test('physical-products ecommerce store evaluates shipping and inventory separately when relevant', () => {
  const { projectClassification, missing } = runPipeline(
    'I need an e-commerce store selling physical products.'
  );

  assert.equal(projectClassification.primaryType, 'ecommerce');
  assertMissingContract(missing);

  const fields = missing.map((m) => m.field);
  assert.equal(fields.includes('product_nature'), false);
  assert.deepEqual(fields, [
    'checkout_payment',
    'shipping_fulfilment',
    'inventory_management',
  ]);
});

test('hybrid physical and digital store retains shipping and inventory checks without product_nature missing', () => {
  const { missing } = runPipeline(
    'I need an e-commerce store selling both physical and digital products.'
  );

  const fields = missing.map((m) => m.field);
  assert.equal(fields.includes('product_nature'), false);
  assert.equal(fields.includes('shipping_fulfilment'), true);
  assert.equal(fields.includes('inventory_management'), true);
});

test('ecommerce request with explicit inventory requirements does not mark inventory as missing', () => {
  const { classified, missing } = runPipeline(
    'Build an e-commerce store selling physical products with inventory tracking.'
  );

  const inventory = classified.find((f) => f.field === 'inventory_management');
  assert.equal(inventory.status, 'confirmed');
  assert.equal(inventory.disposition, 'requested');

  const fields = missing.map((m) => m.field);
  assert.equal(fields.includes('inventory_management'), false);
  assert.equal(fields.includes('shipping_fulfilment'), true);
});

test('ecommerce asks for payment_provider separately when online payment is requested without a provider', () => {
  const { missing } = runPipeline(
    'Build an e-commerce store with a product catalog where customers can pay online.'
  );

  assertMissingContract(missing);
  const fields = missing.map((m) => m.field);
  assert.equal(fields.includes('product_catalog'), false);
  assert.equal(fields.includes('checkout_payment'), false);
  const paymentMissing = missing.find((m) => m.field === 'payment_provider');
  assert.ok(paymentMissing);
  assert.equal(paymentMissing.category, 'payment');
});

test('ecommerce with explicit payment provider does not mark payment_provider as missing', () => {
  const { classified, missing } = runPipeline(
    'Build an e-commerce store using React where customers can pay online with Stripe.'
  );

  const provider = classified.find((f) => f.field === 'payment_provider');
  const tech = classified.find((f) => f.category === 'technology');
  assert.equal(provider.category, 'payment');
  assert.equal(provider.value, 'Stripe');
  assert.equal(provider.status, 'confirmed');
  assert.equal(tech.value, 'React');

  assert.equal(
    missing.some((m) => m.field === 'payment_provider'),
    false
  );
});

test('dashboard detects data sources, required metrics, roles/permissions, and data refresh', () => {
  const { projectClassification, missing } = runPipeline(
    'We need an analytics dashboard.'
  );

  assert.equal(projectClassification.primaryType, 'dashboard');
  assertMissingContract(missing);

  assert.deepEqual(
    missing.map((m) => m.field),
    ['data_sources', 'required_metrics', 'roles_permissions', 'data_refresh']
  );
});

test('explicitly rejected features are not duplicated as missing', () => {
  const { classified, missing } = runPipeline(
    "We need a business website. We don't need a contact form."
  );

  const contact = classified.find((f) => f.field === 'contact_form');
  assert.equal(contact.status, 'confirmed');
  assert.equal(contact.disposition, 'explicitly_rejected');

  assert.equal(
    missing.some((m) => m.field === 'contact_method'),
    false
  );
});

test('confirmed fields are not duplicated as missing', () => {
  const { missing } = runPipeline(
    'I need a 5-page photography portfolio website with 30 photos. We own the domain and will handle hosting on Vercel.'
  );

  assert.deepEqual(missing, []);
});

test('unclear fields remain unclear rather than becoming missing', () => {
  const { classified, missing } = runPipeline(
    'Build a company website. Maybe add a contact form.'
  );

  const contact = classified.find((f) => f.field === 'contact_form');
  assert.equal(contact.status, 'unclear');
  assert.equal(
    missing.some((m) => m.field === 'contact_method'),
    false
  );
});

test('unknown project type does not generate irrelevant template questions', () => {
  const { projectClassification, missing } = runPipeline(
    'Build a modern website with cosmic vibes.'
  );

  assert.equal(projectClassification.primaryType, 'unknown');
  assert.equal(projectClassification.needsReview, true);
  assert.deepEqual(missing, []);
});

test('multiple project types combine and deduplicate relevant missing fields', () => {
  const { projectClassification, missing } = runPipeline(
    'We need an e-commerce store and a mobile app for iOS and Android.'
  );

  assert.deepEqual(projectClassification.types, ['ecommerce', 'mobile_app']);
  assertMissingContract(missing);

  const fields = missing.map((m) => m.field);
  // target_platforms was explicitly answered by iOS and Android
  assert.equal(fields.includes('target_platforms'), false);
  // Both ecommerce and mobile_app fields appear without duplicates
  assert.ok(fields.includes('checkout_payment'));
  assert.ok(fields.includes('backend_api'));
  assert.ok(fields.includes('user_authentication'));
  assert.equal(new Set(fields).size, fields.length);
});
