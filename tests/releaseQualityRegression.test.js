import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { serializeConversationMessages } from '../src/analysis/conversationThread.js';
import { categorizeConfirmedFinding } from '../src/analysis/generateBrief.js';
import { reconcileAiAnalysis } from '../src/analysis/reconcileAiAnalysis.js';
import { generateQuestions, resolveQuestionDecisionDomain } from '../src/analysis/generateQuestions.js';
import { getBriefDisplaySections } from '../src/utils/briefAdapter.js';

// ============================================================================
// PART 7 — REQUIREMENT MAPPING (1-10)
// ============================================================================
test('PART 7 (1-10) — Requirement mapping: product descriptions/photographs vs client-supplied assets, tech compat vs payment, actorless notifications, restrictions, offsets', () => {
  const raw = [
    'We need an e-commerce website.',
    'Customers can view product descriptions and view product photographs.',
    'The client will provide product photographs.',
    'Administrators can upload product photographs.',
    'The website must support desktop, tablet, and mobile across Chrome, Firefox, Safari, and Edge.',
    'Customers can pay online using Stripe.',
    'Push notifications for order confirmations and delivery updates.',
    'Staff cannot delete confirmed orders.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['ecommerce'],
    projectEvidence: 'e-commerce website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'product_descriptions',
        category: 'content_assets',
        value: 'View product descriptions',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can view product descriptions',
        actor: 'Customer',
        action: 'view',
        object: 'product descriptions',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer views descriptions.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'product_photographs_viewing',
        category: 'content_assets',
        value: 'View product photographs',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'view product photographs',
        actor: 'Customer',
        action: 'view',
        object: 'product photographs',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer views photos.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'client_supplied_photographs',
        category: 'content_assets',
        value: 'Client will provide product photographs',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The client will provide product photographs.',
        actor: '',
        action: 'provide',
        object: 'product photographs',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Asset responsibility.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'upload_product_photographs',
        category: 'content_assets',
        value: 'Upload product photographs',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators can upload product photographs.',
        actor: 'Administrator',
        action: 'upload',
        object: 'product photographs',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin photo upload.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'device_compatibility',
        category: 'technology',
        value: 'Desktop, tablet, and mobile support',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'desktop, tablet, and mobile',
        actor: '',
        action: '',
        object: 'devices',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Device compatibility.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'browser_support',
        category: 'technology',
        value: 'Chrome, Firefox, Safari, and Edge support',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Chrome, Firefox, Safari, and Edge',
        actor: '',
        action: '',
        object: 'browsers',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Browser compatibility.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_provider',
        category: 'technology',
        value: 'Stripe',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Stripe',
        actor: '',
        action: '',
        object: 'payment gateway',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Payment gateway.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'push_notifications',
        category: 'feature',
        value: 'Push notifications for order confirmations and delivery updates',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Push notifications for order confirmations and delivery updates.',
        actor: 'System',
        action: 'send',
        object: 'push notifications',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Notifications.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'delete_orders',
        category: 'feature',
        value: 'Staff cannot delete confirmed orders',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Staff cannot delete confirmed orders.',
        actor: 'Staff',
        action: 'delete',
        object: 'confirmed orders',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Restriction.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  assert.equal(res.validation.valid, true);
  const display = getBriefDisplaySections(res.generatedBrief);
  const func = display.find((s) => s.id === 'functional').items;
  const perms = display.find((s) => s.id === 'permissions').items;
  const resp = display.find((s) => s.id === 'responsibilities').items;
  const tech = display.find((s) => s.id === 'technical').items;
  const pay = display.find((s) => s.id === 'payment_integrations').items;

  // 1 & 2: Product descriptions & photographs are functional capabilities
  assert.ok(func.some((i) => i.field === 'product_descriptions'));
  assert.ok(func.some((i) => i.field === 'product_photographs_viewing'));
  assert.equal(resp.some((i) => i.field === 'product_descriptions'), false);
  assert.equal(resp.some((i) => i.field === 'product_photographs_viewing'), false);

  // 3: Client-supplied photographs are in Responsibilities & Assets
  assert.ok(resp.some((i) => i.field === 'client_supplied_photographs'));

  // 4 & 8: Admin upload in BOTH Functional & Permissions
  assert.ok(func.some((i) => i.field === 'upload_product_photographs'));
  assert.ok(perms.some((i) => i.field === 'upload_product_photographs' && i.actor === 'Administrator'));

  // 5 & 6: Technical compatibility in Technical section, Stripe in Payment & Integrations
  assert.ok(tech.some((i) => i.field === 'device_compatibility'));
  assert.ok(tech.some((i) => i.field === 'browser_support'));
  assert.equal(pay.some((i) => i.field === 'device_compatibility'), false);
  assert.equal(pay.some((i) => i.field === 'browser_support'), false);
  assert.ok(pay.some((i) => i.field === 'payment_provider'));

  // 7: Actorless/System notifications stay in Functional only (not Permissions)
  assert.ok(func.some((i) => i.field === 'push_notifications'));
  assert.equal(perms.some((i) => i.field === 'push_notifications'), false);

  // 9: Explicit restriction in Permissions only
  assert.ok(perms.some((i) => i.field === 'delete_orders' && i.allowed === false));
  assert.equal(func.some((i) => i.field === 'delete_orders'), false);

  // 10: Evidence & offsets preserved
  for (const item of [...func, ...perms, ...resp, ...tech, ...pay]) {
    assert.equal(raw.slice(item.start, item.end), item.evidence);
  }
});

// ============================================================================
// PART 7 — QUESTION DEDUPLICATION (11-16)
// ============================================================================
test('PART 7 (11-16) — Semantic question deduplication across platform, payment gateway, shipping, digital delivery, and auth', () => {
  const qs = generateQuestions({
    projectClassification: { primaryType: 'ecommerce', types: ['ecommerce', 'mobile_app'] },
    findings: [
      {
        id: 'f-plat',
        field: 'platform_selection',
        category: 'technology',
        value: 'Android or iOS',
        status: 'unclear',
        evidence: 'Android or iOS not decided',
        reason: 'Platform undecided.',
      },
      {
        id: 'f-gw',
        field: 'payment_gateway_selection',
        category: 'payment',
        value: 'Payment gateway selection undecided',
        status: 'unclear',
        evidence: 'payment gateway not finalized',
        reason: 'Gateway undecided.',
      },
      {
        id: 'f-ship',
        field: 'shipping_policy',
        category: 'feature',
        value: 'Physical shipping',
        status: 'unclear',
        evidence: 'shipping rates not decided yet',
        reason: 'Shipping undecided.',
      },
      {
        id: 'f-digi',
        field: 'digital_access',
        category: 'feature',
        value: 'Digital delivery',
        status: 'unclear',
        evidence: 'digital delivery method undecided',
        reason: 'Digital delivery undecided.',
      },
    ],
    missing: [
      { id: 'm-plat', field: 'target_platforms', status: 'missing', reason: 'Missing platform.' },
      { id: 'm-gw', field: 'payment_provider', status: 'missing', reason: 'Missing provider.' },
      { id: 'm-ship', field: 'shipping_fulfilment', status: 'missing', reason: 'Missing shipping.' },
      { id: 'm-digi', field: 'digital_delivery', status: 'missing', reason: 'Missing digital delivery.' },
      { id: 'm-auth', field: 'authentication_method', status: 'missing', reason: 'Missing sign-in method.' },
    ],
  });

  // 11: Android/iOS (even if categorized as timeline/feature/scope) + target_platforms -> 1 question
  assert.equal(qs.filter((q) => resolveQuestionDecisionDomain(q) === 'target_platforms').length, 1);
  const qsFeaturePlatform = generateQuestions({
    projectClassification: { primaryType: 'mobile_app', types: ['mobile_app', 'food_delivery'] },
    findings: [
      {
        id: 'f-launch',
        field: 'launch_platform',
        category: 'timeline',
        value: 'Launch platform on Android or iOS first',
        status: 'unclear',
        evidence: 'Whether to launch on Android or iOS first has not been decided yet.',
        reason: 'Platform undecided.',
      },
    ],
    missing: [
      { id: 'm-plat', field: 'target_platforms', status: 'missing', reason: 'Missing platform.' },
    ],
  });
  const platQs = qsFeaturePlatform.filter(
    (q) => resolveQuestionDecisionDomain(q) === 'target_platforms'
  );
  assert.equal(platQs.length, 1);
  assert.match(platQs[0].question, /iOS, Android, or both/i);
  // 12: Payment gateway + payment_provider -> 1 question
  assert.equal(qs.filter((q) => resolveQuestionDecisionDomain(q) === 'payment_provider').length, 1);
  // 13: Physical shipping + shipping_fulfilment -> 1 question
  assert.equal(qs.filter((q) => resolveQuestionDecisionDomain(q) === 'shipping_fulfilment').length, 1);
  // 14: Digital delivery unclear + digital_delivery missing -> 1 question
  assert.equal(qs.filter((q) => resolveQuestionDecisionDomain(q) === 'digital_delivery').length, 1);
  // 15: Shipping and digital delivery remain separate
  assert.ok(qs.some((q) => resolveQuestionDecisionDomain(q) === 'shipping_fulfilment'));
  assert.ok(qs.some((q) => resolveQuestionDecisionDomain(q) === 'digital_delivery'));
  // 16: Authentication method remains separate
  assert.ok(qs.some((q) => resolveQuestionDecisionDomain(q) === 'authentication_method'));
});

// ============================================================================
// PART 7 — AUTHENTICATION (17-20), NOTIFICATIONS (21-24), PAYMENT (25-27), PROJECT TYPES (28-32)
// ============================================================================
test('PART 7 (17-27) — Auth, push notifications, and natural payment wording', () => {
  const raw = [
    'Build a food delivery mobile app.',
    'Customers should be able to register.',
    'Sign-in method has not been finalized.',
    'Push notifications for order confirmations, order status updates and delivery notifications.',
    'Customers can pay online, and the payment gateway has not been chosen yet.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['food_delivery', 'mobile_app'],
    projectEvidence: 'food delivery mobile app',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'account_creation',
        category: 'feature',
        value: 'Customer registration',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers should be able to register.',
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
        field: 'sign_in_method',
        category: 'feature',
        value: 'Sign-in method',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'Sign-in method has not been finalized.',
        actor: '',
        action: '',
        object: 'sign-in method',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Sign-in method unclear.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'push_notifications',
        category: 'feature',
        value: 'Push notifications for order confirmations, order status updates and delivery notifications',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Push notifications for order confirmations, order status updates and delivery notifications.',
        actor: '',
        action: 'notify',
        object: 'push notifications',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Push notifications.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_payment',
        category: 'payment',
        value: 'Online payment',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can pay online',
        actor: '',
        action: '',
        object: 'online payment',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Online payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_gateway_selection',
        category: 'payment',
        value: 'Payment gateway selection undecided',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'the payment gateway has not been chosen yet.',
        actor: '',
        action: '',
        object: 'payment gateway',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Gateway undecided.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  // 17-20: Registration stays Confirmed; specific auth method question; no redundant auth/account questions
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'account_creation'));
  assert.equal(res.questions.some((q) => q.field === 'user_authentication'), false);
  const authQs = res.questions.filter((q) => q.field === 'authentication_method');
  assert.equal(authQs.length, 1);
  assert.match(authQs[0].question, /email and password, phone number with OTP/i);

  // 21-24: Push notifications Confirmed, no missing notification question, not in Permissions, evidence-linked
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'push_notifications'));
  assert.equal(res.questions.some((q) => q.field === 'notifications'), false);
  const perms = res.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  assert.equal(perms.some((i) => i.field === 'push_notifications'), false);

  // 25 & 27: Confirmed online payment + undecided gateway -> asks only once about provider selection naturally
  const gwQs = res.questions.filter((q) => resolveQuestionDecisionDomain(q) === 'payment_provider');
  assert.equal(gwQs.length, 1);
  assert.equal(gwQs[0].question, 'Which payment gateway would you prefer to integrate?');

  // 26: Unspecified payment workflow asks naturally about payment methods
  const undecidedPayQs = generateQuestions({
    projectClassification: { primaryType: 'ecommerce', types: ['ecommerce'] },
    findings: [
      {
        id: 'f-pay',
        field: 'payment_method',
        category: 'payment',
        value: 'Payment method undecided',
        status: 'unclear',
        evidence: 'not sure how customers will pay',
        reason: 'Payment undecided.',
      },
    ],
    missing: [],
  });
  assert.equal(
    undecidedPayQs[0].question,
    'How should customers pay: online during checkout, on collection or delivery, or through both options?'
  );
});

