import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { extractRequirements } from '../src/analysis/extractRequirements.js';

const VALID_DISPOSITIONS = new Set([
  'requested',
  'explicitly_rejected',
  'conditional',
  'uncertain',
]);

function assertValidFindings(rawRequest, findings) {
  for (let i = 0; i < findings.length; i += 1) {
    const f = findings[i];
    assert.equal(f.id, `req-${String(i + 1).padStart(3, '0')}`);
    assert.ok(f.field && typeof f.field === 'string');
    assert.ok(f.category && typeof f.category === 'string');
    assert.ok(f.value && typeof f.value === 'string');
    assert.ok(VALID_DISPOSITIONS.has(f.disposition), `Invalid disposition: ${f.disposition}`);
    assert.ok(f.clauseId && typeof f.clauseId === 'string');
    assert.ok(f.ruleId && typeof f.ruleId === 'string');
    assert.ok(Number.isInteger(f.start) && f.start >= 0);
    assert.ok(Number.isInteger(f.end) && f.end > f.start && f.end <= rawRequest.length);
    assert.equal(
      rawRequest.slice(f.start, f.end),
      f.evidence,
      `Evidence mismatch for ${f.ruleId}: expected ${JSON.stringify(rawRequest.slice(f.start, f.end))}, got ${JSON.stringify(f.evidence)}`
    );
  }
}

test('empty, whitespace-only, and non-string inputs return empty array', () => {
  assert.deepEqual(extractRequirements(''), []);
  assert.deepEqual(extractRequirements('   \t\r\n  '), []);
  assert.deepEqual(extractRequirements(null), []);
  assert.deepEqual(extractRequirements(undefined), []);
});

test('photography portfolio request extracts type, features, design, timeline, budget, and client assets', () => {
  const rawRequest =
    "I need a photography portfolio website with a gallery and contact form. Minimalist style, launch before next month, budget is $1,500. I'll provide all photographs.";
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.ok(
    findings.some(
      (f) =>
        f.category === 'project_type' &&
        f.value === 'Photography Portfolio' &&
        f.disposition === 'requested'
    )
  );
  assert.ok(
    findings.some((f) => f.field === 'gallery' && f.disposition === 'requested')
  );
  assert.ok(
    findings.some((f) => f.field === 'contact_form' && f.disposition === 'requested')
  );
  assert.ok(
    findings.some((f) => f.category === 'design' && f.field === 'visual_style')
  );
  assert.ok(
    findings.some((f) => f.category === 'timeline' && f.evidence.includes('next month'))
  );
  assert.ok(
    findings.some((f) => f.category === 'budget' && f.evidence === '$1,500')
  );
  assert.ok(
    findings.some(
      (f) =>
        f.category === 'responsibility' &&
        f.field === 'client_responsibility' &&
        f.disposition === 'requested'
    )
  );
  assert.ok(
    findings.some(
      (f) =>
        f.category === 'content_assets' &&
        f.field === 'image_assets' &&
        f.evidence === 'all photographs'
    )
  );
});

test('e-commerce request extracts store type, purpose, cart, checkout, catalog, and online payment', () => {
  const rawRequest =
    'Build an e-commerce store to sell handmade ceramics with a product catalog, shopping cart, checkout flow, and customers can pay online.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.ok(findings.some((f) => f.category === 'project_type' && f.value === 'E-commerce Store'));
  assert.ok(findings.some((f) => f.category === 'project_description'));
  assert.ok(findings.some((f) => f.field === 'product_catalog'));
  assert.ok(findings.some((f) => f.field === 'shopping_cart'));
  assert.ok(findings.some((f) => f.field === 'checkout'));
  assert.ok(findings.some((f) => f.field === 'online_payment' && f.disposition === 'requested'));
});

test('does not make unsupported assumptions about payment providers or unmentioned items', () => {
  const rawRequest = 'Customers can pay online.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].field, 'online_payment');
  assert.equal(findings[0].disposition, 'requested');
  assert.equal(
    findings.some((f) => f.category === 'technology'),
    false
  );
});

test('website with multiple features extracts each feature cleanly', () => {
  const rawRequest =
    'Create a business website with user login, search bar, filtering, admin dashboard, analytics, and dark mode.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const fields = new Set(findings.map((f) => f.field));
  for (const expected of [
    'project_type',
    'user_authentication',
    'search',
    'filtering',
    'admin_dashboard',
    'analytics',
    'dark_mode',
  ]) {
    assert.ok(fields.has(expected), `Missing expected field: ${expected}`);
  }
});

