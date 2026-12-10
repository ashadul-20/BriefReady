import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { editBriefItem } from '../src/analysis/generateBrief.js';
import { validateBriefOutput } from '../src/analysis/validateBrief.js';

function getSection(brief, id) {
  return brief.sections.find((s) => s.id === id);
}

test('valid confirmed feature enters the brief and traces to original message', () => {
  const rawRequest = 'I need a photography portfolio website with a gallery.';
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  assert.equal(result.rawRequest, rawRequest);
  assert.equal(result.validation.valid, true);

  const functional = getSection(brief, 'functional');
  const galleryItem = functional.items.find((i) => i.field === 'gallery');
  assert.ok(galleryItem);
  assert.equal(galleryItem.status, 'confirmed');
  assert.equal(galleryItem.evidence, 'gallery');
  assert.equal(rawRequest.slice(galleryItem.start, galleryItem.end), galleryItem.evidence);
});

test('explicitly rejected feature appears only in exclusions and never overlaps confirmed scope', () => {
  const rawRequest =
    "I need a photography portfolio website with a gallery. We don't need a contact form.";
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  assert.equal(result.validation.valid, true);

  const exclusions = getSection(brief, 'exclusions');
  assert.equal(exclusions.items.length, 1);
  assert.equal(exclusions.items[0].field, 'contact_form');
  assert.equal(exclusions.items[0].disposition, 'explicitly_rejected');

  const confirmedSections = brief.sections.filter((s) =>
    ['scope', 'functional', 'design', 'timeline', 'budget', 'responsibilities', 'deliverables', 'acceptance'].includes(s.id)
  );
  for (const section of confirmedSections) {
    assert.equal(
      section.items.some((i) => i.field === 'contact_form'),
      false,
      `Rejected feature leaked into section ${section.id}`
    );
  }
});

test('conditional feature and premium design stay unresolved in To Be Confirmed', () => {
  const rawRequest =
    'I need a photography portfolio website. Maybe add a contact form. Make it premium.';
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  assert.equal(result.validation.valid, true);

  const unresolved = getSection(brief, 'unresolved');
  assert.ok(unresolved.items.some((i) => i.field === 'contact_form' && i.status === 'unclear'));
  assert.ok(unresolved.items.some((i) => i.field === 'visual_style' && i.status === 'unclear'));

  assert.equal(getSection(brief, 'functional').items.length, 0);
  assert.equal(getSection(brief, 'design').items.length, 0);
  assert.equal(getSection(brief, 'design').placeholder, 'To be confirmed.');
});

test('missing hosting stays under To Be Confirmed and never enters confirmed responsibilities', () => {
  const rawRequest = 'I need a photography portfolio website with a gallery.';
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  const unresolved = getSection(brief, 'unresolved');
  const missingHosting = unresolved.items.find((i) => i.field === 'hosting');
  assert.ok(missingHosting);
  assert.equal(missingHosting.status, 'missing');
  assert.equal(missingHosting.evidence, null);

  assert.equal(getSection(brief, 'responsibilities').items.length, 0);
});

test('conflicting deadlines and uninterpreted text remain accessible in Needs Human Review', () => {
  const rawRequest =
    'Deliver it within three days. Actually, deliver it next month. Keep the rainy jazz cafe vibe.';
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  assert.equal(result.validation.valid, true);
  assert.equal(getSection(brief, 'timeline').items.length, 0);

  const review = getSection(brief, 'review');
  const timelines = review.items.filter((i) => i.category === 'timeline');
  const uninterpreted = review.items.filter((i) => i.category === 'uninterpreted');

  assert.equal(timelines.length, 2);
  assert.ok(timelines[0].conflictId);
  assert.equal(timelines[0].conflictId, timelines[1].conflictId);
  assert.equal(uninterpreted.length, 1);
  assert.equal(uninterpreted[0].evidence, 'Keep the rainy jazz cafe vibe.');
});

test('client-provided photographs appear under Responsibilities with exact evidence', () => {
  const rawRequest =
    "I need a photography portfolio website with a gallery. I'll provide all photographs.";
  const result = analyzeRequest(rawRequest);
  const brief = result.generatedBrief;

  const responsibilities = getSection(brief, 'responsibilities');
  assert.ok(
    responsibilities.items.some(
      (i) =>
        i.field === 'client_responsibility' &&
        i.evidence === "I'll provide all photographs" &&
        rawRequest.slice(i.start, i.end) === i.evidence
    )
  );
  assert.ok(
    responsibilities.items.some(
      (i) => i.field === 'image_assets' && i.evidence === 'all photographs'
    )
  );
});

test('confirmed payment-provider evidence is preserved while missing payment provider is not invented', () => {
  const withProvider = analyzeRequest(
    'Build an e-commerce store where customers can pay online with Stripe.'
  );
  const functionalWith = getSection(withProvider.generatedBrief, 'functional');
  const stripeItem = functionalWith.items.find((i) => i.field === 'payment_provider');
  assert.ok(stripeItem);
  assert.equal(stripeItem.evidence, 'Stripe');
  assert.equal(stripeItem.status, 'confirmed');

  const withoutProvider = analyzeRequest(
    'Build an e-commerce store where customers can pay online.'
  );
  const functionalWithout = getSection(withoutProvider.generatedBrief, 'functional');
  assert.equal(
    functionalWithout.items.some((i) => i.field === 'payment_provider'),
    false
  );
  const unresolvedWithout = getSection(withoutProvider.generatedBrief, 'unresolved');
  assert.ok(
    unresolvedWithout.items.some(
      (i) => i.field === 'payment_provider' && i.status === 'missing'
    )
  );
});

