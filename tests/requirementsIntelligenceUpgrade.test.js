import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { categorizeConfirmedFinding } from '../src/analysis/generateBrief.js';
import { reconcileAiAnalysis } from '../src/analysis/reconcileAiAnalysis.js';
import { generateQuestions, resolveQuestionDecisionDomain } from '../src/analysis/generateQuestions.js';
import { serializeConversationMessages } from '../src/analysis/conversationThread.js';
import { editBriefItem, resetBriefItem, getBriefDisplaySections } from '../src/utils/briefAdapter.js';

function assertAllOffsets(result, sourceText) {
  for (const f of result.findings) {
    assert.ok(typeof f.evidence === 'string' && f.evidence.length > 0, `Missing evidence on ${f.id}`);
    assert.equal(sourceText.slice(f.start, f.end), f.evidence, `Offset mismatch on ${f.id}`);
    if (Array.isArray(f.evidenceReferences)) {
      for (const ref of f.evidenceReferences) {
        assert.equal(sourceText.slice(ref.start, ref.end), ref.evidence, `Ref offset mismatch on ${f.id}`);
      }
    }
  }
}

// ============================================================================
// PART D — TEST 1: RESTAURANT WEBSITE
// ============================================================================
test('PART D Test 1 — Restaurant Website: dual mapping, website platform question, no product_nature question, exclusions & deferrals', () => {
  const raw = [
    'We need a restaurant website for Spice Garden.',
    'Customers can browse the food menu with prices and order food online.',
    'Administrators can add, edit, and remove menu items.',
    'Online table reservations are not required.',
    'Loyalty points may be added in phase two.',
    'Customers will pay cash on delivery.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['restaurant_website'],
    projectEvidence: 'restaurant website for Spice Garden',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'food_menu_browsing',
        category: 'feature',
        value: 'Browse food menu with prices',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can browse the food menu with prices',
        actor: 'Customer',
        action: 'browse',
        object: 'food menu',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Menu browsing.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_food_ordering',
        category: 'feature',
        value: 'Order food online',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'order food online',
        actor: 'Customer',
        action: 'order',
        object: 'food online',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Online food ordering.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'menu_management',
        category: 'feature',
        value: 'Add, edit, and remove menu items',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators can add, edit, and remove menu items.',
        actor: 'Administrator',
        action: 'manage',
        object: 'menu items',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin menu CRUD.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'table_reservations',
        category: 'feature',
        value: 'Online table reservations',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Online table reservations are not required.',
        actor: '',
        action: '',
        object: 'table reservations',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Explicitly excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'loyalty_points',
        category: 'feature',
        value: 'Loyalty points',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'Loyalty points may be added in phase two.',
        actor: '',
        action: '',
        object: 'loyalty points',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Deferred to phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'cash_on_delivery',
        category: 'payment',
        value: 'Cash on delivery',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers will pay cash on delivery.',
        actor: '',
        action: '',
        object: 'cash on delivery',
        permissionEffect: 'none',
        allowed: true,
        reason: 'COD payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  const display = getBriefDisplaySections(res.generatedBrief);
  const func = display.find((s) => s.id === 'functional');
  const perms = display.find((s) => s.id === 'permissions');
  const excl = display.find((s) => s.id === 'exclusions');
  const def = display.find((s) => s.id === 'deferred');

  // Functional Requirements populated (NOT "To be confirmed.")
  assert.equal(func.placeholder, null);
  assert.ok(func.items.some((i) => i.field === 'food_menu_browsing' && i.text === 'Browse food menu with prices'));
  assert.ok(func.items.some((i) => i.field === 'menu_management' && i.text === 'Add, edit, and remove menu items'));

  // Role-specific permissions in Permissions & Restrictions without invented restrictions
  assert.equal(perms.placeholder, null);
  assert.ok(perms.items.some((i) => i.field === 'food_menu_browsing' && i.actor === 'Customer' && /^Customer:/.test(i.text)));
  assert.ok(perms.items.some((i) => i.field === 'menu_management' && i.actor === 'Administrator' && /^Administrator:/.test(i.text)));
  assert.equal(perms.items.some((i) => i.allowed === false), false);

  // Exclusions & deferrals preserved
  assert.ok(excl.items.some((i) => /table reservations/i.test(i.text)));
  assert.ok(def.items.some((i) => /Loyalty points/i.test(i.text)));

  // Website platform question (desktop/tablet/mobile/browsers), NO product_nature question
  const platformQ = res.questions.find((q) => q.field === 'target_platforms');
  assert.ok(platformQ);
  assert.match(platformQ.question, /devices and browsers/i);
  assert.doesNotMatch(platformQ.question, /iOS|Android/i);
  assert.equal(res.questions.some((q) => q.field === 'product_nature'), false);
});

// ============================================================================
// PART D — TEST 2: FOOD DELIVERY MOBILE APPLICATION
// ============================================================================
test('PART D Test 2 — Food Delivery Mobile App: dual mapping, single platform uncertainty question, narrow auth method question', () => {
  const raw = [
    'We want to build a food delivery mobile app.',
    'Customers can browse restaurants, register accounts, and place food orders.',
    'Restaurant administrators can manage menus and accept orders.',
    'Delivery partners can view assigned deliveries and update delivery status.',
    'Whether to launch on Android or iOS first has not been decided yet.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['food_delivery', 'mobile_app'],
    projectEvidence: 'food delivery mobile app',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'browse_restaurants',
        category: 'feature',
        value: 'Browse restaurants and place food orders',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can browse restaurants, register accounts, and place food orders.',
        actor: 'Customer',
        action: 'browse',
        object: 'restaurants and food orders',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer ordering.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'account_creation',
        category: 'feature',
        value: 'Register customer accounts',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'register accounts',
        actor: 'Customer',
        action: 'register',
        object: 'accounts',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer registration.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'manage_menus_orders',
        category: 'feature',
        value: 'Manage menus and accept orders',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Restaurant administrators can manage menus and accept orders.',
        actor: 'Restaurant Administrator',
        action: 'manage',
        object: 'menus and orders',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Restaurant admin permissions.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'delivery_status_updates',
        category: 'feature',
        value: 'View assigned deliveries and update delivery status',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Delivery partners can view assigned deliveries and update delivery status.',
        actor: 'Delivery Partner',
        action: 'update',
        object: 'delivery status',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Delivery partner capability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'platform_selection',
        category: 'technology',
        value: 'Android or iOS launch platform',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'Whether to launch on Android or iOS first has not been decided yet.',
        actor: '',
        action: '',
        object: 'platform',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Launch platform undecided.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  const display = getBriefDisplaySections(res.generatedBrief);
  const func = display.find((s) => s.id === 'functional');
  const perms = display.find((s) => s.id === 'permissions');

  // Customer, Restaurant Admin, and Delivery Partner capabilities appear in BOTH sections
  assert.ok(func.items.some((i) => i.field === 'browse_restaurants'));
  assert.ok(func.items.some((i) => i.field === 'delivery_status_updates'));
  assert.ok(perms.items.some((i) => i.field === 'browse_restaurants' && i.actor === 'Customer'));
  assert.ok(perms.items.some((i) => i.field === 'manage_menus_orders' && i.actor === 'Restaurant Administrator'));
  assert.ok(perms.items.some((i) => i.field === 'delivery_status_updates' && i.actor === 'Delivery Partner'));

  // Android/iOS uncertainty generates EXACTLY ONE platform clarification question (no duplicate Missing question)
  const platformQuestions = res.questions.filter(
    (q) => resolveQuestionDecisionDomain(q) === 'target_platforms'
  );
  assert.equal(platformQuestions.length, 1);
  assert.match(platformQuestions[0].evidence ?? platformQuestions[0].question, /Android or iOS/i);

  // Registration is already requested -> DO NOT ask "Is user authentication required?"
  // Ask narrower authentication_method question instead
  assert.equal(res.questions.some((q) => q.field === 'user_authentication'), false);
  const authMethodQ = res.questions.find((q) => q.field === 'authentication_method');
  assert.ok(authMethodQ);
  assert.match(authMethodQ.question, /email and password|OTP/i);
});

// ============================================================================
// PART D — TEST 3: E-COMMERCE WEBSITE
// ============================================================================
test('PART D Test 3 — E-commerce Website: dual mapping, explicit browser/device compatibility preserved, product_nature asked once without assuming physical shipping', () => {
  const raw = [
    'We need an e-commerce website.',
    'Customers can browse products, add items to cart, and place orders.',
    'Admins can manage the product catalog.',
    'The website must work on desktop, tablet, and mobile and support Chrome, Firefox, and Safari.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['ecommerce'],
    projectEvidence: 'e-commerce website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'product_browsing_cart',
        category: 'feature',
        value: 'Browse products, add items to cart, and place orders',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can browse products, add items to cart, and place orders.',
        actor: 'Customer',
        action: 'order',
        object: 'products',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer shopping flow.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'catalog_management',
        category: 'feature',
        value: 'Manage the product catalog',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Admins can manage the product catalog.',
        actor: 'Admin',
        action: 'manage',
        object: 'product catalog',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin catalog management.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'desktop_and_mobile_browsers',
        category: 'technology',
        value: 'Desktop, tablet, and mobile support across Chrome, Firefox, and Safari',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The website must work on desktop, tablet, and mobile and support Chrome, Firefox, and Safari.',
        actor: '',
        action: '',
        object: 'browsers and devices',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Device and browser compatibility.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  const display = getBriefDisplaySections(res.generatedBrief);
  const func = display.find((s) => s.id === 'functional');
  const perms = display.find((s) => s.id === 'permissions');
  const tech = display.find((s) => s.id === 'technical');

  assert.equal(func.placeholder, null);
  assert.ok(func.items.some((i) => i.field === 'product_browsing_cart'));
  assert.ok(perms.items.some((i) => i.field === 'catalog_management' && i.actor === 'Admin'));
  assert.ok(tech.items.some((i) => /Chrome, Firefox, and Safari/i.test(i.text)));

  // Already answered -> no platform clarification question
  assert.equal(res.questions.some((q) => q.field === 'target_platforms'), false);

  // Product nature asked once, physical shipping NOT assumed before product nature is known
  const natureQs = res.questions.filter((q) => q.field === 'product_nature');
  assert.equal(natureQs.length, 1);
  assert.equal(res.missing.some((m) => m.field === 'shipping_fulfilment'), false);
});

// ============================================================================
// PART E — 20 TARGETED EDGE-CASE REGRESSION TESTS
// ============================================================================
test('PART E (1-7) — categorizeConfirmedFinding, actor-free functional, explicit restrictions, deferred, brief edit/reset', () => {
  // 1 & 2: Role-attributed vs actor-free
  const roleMapped = categorizeConfirmedFinding({
    field: 'place_orders',
    category: 'feature',
    value: 'Place orders',
    actor: 'Customer',
    permissionEffect: 'allowed',
    allowed: true,
  });
  assert.deepEqual(roleMapped.targetSections, ['functional', 'permissions']);
  assert.equal(roleMapped.functionalText, 'Place orders');
  assert.equal(roleMapped.permissionText, 'Customer: Place orders');

  const actorFreeMapped = categorizeConfirmedFinding({
    field: 'search',
    category: 'feature',
    value: 'Product search',
    actor: '',
    permissionEffect: 'none',
    allowed: true,
  });
  assert.deepEqual(actorFreeMapped.targetSections, ['functional']);

  // 3: Explicit restriction -> permissions ONLY
  const restrictionMapped = categorizeConfirmedFinding({
    field: 'delete_orders',
    category: 'feature',
    value: 'Staff cannot delete confirmed orders',
    actor: 'Staff',
    permissionEffect: 'restricted',
    allowed: false,
  });
  assert.deepEqual(restrictionMapped.targetSections, ['permissions']);

  // 4, 5, 6, 7: Deferred, evidenceReferences, edit & reset
  const raw = 'Customers can place orders. Loyalty rewards may be added in phase two.';
  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['ecommerce'],
    projectEvidence: 'orders',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'place_orders',
        category: 'feature',
        value: 'Place orders',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can place orders.',
        actor: 'Customer',
        action: 'place',
        object: 'orders',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Order placement.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'loyalty_rewards',
        category: 'feature',
        value: 'Loyalty rewards',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'Loyalty rewards may be added in phase two.',
        actor: '',
        action: '',
        object: 'loyalty rewards',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  const funcItem = res.generatedBrief.sections.find((s) => s.id === 'functional').items[0];
  const permItem = res.generatedBrief.sections.find((s) => s.id === 'permissions').items[0];
  assert.notEqual(funcItem.id, permItem.id);
  assert.equal(funcItem.evidence, 'Customers can place orders.');
  assert.equal(permItem.evidence, 'Customers can place orders.');
  assert.ok(res.generatedBrief.sections.find((s) => s.id === 'deferred').items.length === 1);

  const edited = editBriefItem(res.generatedBrief, 'functional', funcItem.id, 'Place online orders');
  assert.equal(
    edited.sections.find((s) => s.id === 'permissions').items[0].text,
    'Customer: Place orders'
  );
  const reset = resetBriefItem(edited, 'functional', funcItem.id);
  assert.equal(reset.sections.find((s) => s.id === 'functional').items[0].text, 'Place orders');
});

test('PART E (8-12) — conversation attribution, duplicate question prevention, platform rules', () => {
  // 8: Conversation message attribution preserved in both sections
  const serialized = serializeConversationMessages([
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '2026-04-01 09:00',
      text: 'Customers can track deliveries on our web app.',
    },
  ]);
  const convRes = reconcileAiAnalysis(
    serialized.canonicalTranscript,
    {
      projectTypes: ['web_application'],
      projectEvidence: 'web app',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'track_deliveries',
          category: 'feature',
          value: 'Track deliveries',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Customers can track deliveries',
          messageNumber: 1,
          actor: 'Customer',
          action: 'track',
          object: 'deliveries',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Tracking.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    },
    { conversationMeta: { inputMode: 'conversation', messageSpans: serialized.messageSpans } }
  );
  const fItem = convRes.generatedBrief.sections.find((s) => s.id === 'functional').items[0];
  const pItem = convRes.generatedBrief.sections.find((s) => s.id === 'permissions').items[0];
  assert.equal(fItem.messageAttribution?.messageNumber, 1);
  assert.equal(pItem.messageAttribution?.messageNumber, 1);

  // 9 & 10: Duplicate question prevention for unclear platform + missing target_platforms
  const deduped = generateQuestions({
    projectClassification: { primaryType: 'mobile_app', types: ['mobile_app'] },
    findings: [
      {
        id: 'f-1',
        field: 'platform_selection',
        category: 'technology',
        value: 'Mobile platform selection',
        status: 'unclear',
        evidence: 'Android or iOS has not been decided yet',
        reason: 'Platform undecided.',
      },
    ],
    missing: [
      {
        id: 'm-1',
        field: 'target_platforms',
        status: 'missing',
        reason: 'Target mobile platforms were not specified.',
      },
      {
        id: 'm-2',
        field: 'user_authentication',
        status: 'missing',
        reason: 'Auth missing.',
      },
    ],
  });
  assert.equal(deduped.filter((q) => resolveQuestionDecisionDomain(q) === 'target_platforms').length, 1);
  assert.equal(deduped.filter((q) => resolveQuestionDecisionDomain(q) === 'user_registration').length, 1);

  // 11 & 12: Website platform detection & explicit browser/device suppression
  const webMissing = analyzeRequest('Build a restaurant website for Urban Bites.').questions;
  const webPlatformQ = webMissing.find((q) => q.field === 'target_platforms');
  assert.ok(webPlatformQ);
  assert.match(webPlatformQ.question, /devices and browsers/i);

  const webAnswered = analyzeRequest(
    'Build a restaurant website for Urban Bites supporting desktop, tablet, and mobile on Chrome, Firefox, and Safari.'
  ).questions;
  assert.equal(webAnswered.some((q) => q.field === 'target_platforms'), false);
});

test('PART E (13-20) — ecommerce physical/digital/both, restaurant food guard, auth methods, priority & zero invention', () => {
  // 13: Physical ecommerce -> shipping_fulfilment asked, product_nature NOT asked
  const phys = analyzeRequest('Build an online store selling ceramic mugs.');
  assert.equal(phys.questions.some((q) => q.field === 'product_nature'), false);
  assert.equal(phys.questions.some((q) => q.field === 'shipping_fulfilment'), true);

  // 14: Digital ecommerce (without delivery method) -> digital_delivery asked, shipping NOT asked
  const digi = analyzeRequest('Build an online store selling downloadable templates and ebooks.');
  assert.equal(digi.questions.some((q) => q.field === 'product_nature'), false);
  assert.equal(digi.questions.some((q) => q.field === 'shipping_fulfilment'), false);
  assert.equal(digi.questions.some((q) => q.field === 'digital_delivery'), true);

  // 15: Mixed physical + digital -> both shipping_fulfilment and digital_delivery relevant
  const mixed = reconcileAiAnalysis(
    'Build an online store selling both physical books and digital ebooks.',
    {
      projectTypes: ['ecommerce'],
      projectEvidence: 'online store',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'product_nature',
          category: 'scope',
          value: 'Both',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'both physical books and digital ebooks',
          actor: '',
          action: '',
          object: 'products',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Mixed catalog.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  assert.equal(mixed.questions.some((q) => q.field === 'shipping_fulfilment'), true);
  assert.equal(mixed.questions.some((q) => q.field === 'digital_delivery'), true);

  // 16: Restaurant selling prepared food -> never asks product_nature even if ecommerce also tagged
  const restWithEcom = reconcileAiAnalysis(
    'Build a restaurant website where customers can order food online.',
    {
      projectTypes: ['restaurant_website', 'ecommerce'],
      projectEvidence: 'restaurant website',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [],
    }
  );
  assert.equal(restWithEcom.questions.some((q) => q.field === 'product_nature'), false);

  // 17 & 18: Registration without login method -> authentication_method; specified -> none
  const regOnly = reconcileAiAnalysis('Build a mobile app where customers can register accounts.', {
    projectTypes: ['mobile_app'],
    projectEvidence: 'mobile app',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'account_creation',
        category: 'feature',
        value: 'Customer registration',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'customers can register accounts',
        actor: 'Customer',
        action: 'register',
        object: 'accounts',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Registration.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });
  assert.equal(regOnly.questions.some((q) => q.field === 'user_authentication'), false);
  assert.equal(regOnly.questions.some((q) => q.field === 'authentication_method'), true);

  const authComplete = reconcileAiAnalysis(
    'Build a mobile app where customers can register accounts and sign in with email and password.',
    {
      projectTypes: ['mobile_app'],
      projectEvidence: 'mobile app',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'account_creation',
          category: 'feature',
          value: 'Customer registration',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'customers can register accounts',
          actor: 'Customer',
          action: 'register',
          object: 'accounts',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Registration.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'authentication_method',
          category: 'feature',
          value: 'Email and password login',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'sign in with email and password',
          actor: 'Customer',
          action: 'sign in',
          object: 'email and password',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Auth method.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  assert.equal(authComplete.questions.some((q) => q.field === 'user_authentication'), false);
  assert.equal(authComplete.questions.some((q) => q.field === 'authentication_method'), false);

  // 19 & 20: Questions sorted descending by impactScore; no invented permissions
  for (let i = 1; i < regOnly.questions.length; i += 1) {
    assert.ok(regOnly.questions[i - 1].impactScore >= regOnly.questions[i].impactScore);
  }
  const perms = regOnly.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  assert.equal(perms.some((i) => i.allowed === false), false);
});