test('explicitly rejected features receive disposition explicitly_rejected', () => {
  const rawRequest = "I don't need a contact form. Skip the blog and no newsletter.";
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const contact = findings.find((f) => f.field === 'contact_form');
  const blog = findings.find((f) => f.field === 'blog');
  const newsletter = findings.find((f) => f.field === 'newsletter');

  assert.equal(contact?.disposition, 'explicitly_rejected');
  assert.equal(blog?.disposition, 'explicitly_rejected');
  assert.equal(newsletter?.disposition, 'explicitly_rejected');
});

test('conditional and uncertain requirements are distinguished from firm requests', () => {
  const rawRequest =
    'Maybe add a contact form. Add booking if budget allows. Newsletter, but not yet decided.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.equal(findings.find((f) => f.field === 'contact_form')?.disposition, 'conditional');
  assert.equal(findings.find((f) => f.field === 'booking')?.disposition, 'conditional');
  assert.equal(findings.find((f) => f.field === 'newsletter')?.disposition, 'uncertain');
});

test('negation and mixed clauses resolve per-clause/segment dispositions accurately', () => {
  const rawRequest =
    "I want a gallery, but I don't need a contact form, and maybe add a blog.";
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.equal(findings.find((f) => f.field === 'gallery')?.disposition, 'requested');
  assert.equal(
    findings.find((f) => f.field === 'contact_form')?.disposition,
    'explicitly_rejected'
  );
  assert.equal(findings.find((f) => f.field === 'blog')?.disposition, 'conditional');
});

test('design preferences extract visual style, colors, typography, and responsiveness', () => {
  const rawRequest =
    'Needs a clean look with earth tones, sans-serif typography, and mobile-first responsive design.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const designFields = findings.filter((f) => f.category === 'design').map((f) => f.field);
  assert.ok(designFields.includes('visual_style'));
  assert.ok(designFields.includes('color_palette'));
  assert.ok(designFields.includes('typography'));
  assert.ok(designFields.includes('responsive_design'));
});

test('deadline and budget extraction handles amounts, ranges, and durations', () => {
  const rawRequest =
    'Launch by June 15 within 3 weeks. Budget is $2,000 - $3,500, and deliver source code and documentation.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.ok(findings.some((f) => f.category === 'timeline' && f.evidence === 'by June 15'));
  assert.ok(findings.some((f) => f.category === 'timeline' && f.evidence === 'within 3 weeks'));
  const budgetFindings = findings.filter((f) => f.category === 'budget');
  assert.equal(budgetFindings.length, 1);
  assert.equal(budgetFindings[0].field, 'budget_range');
  assert.equal(budgetFindings[0].evidence, '$2,000 - $3,500');
  assert.ok(findings.some((f) => f.category === 'deliverable' && f.field === 'source_code'));
  assert.ok(findings.some((f) => f.category === 'deliverable' && f.field === 'documentation'));
});

test('contradictory deadlines are both preserved without overwriting', () => {
  const rawRequest = 'Deliver it within three days. Actually, deliver it next month.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const timelineFindings = findings.filter((f) => f.category === 'timeline');
  assert.equal(timelineFindings.length, 2);
  assert.equal(timelineFindings[0].evidence, 'within three days');
  assert.equal(timelineFindings[1].evidence, 'next month');
});

test('client-provided content and explicit technology preferences are extracted accurately', () => {
  const rawRequest =
    'Use React and Tailwind CSS with Supabase. We will supply product photos and written copy. Must be GDPR compliant and must load in under 2 seconds.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const techs = findings.filter((f) => f.category === 'technology').map((f) => f.value);
  assert.deepEqual(techs, ['React', 'Tailwind CSS', 'Supabase']);
  assert.ok(findings.some((f) => f.category === 'responsibility' && f.field === 'client_responsibility'));
  assert.ok(findings.some((f) => f.category === 'content_assets' && f.field === 'image_assets'));
  assert.ok(findings.some((f) => f.category === 'content_assets' && f.field === 'copy_content'));
  assert.ok(findings.some((f) => f.category === 'constraint' && f.value === 'GDPR'));
  assert.ok(findings.some((f) => f.category === 'acceptance_criteria'));
});