test('every confirmed brief item traces to original rawRequest without modifying source text', () => {
  const rawRequest =
    '  I need a photography portfolio website with a gallery, launch before next month, budget is $1,500.  ';
  const result = analyzeRequest(rawRequest);

  assert.equal(result.rawRequest, rawRequest);
  for (const section of result.generatedBrief.sections) {
    if (!['scope', 'functional', 'design', 'timeline', 'budget', 'responsibilities', 'deliverables', 'acceptance'].includes(section.id)) {
      continue;
    }
    for (const item of section.items) {
      assert.equal(item.status, 'confirmed');
      assert.equal(item.disposition, 'requested');
      assert.equal(rawRequest.slice(item.start, item.end), item.evidence);
    }
  }
});

test('manually edited content cannot alter evidence or bypass validation', () => {
  const rawRequest = 'Build an e-commerce store where customers can pay online.';
  const result = analyzeRequest(rawRequest);

  // 1. Safe edit via editBriefItem preserves original status/evidence and sets edited flag
  const unresolved = getSection(result.generatedBrief, 'unresolved');
  const missingProvider = unresolved.items.find((i) => i.field === 'payment_provider');
  const editedBrief = editBriefItem(
    result.generatedBrief,
    'unresolved',
    missingProvider.id,
    'Use Stripe (notes)'
  );
  const editedItem = getSection(editedBrief, 'unresolved').items.find(
    (i) => i.id === missingProvider.id
  );

  assert.equal(editedItem.edited, true);
  assert.equal(editedItem.text, 'Use Stripe (notes)');
  assert.equal(editedItem.status, 'missing');
  assert.equal(editedItem.evidence, null);

  // 2. Tampering a missing/edited item into a confirmed section fails validateBriefOutput safely
  const tamperedBrief = {
    ...editedBrief,
    sections: editedBrief.sections.map((section) => {
      if (section.id === 'functional') {
        return {
          ...section,
          items: [
            ...section.items,
            {
              ...editedItem,
              status: 'confirmed',
              disposition: 'requested',
              evidence: 'Stripe',
              start: 0,
              end: 6,
            },
          ],
        };
      }
      if (section.id === 'unresolved') {
        return {
          ...section,
          items: section.items.filter((i) => i.id !== missingProvider.id),
        };
      }
      return section;
    }),
  };

  const check = validateBriefOutput({
    brief: tamperedBrief,
    firewall: result.firewall,
    missing: result.missing,
    rawRequest,
  });

  assert.equal(check.valid, false);
  assert.ok(check.errors.length >= 1);
  assert.equal(
    getSection(check.safeBrief, 'functional').items.some(
      (i) => i.id === missingProvider.id
    ),
    false
  );
});

test('end-to-end photography portfolio and ecommerce requests generate complete validated briefs', () => {
  const portfolio = analyzeRequest(
    "I need a photography portfolio website with a gallery. We don't need a contact form. Minimalist style, launch before next month, budget is $1,500. I'll provide all photographs."
  );
  assert.equal(portfolio.validation.valid, true);
  assert.equal(portfolio.generatedBrief.title, 'Photography Portfolio');
  assert.ok(getSection(portfolio.generatedBrief, 'scope').items.length >= 1);
  assert.ok(getSection(portfolio.generatedBrief, 'functional').items.some((i) => i.field === 'gallery'));
  assert.ok(getSection(portfolio.generatedBrief, 'timeline').items.some((i) => i.evidence === 'before next month'));
  assert.ok(getSection(portfolio.generatedBrief, 'budget').items.some((i) => i.evidence === '$1,500'));
  assert.ok(getSection(portfolio.generatedBrief, 'responsibilities').items.length >= 2);
  assert.ok(getSection(portfolio.generatedBrief, 'exclusions').items.some((i) => i.field === 'contact_form'));
  assert.ok(getSection(portfolio.generatedBrief, 'unresolved').items.some((i) => i.field === 'visual_style'));

  const ecommerce = analyzeRequest(
    'Build an e-commerce store selling physical products with a product catalog and Stripe. Deliver source code.'
  );
  assert.equal(ecommerce.validation.valid, true);
  assert.equal(ecommerce.generatedBrief.title, 'E-commerce Store');
  assert.ok(getSection(ecommerce.generatedBrief, 'functional').items.some((i) => i.field === 'product_catalog'));
  assert.ok(getSection(ecommerce.generatedBrief, 'functional').items.some((i) => i.field === 'payment_provider'));
  assert.ok(getSection(ecommerce.generatedBrief, 'deliverables').items.some((i) => i.field === 'source_code'));
  assert.ok(getSection(ecommerce.generatedBrief, 'unresolved').items.some((i) => i.field === 'shipping_fulfilment'));
});