test('PART 7 (28-32) — Project-type-aware missing questions (restaurant, physical, digital, mixed, website browsers)', () => {
  // 28: Restaurant prepared-food context -> no product_nature
  const rest = analyzeRequest('Build a restaurant website for Urban Bites with food menu and online food orders.');
  assert.equal(rest.questions.some((q) => q.field === 'product_nature'), false);

  // 29: Physical products -> shipping_fulfilment
  const phys = analyzeRequest('Build an online store selling ceramic mugs.');
  assert.equal(phys.questions.some((q) => q.field === 'shipping_fulfilment'), true);

  // 30: Digital products -> digital_delivery (no shipping_fulfilment)
  const digi = analyzeRequest('Build an online store selling ebooks and downloadable templates.');
  assert.equal(digi.questions.some((q) => q.field === 'digital_delivery'), true);
  assert.equal(digi.questions.some((q) => q.field === 'shipping_fulfilment'), false);

  // 31: Mixed physical + digital -> both shipping_fulfilment and digital_delivery
  const mixed = reconcileAiAnalysis(
    'Build an online store selling both printed books and digital ebooks.',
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
          evidence: 'both printed books and digital ebooks',
          actor: '',
          action: '',
          object: 'products',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Mixed.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  assert.equal(mixed.questions.some((q) => q.field === 'shipping_fulfilment'), true);
  assert.equal(mixed.questions.some((q) => q.field === 'digital_delivery'), true);

  // 32: Explicit website browser/device support suppresses target_platforms
  const compat = analyzeRequest(
    'Build a restaurant website supporting desktop, tablet, and mobile on Chrome, Firefox, Safari, and Edge.'
  );
  assert.equal(compat.questions.some((q) => q.field === 'target_platforms'), false);
});

test('Final Release Gate — Scenario C with confirmed online payment and unselected gateway maps to payment_provider without checkout_payment', () => {
  const raw = [
    'We need an e-commerce website selling physical printed books and digital ebooks.',
    'Customers can browse products, view product descriptions, view product photographs, add items to cart, and place orders.',
    'Customers can pay online, while the payment gateway has not been selected yet.',
    'Administrators can upload product photographs and manage inventory.',
    'The client will provide brand assets.',
    'The website must support desktop, tablet, and mobile and work on Chrome, Firefox, Safari, and Edge.',
  ].join('\n');

  const res = reconcileAiAnalysis(raw, {
    projectTypes: ['ecommerce'],
    projectEvidence: 'e-commerce website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'physical_books',
        category: 'scope',
        value: 'Sell physical printed books',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'physical printed books',
        actor: '',
        action: '',
        object: 'physical printed books',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Physical products.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'digital_ebooks',
        category: 'scope',
        value: 'Sell digital ebooks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'digital ebooks',
        actor: '',
        action: '',
        object: 'digital ebooks',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Digital products.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_checkout',
        category: 'feature',
        value: 'Online payment',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can pay online',
        actor: 'Customer',
        action: 'pay',
        object: 'online',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Online payment confirmed.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_gateway',
        category: 'payment',
        value: 'Payment gateway not selected',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'the payment gateway has not been selected yet.',
        actor: '',
        action: '',
        object: 'payment gateway',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Gateway undecided.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });

  // 1: Online payment remains Confirmed
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'online_checkout'));
  // 2 & 3: Unresolved gateway maps to payment_provider with exact question
  const payQ = res.questions.filter((q) => resolveQuestionDecisionDomain(q) === 'payment_provider');
  assert.equal(payQ.length, 1);
  assert.equal(payQ[0].field, 'payment_provider');
  assert.equal(payQ[0].question, 'Which payment gateway would you prefer to integrate?');
  // 4: No generic checkout_payment missing question
  assert.equal(res.questions.some((q) => q.field === 'checkout_payment'), false);
  // 5: Physical shipping & digital delivery questions remain intact and separate
  assert.equal(res.questions.some((q) => q.field === 'shipping_fulfilment'), true);
  assert.equal(res.questions.some((q) => q.field === 'digital_delivery'), true);
});