test('multiple requirements in one sentence and original whitespace offsets remain exact', () => {
  const rawRequest =
    '  \tNeed a landing page with newsletter signup, SEO, Phase 1 scope, tight budget, and launch by Friday.\r\n\r\n  Keep the coastal magic vibes.  ';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.ok(findings.some((f) => f.category === 'project_type' && f.value === 'Landing Page'));
  assert.ok(findings.some((f) => f.field === 'newsletter'));
  assert.ok(findings.some((f) => f.field === 'seo'));
  assert.ok(findings.some((f) => f.category === 'scope' && f.field === 'scope_phase'));
  assert.ok(findings.some((f) => f.category === 'budget' && f.field === 'budget_constraint'));
  assert.ok(findings.some((f) => f.category === 'timeline' && f.evidence === 'by Friday'));

  // Unknown phrasing clause must not be silently dropped
  const fallback = findings.find((f) => f.ruleId === 'fallback.uninterpreted');
  assert.ok(fallback);
  assert.equal(fallback.disposition, 'uncertain');
  assert.equal(fallback.evidence, 'Keep the coastal magic vibes.');
  assert.equal(rawRequest.slice(fallback.start, fallback.end), fallback.evidence);
});

test('preserves unmatched meaningful fragment in "I need a gallery and cosmic vibes."', () => {
  const rawRequest = 'I need a gallery and cosmic vibes.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);
  assert.equal(findings.length, 2);

  assert.equal(findings[0].category, 'feature');
  assert.equal(findings[0].field, 'gallery');
  assert.equal(findings[0].disposition, 'requested');
  assert.equal(findings[0].evidence, 'gallery');

  assert.equal(findings[1].category, 'uninterpreted');
  assert.equal(findings[1].disposition, 'uncertain');
  assert.equal(findings[1].evidence, 'cosmic vibes');
  assert.equal(rawRequest.slice(findings[1].start, findings[1].end), 'cosmic vibes');
});

test('preserves multiple unmatched fragments in "Add a contact form, modern colours, and something futuristic."', () => {
  const rawRequest = 'Add a contact form, modern colours, and something futuristic.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);
  assert.equal(findings.length, 3);

  assert.equal(findings[0].category, 'feature');
  assert.equal(findings[0].field, 'contact_form');
  assert.equal(findings[0].disposition, 'requested');

  const uninterpreted = findings.filter((f) => f.category === 'uninterpreted');
  assert.equal(uninterpreted.length, 2);
  assert.deepEqual(
    uninterpreted.map((f) => f.evidence),
    ['modern colours', 'something futuristic']
  );
  assert.ok(uninterpreted.every((f) => f.disposition === 'uncertain'));
});

test('clause with multiple recognised features and one unknown phrase preserves all without connector noise', () => {
  const rawRequest =
    '  Build a website with user login, search bar, and holographic badges.  ';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  assert.ok(findings.some((f) => f.category === 'project_type' && f.value === 'Website'));
  assert.ok(findings.some((f) => f.field === 'user_authentication' && f.disposition === 'requested'));
  assert.ok(findings.some((f) => f.field === 'search' && f.disposition === 'requested'));

  const uninterpreted = findings.filter((f) => f.category === 'uninterpreted');
  assert.equal(uninterpreted.length, 1);
  assert.equal(uninterpreted[0].disposition, 'uncertain');
  assert.equal(uninterpreted[0].evidence, 'holographic badges');
  assert.equal(
    rawRequest.slice(uninterpreted[0].start, uninterpreted[0].end),
    'holographic badges'
  );
});

test('clause containing only unknown information is preserved as uncertain without inventing meaning', () => {
  const rawRequest = '   \tMake the energy feel like a rainy jazz cafe.  ';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].category, 'uninterpreted');
  assert.equal(findings[0].disposition, 'uncertain');
  assert.equal(findings[0].evidence, 'Make the energy feel like a rainy jazz cafe.');
  assert.equal(
    rawRequest.slice(findings[0].start, findings[0].end),
    'Make the energy feel like a rainy jazz cafe.'
  );
});

