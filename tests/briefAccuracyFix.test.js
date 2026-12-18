import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { serializeConversationMessages } from '../src/analysis/conversationThread.js';
import { reconcileAiAnalysis } from '../src/analysis/reconcileAiAnalysis.js';
import { generateQuestions } from '../src/analysis/generateQuestions.js';
import { editBriefItem, resetBriefItem, getBriefDisplaySections } from '../src/utils/briefAdapter.js';

const URBAN_BITES_REQUEST = [
  'I want to build a website for my restaurant called Urban Bites.',
  'Customers should be able to view our food menu with prices and photographs.',
  'They should be able to place food orders online and choose between takeaway and home delivery.',
  'The website should include a home page, About Us page, food menu, contact page.',
  'Customers should receive order confirmation emails.',
  'Administrators should be able to add, edit and remove menu items and update prices.',
  'We will accept cash on delivery and online card payments.',
].join('\n');

test('Urban Bites: Customer and Admin role capabilities route to Permissions & Restrictions without duplication or invented restrictions', () => {
  const aiPayload = {
    projectTypes: ['restaurant_website'],
    projectEvidence: 'website for my restaurant called Urban Bites',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'food_menu_viewing',
        category: 'feature',
        value: 'View food menu with prices and photographs',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers should be able to view our food menu with prices and photographs.',
        actor: 'Customer',
        action: 'view',
        object: 'food menu with prices and photographs',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer menu browsing capability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_food_ordering',
        category: 'feature',
        value: 'Place food orders online and choose takeaway or home delivery',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'They should be able to place food orders online and choose between takeaway and home delivery.',
        actor: 'Customer',
        action: 'order',
        object: 'food orders online',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer ordering capability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'website_pages',
        category: 'feature',
        value: 'Home page, About Us page, food menu, and contact page',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The website should include a home page, About Us page, food menu, contact page.',
        actor: '',
        action: '',
        object: 'website pages',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Core website pages.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'order_confirmation_emails',
        category: 'feature',
        value: 'Receive order confirmation emails',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers should receive order confirmation emails.',
        actor: 'Customer',
        action: 'receive',
        object: 'order confirmation emails',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer order email confirmation.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'menu_management',
        category: 'feature',
        value: 'Add, edit and remove menu items and update prices',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators should be able to add, edit and remove menu items and update prices.',
        actor: 'Administrator',
        action: 'manage',
        object: 'menu items and prices',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin menu management permission.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'cash_on_delivery',
        category: 'payment',
        value: 'Cash on delivery',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'cash on delivery',
        actor: '',
        action: '',
        object: 'cash on delivery',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Payment method.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_card_payments',
        category: 'payment',
        value: 'Online card payments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'online card payments',
        actor: '',
        action: '',
        object: 'online card payments',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Payment method.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(URBAN_BITES_REQUEST, aiPayload);
  assert.equal(result.validation.valid, true);
  assert.equal(result.projectClassification.primaryType, 'restaurant_website');

  const displaySections = getBriefDisplaySections(result.generatedBrief);
  const permissionsSection = displaySections.find((s) => s.id === 'permissions');
  const functionalSection = displaySections.find((s) => s.id === 'functional');

  assert.equal(permissionsSection.placeholder, null);
  assert.ok(permissionsSection.items.length >= 4);

  // Customer & Administrator capabilities appear in Permissions & Restrictions with exact evidence & offsets
  const customerMenu = permissionsSection.items.find((i) => i.field === 'food_menu_viewing');
  const adminMenu = permissionsSection.items.find((i) => i.field === 'menu_management');
  assert.ok(customerMenu);
  assert.equal(customerMenu.actor, 'Customer');
  assert.notEqual(customerMenu.allowed, false);
  assert.equal(URBAN_BITES_REQUEST.slice(customerMenu.start, customerMenu.end), customerMenu.evidence);

  assert.ok(adminMenu);
  assert.equal(adminMenu.actor, 'Administrator');
  assert.notEqual(adminMenu.allowed, false);
  assert.equal(URBAN_BITES_REQUEST.slice(adminMenu.start, adminMenu.end), adminMenu.evidence);

  // Non-actor website pages stay in Functional Requirements, and actor capabilities
  // appear in BOTH Functional Requirements (WHAT) and Permissions & Restrictions (WHO)
  // with distinct brief item IDs.
  assert.ok(functionalSection.items.some((i) => i.field === 'website_pages'));
  const funcAdminMenu = functionalSection.items.find((i) => i.field === 'menu_management');
  assert.ok(funcAdminMenu);
  assert.notEqual(funcAdminMenu.id, adminMenu.id);
  assert.equal(adminMenu.text, 'Administrator: Add, edit and remove menu items and update prices');

  // Unspecified restrictions are never invented
  assert.equal(permissionsSection.items.some((i) => i.allowed === false), false);

  // Every item ID across all display sections is unique
  const allIds = displaySections.flatMap((s) => s.items.map((i) => i.id));
  assert.equal(new Set(allIds).size, allIds.length);

  // Target-platform question asks about website devices/browsers, NOT iOS/Android
  const platformQuestion = result.questions.find((q) => q.field === 'target_platforms');
  assert.ok(platformQuestion);
  assert.match(platformQuestion.question, /devices and browsers/i);
  assert.doesNotMatch(platformQuestion.question, /iOS|Android/i);
});

test('Permissions survive editBriefItem and resetBriefItem without losing actor or evidence', () => {
  const aiPayload = {
    projectTypes: ['restaurant_website'],
    projectEvidence: 'website for my restaurant called Urban Bites',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'menu_management',
        category: 'feature',
        value: 'Add, edit and remove menu items and update prices',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators should be able to add, edit and remove menu items and update prices.',
        actor: 'Administrator',
        action: 'manage',
        object: 'menu items and prices',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin menu management permission.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(URBAN_BITES_REQUEST, aiPayload);
  const permsSection = result.generatedBrief.sections.find((s) => s.id === 'permissions');
  const targetItem = permsSection.items[0];
  assert.ok(targetItem);

  const editedBrief = editBriefItem(
    result.generatedBrief,
    'permissions',
    targetItem.id,
    'Administrators can add, edit, remove menu items, and update prices.'
  );
  const editedItem = editedBrief.sections
    .find((s) => s.id === 'permissions')
    .items.find((i) => i.id === targetItem.id);
  assert.equal(editedItem.edited, true);
  assert.equal(editedItem.actor, 'Administrator');
  assert.equal(editedItem.evidence, targetItem.evidence);
  assert.equal(editedItem.start, targetItem.start);
  assert.equal(editedItem.end, targetItem.end);

  const resetBrief = resetBriefItem(editedBrief, 'permissions', targetItem.id);
  const resetItem = resetBrief.sections
    .find((s) => s.id === 'permissions')
    .items.find((i) => i.id === targetItem.id);
  assert.equal(resetItem.edited, false);
  assert.equal(resetItem.text, targetItem.text);
  assert.equal(resetItem.actor, 'Administrator');
});

test('Multi-message conversation preserves role capabilities in Permissions & Restrictions', () => {
  const messages = [
    {
      id: 'msg-1',
      speaker: 'client',
      senderLabel: 'Owner',
      timestamp: '2026-04-01 10:00',
      text: 'We need a clinic website. Patients can view doctors and request appointments online.',
    },
    {
      id: 'msg-2',
      speaker: 'client',
      senderLabel: 'Owner',
      timestamp: '2026-04-01 10:05',
      text: 'Receptionists can approve appointments, and doctors cannot delete patient records.',
    },
  ];

  const serialized = serializeConversationMessages(messages);
  const convResult = reconcileAiAnalysis(
    serialized.canonicalTranscript,
    {
      projectTypes: ['healthcare_website'],
      projectEvidence: 'clinic website',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'appointment_approval',
          category: 'feature',
          value: 'Approve appointments',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Receptionists can approve appointments',
          messageNumber: 2,
          actor: 'Receptionist',
          action: 'approve',
          object: 'appointments',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Receptionist permission.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'delete_patient_records',
          category: 'feature',
          value: 'Doctors cannot delete patient records',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'doctors cannot delete patient records',
          messageNumber: 2,
          actor: 'Doctor',
          action: 'delete',
          object: 'patient records',
          permissionEffect: 'restricted',
          allowed: false,
          reason: 'Doctor restriction.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    },
    {
      inputMode: 'conversation',
      messageSpans: serialized.messageSpans,
    }
  );
  const perms = convResult.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  assert.ok(perms.some((i) => i.actor === 'Receptionist' && i.allowed !== false));
  assert.ok(perms.some((i) => i.actor === 'Doctor' && i.allowed === false));
});

test('generateQuestions asks browser/device compatibility for websites and iOS/Android for mobile apps, and omits when already specified', () => {
  const missingTarget = [
    {
      id: 'missing-1',
      field: 'target_platforms',
      status: 'missing',
      reason: 'Target web or mobile browser platforms were not specified.',
    },
  ];

  for (const webType of [
    'restaurant_website',
    'business_website',
    'portfolio',
    'healthcare_website',
    'ecommerce',
    'web_application',
  ]) {
    const qs = generateQuestions({
      projectClassification: { primaryType: webType, types: [webType] },
      findings: [],
      missing: missingTarget,
    });
    const q = qs.find((item) => item.field === 'target_platforms');
    assert.ok(q, `Expected target_platforms question for ${webType}`);
    assert.match(q.question, /devices and browsers/i);
    assert.doesNotMatch(q.question, /iOS|Android/i);
  }

  const mobileQs = generateQuestions({
    projectClassification: { primaryType: 'mobile_app', types: ['mobile_app'] },
    findings: [],
    missing: missingTarget,
  });
  const mobileQ = mobileQs.find((item) => item.field === 'target_platforms');
  assert.ok(mobileQ);
  assert.match(mobileQ.question, /iOS, Android, or both/i);

  const specifiedRequest =
    'Build a restaurant website for Urban Bites. It must work on desktop and mobile browsers. Customers can view the menu.';
  const specifiedResult = analyzeRequest(specifiedRequest);
  assert.equal(
    specifiedResult.questions.some((q) => q.field === 'target_platforms'),
    false
  );
});