test('Targeted QA Fix — Test A & B: Explicit client platform correction ("Correction: ... not Android alone") supersedes Android-only and prevents unsupported e-commerce classification', () => {
  const serialized = serializeConversationMessages([
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '2026-04-01 09:00',
      text: 'For the first release, the mobile application should support Android only.',
    },
    {
      id: 'm2',
      speaker: 'client',
      timestamp: '2026-04-01 09:05',
      text: 'Customers should be able to track their orders and receive delivery notifications.',
    },
    {
      id: 'm3',
      speaker: 'client',
      timestamp: '2026-04-01 09:10',
      text: 'Correction: We want both Android and iOS supported in the first release, not Android alone.',
    },
    {
      id: 'm4',
      speaker: 'developer',
      timestamp: '2026-04-01 09:15',
      text: 'We could also add a tablet-optimized layout.',
    },
  ]);

  const res = reconcileAiAnalysis(
    serialized.canonicalTranscript,
    {
      // Simulate Gemini mistakenly tagging ecommerce + conflicting/restricted platform findings
      projectTypes: ['mobile_app', 'ecommerce'],
      projectEvidence: 'mobile application',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'android_only',
          category: 'technology',
          value: 'Android only for first release',
          disposition: 'explicitly_rejected',
          status: 'needs_review',
          evidence: 'support Android only',
          messageNumber: 1,
          actor: '',
          action: '',
          object: 'Android',
          permissionEffect: 'restricted',
          allowed: false,
          reason: 'Conflicting platform.',
          conflictKey: 'plat-1',
          supersededByEvidence: '',
        },
        {
          field: 'order_tracking',
          category: 'feature',
          value: 'Track orders',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'track their orders',
          messageNumber: 2,
          actor: 'Customer',
          action: 'track',
          object: 'orders',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Order tracking.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'delivery_notifications',
          category: 'feature',
          value: 'Receive delivery notifications',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'receive delivery notifications',
          messageNumber: 2,
          actor: 'Customer',
          action: 'receive',
          object: 'delivery notifications',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Delivery notifications.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'target_platforms',
          category: 'technology',
          value: 'Android and iOS supported in first release',
          disposition: 'requested',
          status: 'needs_review',
          evidence: 'Correction: We want both Android and iOS supported in the first release, not Android alone.',
          messageNumber: 3,
          actor: '',
          action: '',
          object: 'Android and iOS',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Conflicting platform.',
          conflictKey: 'plat-1',
          supersededByEvidence: '',
        },
        {
          field: 'tablet_layout',
          category: 'design',
          value: 'Tablet-optimized layout',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'We could also add a tablet-optimized layout.',
          messageNumber: 4,
          actor: '',
          action: '',
          object: 'tablet layout',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Developer suggestion.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    },
    {
      conversationMeta: {
        inputMode: 'conversation',
        messageSpans: serialized.messageSpans,
      },
    }
  );

  // Test A — Explicit correction
  const androidOnly = res.firewall.supersededFindings.find((f) => f.field === 'android_only');
  const androidIos = res.firewall.acceptedConfirmed.find((f) => f.field === 'target_platforms');
  assert.ok(androidOnly, 'Android-only must be Superseded');
  assert.equal(androidOnly.disposition, 'superseded');
  assert.notEqual(androidOnly.allowed, false);
  assert.ok(androidIos, 'Android + iOS must be Confirmed');
  assert.equal(androidIos.status, 'confirmed');
  assert.equal(androidIos.disposition, 'requested');
  assert.equal(androidOnly.supersededBy, androidIos.id);
  assert.equal(androidOnly.messageAttribution?.messageNumber, 1);
  assert.equal(androidIos.messageAttribution?.messageNumber, 3);
  assert.equal(
    serialized.canonicalTranscript.slice(androidOnly.start, androidOnly.end),
    androidOnly.evidence
  );
  assert.equal(
    serialized.canonicalTranscript.slice(androidIos.start, androidIos.end),
    androidIos.evidence
  );
  // No unresolved platform conflict, no target-platform question, no Android permission restriction
  assert.equal(
    res.firewall.blockedFindings.some((f) => /android/i.test(f.evidence ?? '')),
    false
  );
  assert.equal(
    res.questions.some((q) => resolveQuestionDecisionDomain(q) === 'target_platforms' || /permission rule/i.test(q.question)),
    false
  );
  const perms = res.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  assert.equal(perms.some((i) => /android|ios/i.test(i.text) && i.allowed === false), false);

  // Test B — Generic order-tracking mobile application (no unsupported e-commerce)
  assert.equal(res.projectClassification.primaryType, 'mobile_app');
  assert.deepEqual(res.projectClassification.types, ['mobile_app']);
  assert.equal(res.questions.some((q) => q.field === 'product_nature'), false);
  assert.equal(res.questions.some((q) => q.field === 'checkout_payment'), false);
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'order_tracking'));
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'delivery_notifications'));
  // Developer tablet suggestion stays Unclear (not Confirmed)
  assert.ok(res.firewall.blockedFindings.some((f) => f.field === 'tablet_layout' && f.status === 'unclear'));
  // Legitimate mobile_app missing questions (backend_api, user_authentication) remain valid
  assert.ok(res.questions.some((q) => q.field === 'backend_api'));
  assert.ok(res.questions.some((q) => q.field === 'user_authentication'));
});