test('payment provider configuration is extracted separately from general technology preferences', () => {
  const rawRequest = 'Build an e-commerce store using Next.js with Stripe and PayPal.';
  const findings = extractRequirements(rawRequest);

  assertValidFindings(rawRequest, findings);

  const techs = findings.filter((f) => f.category === 'technology');
  const payments = findings.filter((f) => f.category === 'payment');

  assert.deepEqual(
    techs.map((f) => f.value),
    ['Next.js']
  );
  assert.deepEqual(
    payments.map((f) => ({ field: f.field, value: f.value, ruleId: f.ruleId })),
    [
      { field: 'payment_provider', value: 'Stripe', ruleId: 'payment.provider' },
      { field: 'payment_provider', value: 'PayPal', ruleId: 'payment.provider' },
    ]
  );
});

test('extracts about section, about page, and About Us section/page as requested feature with exact offsets', () => {
  const phrases = [
    ['Website with an about section.', 'about section'],
    ['Add an about page.', 'about page'],
    ['Include an About Us section.', 'About Us section'],
    ['Include an about us page.', 'about us page'],
  ];

  for (const [rawRequest, expectedEvidence] of phrases) {
    const findings = extractRequirements(rawRequest);
    assertValidFindings(rawRequest, findings);

    const about = findings.find((f) => f.field === 'about_section');
    assert.ok(about, `Missing about_section for: ${rawRequest}`);
    assert.equal(about.category, 'feature');
    assert.equal(about.value, 'About Section');
    assert.equal(about.disposition, 'requested');
    assert.equal(about.evidence, expectedEvidence);
    assert.equal(about.ruleId, 'feature.about_section');
    assert.equal(about.clauseId, 'clause-1');
    assert.equal(rawRequest.slice(about.start, about.end), expectedEvidence);
  }
});

test('complete photography portfolio request confirms about section with zero needs_review findings and no fabricated copy', () => {
  const rawRequest =
    "I need a photography portfolio website with a gallery, about section and contact form. It should look premium. I'll provide all photographs. I need it within two weeks.";
  const result = analyzeRequest(rawRequest);

  assert.equal(result.validation.valid, true);
  assert.equal(result.projectClassification.primaryType, 'portfolio');

  // Zero Needs Review findings
  const needsReview = result.findings.filter((f) => f.status === 'needs_review');
  assert.deepEqual(needsReview, []);

  // About section is confirmed with exact evidence, and no About copy/content was invented
  const about = result.findings.find((f) => f.field === 'about_section');
  assert.ok(about);
  assert.equal(about.status, 'confirmed');
  assert.equal(about.disposition, 'requested');
  assert.equal(about.evidence, 'about section');
  assert.equal(rawRequest.slice(about.start, about.end), 'about section');

  assert.equal(
    result.findings.some((f) => f.field === 'copy_content'),
    false
  );
  assert.equal(
    result.firewall.acceptedConfirmed.some((f) => f.field === 'about_section'),
    true
  );
});

test('unrelated mention of an about section does not imply an ecommerce feature or project type', () => {
  const rawRequest = 'Website with an about section.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'unknown');
  assert.equal(
    result.projectClassification.types.includes('ecommerce'),
    false
  );
  assert.equal(
    result.findings.some((f) =>
      ['shopping_cart', 'checkout', 'product_catalog', 'online_payment'].includes(f.field)
    ),
    false
  );
  assert.equal(result.missing.length, 0);
});

test('recognises purchase and order-placement intent without classifying as needs_review or inventing payment methods', () => {
  const rawRequest =
    'I need an online store. The website should have a shopping cart where customers can purchase products.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.validation.valid, true);
  assert.equal(result.projectClassification.primaryType, 'ecommerce');
  assert.equal(
    result.findings.some((f) => f.status === 'needs_review'),
    false
  );

  const purchase = result.findings.find(
    (f) => f.field === 'purchase_order_placement'
  );
  assert.ok(purchase);
  assert.equal(purchase.status, 'confirmed');
  assert.equal(purchase.disposition, 'requested');
  assert.equal(purchase.evidence, 'purchase products');
  assert.equal(rawRequest.slice(purchase.start, purchase.end), 'purchase products');

  // Does not invent Stripe/Razorpay/online_payment, and surfaces missing payment clarification
  assert.equal(
    result.findings.some((f) =>
      ['online_payment', 'payment_provider', 'payment_method'].includes(f.field)
    ),
    false
  );
  assert.ok(result.missing.some((m) => m.field === 'checkout_payment'));
});

test('purchase and order-placement variants confirm cleanly with exact evidence offsets', () => {
  const cases = [
    ['Customers can purchase products.', 'purchase products'],
    ['Customers can buy products online.', 'buy products online'],
    ['Users can place orders.', 'place orders'],
    ['Customers can shop and purchase.', 'shop and purchase'],
    ['Complete an order.', 'Complete an order'],
    ['Order products online.', 'Order products online'],
  ];

  for (const [rawRequest, expectedEvidence] of cases) {
    const result = analyzeRequest(rawRequest);
    assert.equal(result.validation.valid, true);
    assert.equal(
      result.findings.some((f) => f.status === 'needs_review'),
      false,
      `Unexpected needs_review for: ${rawRequest}`
    );

    const purchase = result.findings.find(
      (f) => f.field === 'purchase_order_placement'
    );
    assert.ok(purchase, `Missing purchase_order_placement for: ${rawRequest}`);
    assert.equal(purchase.status, 'confirmed');
    assert.equal(purchase.evidence, expectedEvidence);
    assert.equal(rawRequest.slice(purchase.start, purchase.end), expectedEvidence);
  }
});

test('Customers can add products to cart and purchase them extracts both shopping_cart and purchase_order_placement', () => {
  const rawRequest = 'Customers can add products to cart and purchase them.';
  const result = analyzeRequest(rawRequest);

  assert.equal(
    result.findings.some((f) => f.status === 'needs_review'),
    false
  );
  const cart = result.findings.find((f) => f.field === 'shopping_cart');
  const purchase = result.findings.find(
    (f) => f.field === 'purchase_order_placement'
  );

  assert.ok(cart);
  assert.equal(cart.status, 'confirmed');
  assert.equal(cart.evidence, 'add products to cart');
  assert.ok(purchase);
  assert.equal(purchase.status, 'confirmed');
  assert.equal(purchase.evidence, 'purchase them');
});

test('cash on delivery produces one canonical payment_method finding and addresses missing payment', () => {
  const codRequest = 'Build an online store. Customers can pay using cash on delivery.';
  const codResult = analyzeRequest(codRequest);

  assert.equal(
    codResult.findings.some((f) => f.status === 'needs_review'),
    false
  );
  const codFindings = codResult.findings.filter((f) => f.category === 'payment');
  assert.equal(codFindings.length, 1);
  assert.equal(codFindings[0].field, 'payment_method');
  assert.equal(codFindings[0].value, 'Cash on Delivery');
  assert.equal(codFindings[0].status, 'confirmed');
  assert.equal(codFindings[0].evidence, 'pay using cash on delivery');
  assert.equal(
    codRequest.slice(codFindings[0].start, codFindings[0].end),
    'pay using cash on delivery'
  );
  assert.equal(
    codResult.findings.some((f) => f.field === 'payment_acceptance'),
    false
  );
  assert.equal(
    codResult.findings.some((f) =>
      ['online_payment', 'payment_provider'].includes(f.field)
    ),
    false
  );
  assert.equal(
    codResult.missing.some((m) => ['checkout_payment', 'payment_provider'].includes(m.field)),
    false
  );

  const razorpayRequest = 'Customers can pay online using Razorpay.';
  const razorpayResult = analyzeRequest(razorpayRequest);

  assert.ok(
    razorpayResult.findings.some(
      (f) =>
        f.field === 'online_payment' &&
        f.status === 'confirmed' &&
        f.evidence === 'pay online'
    )
  );
  assert.ok(
    razorpayResult.findings.some(
      (f) =>
        f.field === 'payment_provider' &&
        f.value === 'Razorpay' &&
        f.status === 'confirmed' &&
        f.evidence === 'Razorpay'
    )
  );
});