test('Final QA Precision Fix — scope-labeled Android+iOS routes to Technical / Compatibility Requirements, tablet-optimized layout maps to design confirmation, and ordinary milestones stay in Scope & Delivery', () => {
  const serialized = serializeConversationMessages([
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '2026-04-01 09:00',
      text: 'For the first release, the mobile application should support Android only.',
    },
    {
      id: 'm2',
      speaker: 'client',
      timestamp: '2026-04-01 09:05',
      text: 'Customers should be able to track their orders and receive delivery notifications.',
    },
    {
      id: 'm3',
      speaker: 'client',
      timestamp: '2026-04-01 09:10',
      text: 'Correction: We want both Android and iOS supported in the first release, not Android alone.',
    },
    {
      id: 'm4',
      speaker: 'developer',
      timestamp: '2026-04-01 09:15',
      text: 'We could also add a tablet-optimized layout.',
    },
  ]);

  const res = reconcileAiAnalysis(
    serialized.canonicalTranscript,
    {
      projectTypes: ['mobile_app'],
      projectEvidence: 'mobile application',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'android_only',
          category: 'scope',
          value: 'Android only platform support',
          disposition: 'superseded',
          status: 'confirmed',
          evidence: 'support Android only',
          messageNumber: 1,
          actor: '',
          action: '',
          object: 'Android',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Superseded by Message 3.',
          conflictKey: '',
          supersededByEvidence: 'We want both Android and iOS supported in the first release, not Android alone.',
        },
        {
          field: 'supported_platforms',
          category: 'scope',
          value: 'Both Android and iOS supported in the first release',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'We want both Android and iOS supported in the first release, not Android alone.',
          messageNumber: 3,
          actor: '',
          action: '',
          object: 'Android and iOS',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Client correction.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'release_milestone',
          category: 'scope',
          value: 'First release milestone',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'For the first release',
          messageNumber: 1,
          actor: '',
          action: '',
          object: 'first release',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Release scope.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'tablet_layout',
          category: 'feature',
          value: 'Tablet-optimized layout',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'We could also add a tablet-optimized layout.',
          messageNumber: 4,
          actor: '',
          action: '',
          object: 'tablet-optimized layout',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Developer suggestion.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    },
    {
      conversationMeta: {
        inputMode: 'conversation',
        messageSpans: serialized.messageSpans,
      },
    }
  );

  const display = getBriefDisplaySections(res.generatedBrief);
  const tech = display.find((s) => s.id === 'technical');
  const scope = display.find((s) => s.id === 'scope_delivery');
  const superseded = display.find((s) => s.id === 'superseded');
  const perms = display.find((s) => s.id === 'permissions');

  // 2: Confirmed Android + iOS (labeled scope by Gemini) routes to Technical / Compatibility Requirements
  assert.ok(tech);
  const techPlat = tech.items.find((i) => i.field === 'supported_platforms');
  assert.ok(techPlat);
  assert.equal(techPlat.messageAttribution?.messageNumber, 3);
  assert.equal(scope.items.some((i) => i.field === 'supported_platforms'), false);
  // Ordinary release milestone stays in Scope & Delivery
  assert.ok(scope.items.some((i) => i.field === 'release_milestone'));
  // 3: Superseded Android-only remains in Superseded / Historical Decisions
  assert.ok(superseded.items.some((i) => i.field === 'android_only'));
  assert.equal(perms.items.some((i) => /android|ios/i.test(i.text)), false);

  // 4 & 5: Developer tablet-optimized layout stays Unclear & asks specific layout question (NOT target_platforms)
  assert.ok(res.firewall.blockedFindings.some((f) => f.field === 'tablet_layout' && f.status === 'unclear'));
  const tabletQ = res.questions.find((q) => q.field === 'tablet_layout');
  assert.ok(tabletQ);
  assert.equal(
    tabletQ.question,
    'Would you like to include a tablet-optimized layout in the first release?'
  );
  assert.equal(resolveQuestionDecisionDomain(tabletQ), 'design');
  assert.equal(
    res.questions.some((q) => resolveQuestionDecisionDomain(q) === 'target_platforms'),
    false
  );

  // 6: Explicit desktop, tablet, and mobile compatibility still maps to Technical / Compatibility Requirements
  const compatMapped = categorizeConfirmedFinding({
    field: 'device_compatibility',
    category: 'technology',
    value: 'Desktop, tablet, and mobile support',
    evidence: 'desktop, tablet, and mobile',
  });
  assert.equal(compatMapped.requirementKind, 'technical_compatibility');
});