test('deduplicates repeated purchase/order placement capabilities while retaining all evidence references', () => {
  const rawRequest =
    'Customers can purchase products and place orders online. Add a shopping cart.';
  const result = analyzeRequest(rawRequest);

  const purchases = result.findings.filter(
    (f) => f.field === 'purchase_order_placement'
  );
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].status, 'confirmed');
  assert.equal(purchases[0].evidence, 'purchase products');
  assert.equal(purchases[0].evidenceReferences.length, 2);
  assert.deepEqual(
    purchases[0].evidenceReferences.map((r) => r.evidence),
    ['purchase products', 'place orders online']
  );
  for (const ref of purchases[0].evidenceReferences) {
    assert.equal(rawRequest.slice(ref.start, ref.end), ref.evidence);
  }

  // Distinct capability (shopping_cart) is NOT merged into purchase_order_placement
  assert.ok(result.findings.some((f) => f.field === 'shopping_cart'));
});

test('contradictory positive and negative purchase requirements are never silently merged', () => {
  const rawRequest = 'Customers can purchase products. Customers cannot purchase products.';
  const result = analyzeRequest(rawRequest);

  const purchases = result.findings.filter(
    (f) => f.field === 'purchase_order_placement'
  );
  assert.equal(purchases.length, 2);
  assert.equal(purchases[0].disposition, 'requested');
  assert.equal(purchases[1].disposition, 'explicitly_rejected');
  assert.equal(purchases[0].status, 'needs_review');
  assert.equal(purchases[1].status, 'needs_review');
  assert.ok(purchases[0].conflictId);
  assert.equal(purchases[0].conflictId, purchases[1].conflictId);
  assert.equal(result.firewall.acceptedConfirmed.length, 0);
});

test('extracts product browsing variants as confirmed Product Browsing without satisfying product_catalog', () => {
  const cases = [
    ['Customers can browse products.', 'browse products'],
    ['Users can view available products.', 'view available products'],
    ['Browse products by category.', 'Browse products by category'],
    ['Explore the product catalogue.', 'Explore the product catalogue'],
    ['Customers can view product details.', 'view product details'],
    ['Browse items in the store.', 'Browse items in the store'],
  ];

  for (const [rawRequest, expectedEvidence] of cases) {
    const result = analyzeRequest(rawRequest);
    assert.equal(result.validation.valid, true);
    assert.equal(
      result.findings.some((f) => f.status === 'needs_review'),
      false,
      `Unexpected needs_review for: ${rawRequest}`
    );

    const browsing = result.findings.find((f) => f.field === 'product_browsing');
    assert.ok(browsing, `Missing product_browsing for: ${rawRequest}`);
    assert.equal(browsing.category, 'feature');
    assert.equal(browsing.value, 'Product Browsing');
    assert.equal(browsing.status, 'confirmed');
    assert.equal(browsing.disposition, 'requested');
    assert.equal(browsing.evidence, expectedEvidence);
    assert.equal(rawRequest.slice(browsing.start, browsing.end), expectedEvidence);
    assert.equal(
      result.findings.some((f) => f.field === 'product_catalog'),
      false
    );
  }
});

test('bug report: online store with product browsing and cash on delivery confirms all with missing product_catalog', () => {
  const rawRequest =
    'Build an online store. Customers can browse products and pay using cash on delivery.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.validation.valid, true);
  assert.equal(result.projectClassification.primaryType, 'ecommerce');
  assert.equal(
    result.findings.some((f) => f.status === 'needs_review'),
    false
  );

  assert.ok(
    result.findings.some(
      (f) =>
        f.field === 'product_browsing' &&
        f.status === 'confirmed' &&
        f.evidence === 'browse products'
    )
  );
  assert.ok(
    result.findings.some(
      (f) =>
        f.field === 'payment_method' &&
        f.value === 'Cash on Delivery' &&
        f.status === 'confirmed'
    )
  );
  assert.ok(result.questions.some((q) => q.field === 'product_catalog' && q.priority === 'medium'));
});

test('keeps product browsing separate from search and filtering and deduplicates equivalent browsing phrases', () => {
  const searchReq = 'Customers can browse products and search for books.';
  const searchRes = analyzeRequest(searchReq);

  assert.ok(searchRes.findings.some((f) => f.field === 'product_browsing' && f.status === 'confirmed'));
  assert.ok(searchRes.findings.some((f) => f.field === 'search' && f.status === 'confirmed'));

  const filterReq =
    'Customers can browse products, explore the product catalogue, and use filtering.';
  const filterRes = analyzeRequest(filterReq);

  const browsingFindings = filterRes.findings.filter(
    (f) => f.field === 'product_browsing'
  );
  assert.equal(browsingFindings.length, 1);
  assert.deepEqual(
    browsingFindings[0].evidenceReferences.map((r) => r.evidence),
    ['browse products', 'explore the product catalogue']
  );
  for (const ref of browsingFindings[0].evidenceReferences) {
    assert.equal(filterReq.slice(ref.start, ref.end), ref.evidence);
  }
  assert.ok(filterRes.findings.some((f) => f.field === 'filtering' && f.status === 'confirmed'));
});

test('generic browsing mention does not establish an e-commerce project', () => {
  const rawRequest = 'Users can browse the website.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.projectClassification.primaryType, 'unknown');
  assert.equal(result.projectClassification.types.includes('ecommerce'), false);
  assert.equal(
    result.findings.some((f) => f.field === 'product_browsing'),
    false
  );
});

test('captures search objects cleanly without leaving orphaned needs_review words', () => {
  const rawRequest = 'Customers can browse products and search for books.';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.validation.valid, true);
  assert.equal(
    result.findings.some((f) => f.status === 'needs_review'),
    false
  );

  const browsing = result.findings.find((f) => f.field === 'product_browsing');
  const search = result.findings.find((f) => f.field === 'search');
  assert.equal(browsing.status, 'confirmed');
  assert.equal(browsing.evidence, 'browse products');
  assert.equal(search.status, 'confirmed');
  assert.equal(search.evidence, 'search for books');
  assert.equal(rawRequest.slice(search.start, search.end), 'search for books');
});

test('standalone search for/by phrases preserve exact evidence and stay separate from filtering and catalog', () => {
  const variants = [
    ['Search for products.', 'Search for products'],
    ['Search by title.', 'Search by title'],
    ['Search by category.', 'Search by category'],
    ['Search by name.', 'Search by name'],
    ['Search by keyword.', 'Search by keyword'],
    ['Search for books by title.', 'Search for books by title'],
  ];

  for (const [rawRequest, expectedEvidence] of variants) {
    const result = analyzeRequest(rawRequest);
    assert.equal(
      result.findings.some((f) => f.status === 'needs_review'),
      false,
      `Unexpected needs_review for: ${rawRequest}`
    );
    const search = result.findings.find((f) => f.field === 'search');
    assert.ok(search, `Missing search for: ${rawRequest}`);
    assert.equal(search.status, 'confirmed');
    assert.equal(search.evidence, expectedEvidence);
    assert.equal(rawRequest.slice(search.start, search.end), expectedEvidence);
  }

  const combined =
    'Build an online store with product catalog, browse products, search by title, and filtering.';
  const combinedRes = analyzeRequest(combined);
  assert.ok(combinedRes.findings.some((f) => f.field === 'product_catalog' && f.status === 'confirmed'));
  assert.ok(combinedRes.findings.some((f) => f.field === 'product_browsing' && f.status === 'confirmed'));
  assert.ok(combinedRes.findings.some((f) => f.field === 'search' && f.evidence === 'search by title'));
  assert.ok(combinedRes.findings.some((f) => f.field === 'filtering' && f.status === 'confirmed'));
});

test('preserves negation, conditional wording, and evidenceReferences for search rules', () => {
  const rejected = analyzeRequest("We don't need search for books.");
  const rejectedSearch = rejected.findings.find((f) => f.field === 'search');
  assert.equal(rejectedSearch.disposition, 'explicitly_rejected');
  assert.equal(rejectedSearch.status, 'confirmed');
  assert.equal(rejectedSearch.evidence, 'search for books');

  const conditional = analyzeRequest('Maybe add search by keyword.');
  const conditionalSearch = conditional.findings.find((f) => f.field === 'search');
  assert.equal(conditionalSearch.disposition, 'conditional');
  assert.equal(conditionalSearch.status, 'unclear');
  assert.equal(conditionalSearch.evidence, 'search by keyword');

  const multi = analyzeRequest('Customers can search for books and search by title.');
  const multiSearch = multi.findings.filter((f) => f.field === 'search');
  assert.equal(multiSearch.length, 1);
  assert.deepEqual(
    multiSearch[0].evidenceReferences.map((r) => r.evidence),
    ['search for books', 'search by title']
  );
  for (const ref of multiSearch[0].evidenceReferences) {
    assert.equal(
      'Customers can search for books and search by title.'.slice(ref.start, ref.end),
      ref.evidence
    );
  }
});
