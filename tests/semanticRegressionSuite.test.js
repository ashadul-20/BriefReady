import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { reconcileAiAnalysis } from '../src/analysis/reconcileAiAnalysis.js';
import {
  formatProjectTypes,
  getBriefDisplaySections,
} from '../src/utils/briefAdapter.js';

function assertAllOffsets(result, rawRequest) {
  for (const f of result.findings) {
    if (f.status === 'missing') continue;
    assert.equal(
      rawRequest.slice(f.start, f.end),
      f.evidence,
      `Offset mismatch on ${f.id}: "${f.evidence}"`
    );
  }
}

test('Scenario 1: Restaurant booking website isolates phase-2 food delivery, confirms table bookings/in-person pay/browsers, and omits false missing', () => {
  const raw =
    'We need a restaurant website where guests can browse the menu and food prices, reserve a table online, and receive booking confirmation emails. Staff can manage reservations, while administrators handle menu updates. Site must support English and Bengali on desktop and mobile browsers. Customers pay in person; we do not want online payments. Food delivery may be added in phase two.';

  const ai = {
    projectTypes: ['restaurant_website', 'booking_platform', 'food_delivery'],
    projectEvidence: 'restaurant website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'menu_browsing',
        category: 'feature',
        value: 'Browse menu and food prices',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'browse the menu and food prices',
        actor: 'Guest',
        action: 'browse',
        object: 'menu and food prices',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Requested menu display.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'table_reservations',
        category: 'feature',
        value: 'Reserve a table online',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'reserve a table online',
        actor: 'Guest',
        action: 'reserve',
        object: 'table',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Confirmed online table booking.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'booking_confirmation_emails',
        category: 'feature',
        value: 'Booking confirmation emails',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'receive booking confirmation emails',
        actor: 'Guest',
        action: 'receive',
        object: 'booking confirmation emails',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Email confirmations requested.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'reservation_management',
        category: 'feature',
        value: 'Manage reservations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Staff can manage reservations',
        actor: 'Staff',
        action: 'manage',
        object: 'reservations',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Staff manage bookings.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'menu_management',
        category: 'feature',
        value: 'Administrator menu updates',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'administrators handle menu updates',
        actor: 'Administrator',
        action: 'update',
        object: 'menu',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin menu updates.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'languages',
        category: 'constraint',
        value: 'English and Bengali support',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'support English and Bengali',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Multilingual site.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'browser_compatibility',
        category: 'constraint',
        value: 'Desktop and mobile browsers',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'desktop and mobile browsers',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Web browser compatibility.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'in_person_payment',
        category: 'payment',
        value: 'In-person payments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers pay in person',
        actor: 'Customer',
        action: 'pay',
        object: 'in person',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'In-person venue payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_payment',
        category: 'payment',
        value: 'Online payments',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'we do not want online payments',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Explicitly excluded online payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'food_delivery',
        category: 'feature',
        value: 'Food delivery',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'Food delivery may be added in phase two',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Deferred to phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, ai, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  // Deferred food delivery MUST NOT hijack phase 1 classification
  assert.equal(res.projectClassification.types.includes('food_delivery'), false);
  assert.ok(res.projectClassification.types.includes('restaurant_website'));
  assert.equal(res.projectClassification.status, 'confirmed');

  // No false missing findings for contact_method, target_platforms, or checkout_payment
  const missingFields = res.missing.map((m) => m.field);
  assert.equal(missingFields.includes('contact_method'), false);
  assert.equal(missingFields.includes('target_platforms'), false);
  assert.equal(missingFields.includes('checkout_payment'), false);
  assert.ok(missingFields.includes('content_ownership'));

  // Deferred food delivery kept out of confirmed scope and unclear questions
  assert.ok(res.firewall.deferredFindings.some((f) => f.field === 'food_delivery'));
  assert.equal(
    res.questions.some((q) => q.field === 'food_delivery'),
    false
  );

  // Brief overview and Confirmed Project Scope placeholder are accurate
  assert.match(res.generatedBrief.overview, /Confirmed project type: Restaurant Website/);
  const scopeSection = res.generatedBrief.sections.find((s) => s.id === 'scope');
  assert.notEqual(scopeSection.placeholder, 'To be confirmed.');
});

test('Scenario 2: Multi-specialty clinic keeps Receptionist/Doctor capabilities confirmed, supersedes online payment, and defers video consultations', () => {
  const raw =
    'Build a multi-specialty clinic website showing doctors, departments, and contact phone number plus contact form. Patients book appointments and receive confirmation emails. Receptionists view appointments and update their status. Doctors update their own availability. Only administrators can add or remove doctors. We initially considered online payments, but for the first release collect payment at the clinic only. Video consultations may be introduced in phase two. Not sure about patient reviews. Support English on desktop and mobile browsers. We will supply the logo and photographs.';

  const ai = {
    projectTypes: ['healthcare_website'],
    projectEvidence: 'multi-specialty clinic website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'appointment_booking',
        category: 'feature',
        value: 'Book appointments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Patients book appointments',
        actor: 'Patient',
        action: 'book',
        object: 'appointments',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Patients book appointments.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'view_appointments',
        category: 'feature',
        value: 'View appointments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Receptionists view appointments',
        actor: 'Receptionist',
        action: 'view',
        object: 'appointments',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Receptionist view.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'update_appointment_status',
        category: 'feature',
        value: 'Update appointment status',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'update their status',
        actor: 'Receptionist',
        action: 'update',
        object: 'appointment status',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Receptionist status update.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'update_availability',
        category: 'feature',
        value: 'Update doctor availability',
        disposition: 'needs_review', // Simulate AI mistakenly flagging valid permission as needs_review
        status: 'needs_review',
        evidence: 'Doctors update their own availability',
        actor: 'Doctor',
        action: 'update',
        object: 'availability',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Doctor availability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'manage_doctors',
        category: 'feature',
        value: 'Admin add or remove doctors',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Only administrators can add or remove doctors',
        actor: 'Administrator',
        action: 'manage',
        object: 'doctors',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin only.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_payment',
        category: 'payment',
        value: 'Online payments',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'We initially considered online payments',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Replaced by in-clinic payment only.',
        conflictKey: '',
        supersededByEvidence: 'collect payment at the clinic only',
      },
      {
        field: 'in_person_payment',
        category: 'payment',
        value: 'Clinic in-person payment',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'collect payment at the clinic only',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'In-clinic payment only.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'video_consultations',
        category: 'feature',
        value: 'Video consultations',
        disposition: 'deferred',
        status: 'conditional', // Simulate AI slipping on "may be introduced in phase two"
        evidence: 'Video consultations may be introduced in phase two',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'patient_reviews',
        category: 'feature',
        value: 'Patient reviews',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'Not sure about patient reviews',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Undecided.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'client_assets',
        category: 'content_assets',
        value: 'Client-supplied logo and photographs',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'We will supply the logo and photographs',
        actor: 'Client',
        action: 'supply',
        object: 'logo and photographs',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Client supplies brand assets.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, ai, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);
  assert.equal(res.projectClassification.primaryType, 'healthcare_website');
  assert.equal(res.projectClassification.status, 'confirmed');

  // Receptionist and Doctor permissions MUST NOT be wrongly routed to needs_review
  assert.equal(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review').length,
    0
  );
  assert.ok(
    res.firewall.acceptedConfirmed.some(
      (f) => f.actor === 'Doctor' && f.field === 'update_availability'
    )
  );
  // Superseded online payments MUST stay out of acceptedConfirmed
  assert.equal(
    res.firewall.acceptedConfirmed.some((f) => f.field === 'online_payment'),
    false
  );
  assert.ok(res.firewall.supersededFindings.some((f) => f.field === 'online_payment'));
  assert.ok(res.firewall.deferredFindings.some((f) => f.field === 'video_consultations'));
  assert.ok(res.findings.some((f) => f.field === 'patient_reviews' && f.status === 'unclear'));
});

test('Scenario 3: Electronics e-commerce isolates narrow low-stock email exclusion, keeps West Bengal shipping confirmed, defers phase-2 international shipping, and keeps domain out of Payment & Integrations', () => {
  const raw =
    'Build an e-commerce store selling electronics. Customers browse products, view prices, add to cart, place orders, view previous orders, and use guest checkout. Accept COD only. Deliver only within West Bengal; international shipping may be introduced in phase two. Automated low-stock email alerts are not required, though order confirmation emails are needed. Undecided about product reviews and loyalty points. We will supply domain, logo and photographs. Development team must arrange hosting and write product descriptions. Support English on desktop and mobile browsers.';

  const ai = {
    projectTypes: ['ecommerce'],
    projectEvidence: 'e-commerce store',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'order_confirmation_emails',
        category: 'feature',
        value: 'Order confirmation emails',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'order confirmation emails are needed',
        actor: 'Customer',
        action: 'receive',
        object: 'order confirmation emails',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Customer emails required.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_notifications', // Test narrow exclusion preservation
        category: 'feature',
        value: 'Automated low-stock email alerts',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Automated low-stock email alerts are not required',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Low-stock alerts excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'cash_on_delivery',
        category: 'payment',
        value: 'Cash on Delivery only',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Accept COD only',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'COD confirmed.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'shipping_domestic',
        category: 'constraint',
        value: 'Deliver only within West Bengal',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Deliver only within West Bengal',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Regional shipping boundary.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'international_shipping',
        category: 'feature',
        value: 'International shipping',
        disposition: 'conditional', // Should be overridden to deferred by local "phase two" guard
        status: 'unclear',
        evidence: 'international shipping may be introduced in phase two',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'domain',
        category: 'technology', // Mis-categorized by AI — reconciler must keep domain in responsibility
        value: 'Client supplies domain',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'We will supply domain',
        actor: 'Client',
        action: 'supply',
        object: 'domain',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Client domain ownership.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'hosting_and_descriptions',
        category: 'responsibility',
        value: 'Development team arranges hosting and writes product descriptions',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Development team must arrange hosting and write product descriptions',
        actor: 'Development Team',
        action: 'arrange',
        object: 'hosting and product descriptions',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Dev responsibilities.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'browser_compatibility',
        category: 'constraint',
        value: 'Desktop and mobile browsers',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'desktop and mobile browsers',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Browser support.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, ai, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  // Narrow exclusion stays narrow and never conflicts with order confirmation emails
  assert.ok(
    res.firewall.rejectedFindings.some(
      (f) => f.field === 'automated_low_stock_email_alerts'
    )
  );
  assert.ok(
    res.firewall.acceptedConfirmed.some(
      (f) => f.field === 'order_confirmation_emails'
    )
  );

  // Phase 2 international shipping is deferred, not unclear; West Bengal shipping prevents false shipping missing
  assert.ok(
    res.firewall.deferredFindings.some((f) => f.field === 'international_shipping')
  );
  assert.equal(
    res.missing.some((m) => m.field === 'shipping_fulfilment'),
    false
  );
  assert.equal(
    res.missing.some((m) => m.field === 'product_catalog'),
    false
  );
  // Explicit "manage inventory" (or stock management) addresses inventory_management
  assert.equal(
    res.missing.some((m) => m.field === 'inventory_management'),
    true
  );

  // Domain must NEVER appear under Payment & Integrations
  const displaySections = getBriefDisplaySections(res.generatedBrief);
  const paymentSection = displaySections.find((s) => s.id === 'payment_integrations');
  assert.ok(paymentSection);
  assert.equal(
    paymentSection.items.some((i) => i.field === 'domain'),
    false
  );
});

test('Scenario 4: Project management places employee prohibitions in Permissions & Restrictions (allowed: false) and satisfies roles & core workflows', () => {
  const raw =
    'Build an internal project management application. Administrators can create, edit, and permanently delete projects. Project managers can assign tasks, update deadlines, view reports, and request project deletion. Employees can view assigned tasks, update task status, and upload documents. Employees must not be allowed to invite users or edit project settings. Client portal access may be added in phase two. We do not need payroll, attendance, or native mobile apps.';

  const ai = {
    projectTypes: ['project_management'],
    projectEvidence: 'project management application',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'project_crud',
        category: 'feature',
        value: 'Create, edit, and permanently delete projects',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators can create, edit, and permanently delete projects',
        actor: 'Administrator',
        action: 'manage',
        object: 'projects',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin project lifecycle.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'assign_tasks',
        category: 'feature',
        value: 'Assign tasks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'assign tasks',
        actor: 'Project Manager',
        action: 'assign',
        object: 'tasks',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'PM assigns tasks.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'request_project_deletion',
        category: 'feature',
        value: 'Request project deletion',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'request project deletion',
        actor: 'Project Manager',
        action: 'request',
        object: 'project deletion',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'PM can only request deletion.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'invite_users',
        category: 'feature',
        value: 'Invite users', // Intentionally test guardrail prefixing & restriction routing
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'invite users',
        actor: 'Employee',
        action: 'invite',
        object: 'users',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Employee restriction.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'edit_project_settings',
        category: 'feature',
        value: 'Edit project settings',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'edit project settings',
        actor: 'Employee',
        action: 'edit',
        object: 'project settings',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Employee restriction.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'client_portal',
        category: 'feature',
        value: 'Client portal access',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'Client portal access may be added in phase two',
        actor: 'Client',
        action: 'access',
        object: 'portal',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payroll',
        category: 'feature',
        value: 'Payroll',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'payroll',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, ai, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  // Roles and core workflows MUST NOT be marked Missing
  const missingFields = res.missing.map((m) => m.field);
  assert.equal(missingFields.includes('roles_permissions'), false);
  assert.equal(missingFields.includes('core_workflows'), false);

  // Employee prohibitions must live in Permissions & Restrictions with allowed: false, NOT Functional Requirements
  const functionalSection = res.generatedBrief.sections.find((s) => s.id === 'functional');
  const permissionsSection = res.generatedBrief.sections.find((s) => s.id === 'permissions');
  assert.equal(functionalSection.items.some((i) => i.field === 'invite_users'), false);
  assert.equal(
    functionalSection.items.some((i) => i.field === 'edit_project_settings'),
    false
  );

  const inviteRestriction = permissionsSection.items.find((i) => i.field === 'invite_users');
  const settingsRestriction = permissionsSection.items.find(
    (i) => i.field === 'edit_project_settings'
  );
  assert.ok(inviteRestriction);
  assert.ok(settingsRestriction);
  assert.equal(inviteRestriction.allowed, false);
  assert.equal(settingsRestriction.allowed, false);
  assert.match(inviteRestriction.text, /^Employees?\s+cannot\s+invite\s+users$/i);
});

test('PM Strict Completeness: preserves every Administrator/PM/Employee permission & restriction, narrow notifications, and coordinated exclusions without ellipsis loss', () => {
  const raw =
    'Build an internal project management application. Administrators should be able to create projects, edit project details, manage employee accounts, and permanently delete projects. Project managers should be able to assign tasks, update deadlines, view progress reports, and request project deletion. Employees can view assigned tasks, update task status, and upload supporting documents. Employees must not be allowed to invite users or edit project settings. We initially planned email notifications for every task update, but now send only important deadline reminders by email and show other notifications inside the application. It should work on desktop and mobile browsers, and we do not need a separate Android or iOS application. Client access may be introduced in phase two. Automated payroll and employee attendance tracking are not needed. The development team will arrange hosting and prepare employee documentation, and we will supply the company logo.';

  // Simulate Gemini dropping coordinated items and emitting ellipsis quotes + constraint category on restrictions
  const imperfectAi = {
    projectTypes: ['project_management'],
    projectEvidence: 'internal project management application',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'project_creation',
        category: 'feature',
        value: 'Administrators create projects',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators should be able to create projects',
        actor: 'Administrator',
        action: 'create',
        object: 'projects',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin create.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      // Simulate AI missing "edit project details", "manage employee accounts", "upload supporting documents", and using ellipsis on two items!
      {
        field: 'permanent_project_deletion',
        category: 'feature',
        value: 'Administrators permanently delete projects',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'permanently delete projects',
        actor: 'Administrator',
        action: 'delete',
        object: 'projects',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Admin permanent deletion.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'user_invitation_restriction',
        category: 'constraint',
        value: 'Prohibit Employees from inviting users',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Employees must not be allowed to invite users',
        actor: 'Employee',
        action: 'invite',
        object: 'users',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Restricted.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'project_settings_editing_restriction',
        category: 'constraint',
        value: 'Prohibit Employees from editing project settings',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Employees must not be allowed to ... edit project settings',
        actor: 'Employee',
        action: 'edit',
        object: 'project settings',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Restricted.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_notifications_task_updates',
        category: 'feature',
        value: 'Email notifications for every task update',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'We initially planned email notifications for every task update',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Superseded by deadline reminders + in-app.',
        conflictKey: '',
        supersededByEvidence: 'now send only important deadline reminders by email',
      },
      {
        field: 'email_deadline_reminders',
        category: 'feature',
        value: 'Important deadline reminders by email',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'now send only important deadline reminders by email',
        actor: '',
        action: 'send',
        object: 'important deadline reminders by email',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Email reminders.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'in_app_notifications',
        category: 'feature',
        value: 'Other notifications inside the application',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'show other notifications inside the application',
        actor: '',
        action: 'show',
        object: 'other notifications inside the application',
        permissionEffect: 'none',
        allowed: true,
        reason: 'In-app.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'browser_support',
        category: 'constraint',
        value: 'Desktop and mobile browsers',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'work on desktop and mobile browsers',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Browsers.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'native_mobile_app_exclusion',
        category: 'feature',
        value: 'Separate Android or iOS application',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'we do not need a separate Android or iOS application',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'client_access',
        category: 'scope',
        value: 'Client access',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'Client access may be introduced in phase two.',
        actor: 'Client',
        action: 'access',
        object: 'application',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Phase two.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'automated_payroll',
        category: 'feature',
        value: 'Automated payroll',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Automated payroll ... [is] not needed',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'hosting',
        category: 'responsibility',
        value: 'Development team arranges hosting',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The development team will arrange hosting',
        actor: 'Development Team',
        action: 'arrange',
        object: 'hosting',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Hosting.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'employee_documentation',
        category: 'responsibility',
        value: 'Prepare employee documentation',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'prepare employee documentation',
        actor: 'Development Team',
        action: 'prepare',
        object: 'employee documentation',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Docs.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'company_logo',
        category: 'content_assets',
        value: 'Client supplies company logo',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'we will supply the company logo',
        actor: 'Client',
        action: 'supply',
        object: 'company logo',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Logo.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, imperfectAi, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);
  assert.equal(res.analysisMeta.rejectedAiCount, 0);

  // Verify actor capabilities and restrictions are routed to Permissions & Restrictions
  // (retaining actor info and allowed flags), without leaking restrictions into Functional.
  const perms = res.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  const func = res.generatedBrief.sections.find((s) => s.id === 'functional').items;

  // No restriction may leak into Functional Requirements
  assert.equal(func.some((i) => i.allowed === false), false);

  for (const needle of [
    /create projects/i,
    /edit project details/i,
    /manage employee accounts/i,
    /permanently delete projects/i,
    /assign tasks/i,
    /update deadlines/i,
    /view progress reports/i,
    /request project deletion/i,
    /view assigned tasks/i,
    /update task status/i,
    /upload supporting documents/i,
  ]) {
    const matched = perms.find((i) => needle.test(i.text) && i.allowed !== false);
    assert.ok(matched, `Missing actor capability in Permissions & Restrictions matching ${needle}`);
    assert.ok(matched.actor, `Expected retained actor label on ${matched.text}`);
  }

  for (const restrictedNeedle of [/invit(?:e|ing)\s+users/i, /edit(?:ing)?\s+project\s+settings/i]) {
    assert.ok(
      perms.some((i) => restrictedNeedle.test(i.text) && i.allowed === false && Boolean(i.actor)),
      `Missing restricted rule with actor matching ${restrictedNeedle}`
    );
  }

  // Notifications: superseded vs confirmed, zero invented task-assignment or comment emails
  assert.ok(res.firewall.supersededFindings.some((f) => /task update/i.test(f.evidence)));
  assert.ok(res.firewall.acceptedConfirmed.some((f) => /deadline reminders/i.test(f.evidence)));
  assert.ok(res.firewall.acceptedConfirmed.some((f) => /inside the application/i.test(f.evidence)));
  assert.equal(
    res.findings.some((f) => /task assignment|comment email/i.test(`${f.value} ${f.evidence ?? ''}`)),
    false
  );

  // Exclusions: mobile app, automated payroll, attendance tracking all isolated
  const exclTexts = res.firewall.rejectedFindings.map((f) => f.evidence).join(' | ');
  assert.match(exclTexts, /Android or iOS/i);
  assert.match(exclTexts, /Automated payroll/i);
  assert.match(exclTexts, /employee attendance tracking/i);

  // Deferred client access & responsibilities
  assert.ok(res.firewall.deferredFindings.some((f) => /Client access/i.test(f.evidence)));
  const respTexts = res.generatedBrief.sections
    .find((s) => s.id === 'responsibilities')
    .items.map((i) => i.text)
    .join(' | ');
  assert.match(respTexts, /hosting/i);
  assert.match(respTexts, /documentation/i);
  assert.match(respTexts, /logo/i);

  // Fabricated ellipsis evidence must STILL be blocked cleanly
  const badEllipsis = reconcileAiAnalysis('Build a website.', {
    projectTypes: ['business_website'],
    projectEvidence: 'website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'payment',
        category: 'payment',
        value: 'Stripe payments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Build a ... Stripe payment gateway',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Fabricated.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });
  assert.equal(badEllipsis.analysisMeta.rejectedAiCount, 1);
  assert.equal(badEllipsis.firewall.acceptedConfirmed.length, 0);

  // Specializes generic web_application to project_management and avoids false missing roles/workflows
  const specializedPm = reconcileAiAnalysis(
    'Build an internal project management application. Administrators can create projects. Employees can view assigned tasks.',
    {
      projectTypes: ['web_application'],
      projectEvidence: 'Build an internal project management application.',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'project_creation',
          category: 'feature',
          value: 'Create projects',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Administrators can create projects.',
          actor: 'Administrators',
          action: 'create',
          object: 'projects',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Confirmed.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'task_viewing',
          category: 'feature',
          value: 'View assigned tasks',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Employees can view assigned tasks.',
          actor: 'Employees',
          action: 'view',
          object: 'assigned tasks',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Confirmed.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  assert.equal(specializedPm.projectClassification.primaryType, 'project_management');
  assert.deepEqual(
    specializedPm.missing.map((m) => m.field),
    ['user_authentication']
  );

  // Plain web_application with actor permissions and workflows does not flag false missing roles/workflows
  const webAppRes = reconcileAiAnalysis(
    'Build an internal portal. Managers can approve requests. Staff can submit forms.',
    {
      projectTypes: ['web_application'],
      projectEvidence: 'Build an internal portal.',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'request_approval',
          category: 'feature',
          value: 'Approve requests',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Managers can approve requests.',
          actor: 'Managers',
          action: 'approve',
          object: 'requests',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Confirmed.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'form_submission',
          category: 'feature',
          value: 'Submit forms',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Staff can submit forms.',
          actor: 'Staff',
          action: 'submit',
          object: 'forms',
          permissionEffect: 'allowed',
          allowed: true,
          reason: 'Confirmed.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  const webAppMissing = webAppRes.missing.map((m) => m.field);
  assert.equal(webAppMissing.includes('roles_permissions'), false);
  assert.equal(webAppMissing.includes('core_workflows'), false);
});

test('Payment contradiction detection: compatible venue/COD vs excluded/superseded online card payments never falsely conflict, while true contradictions trigger needs_review', () => {
  // Case 1: Venue payment + Online card excluded (even if AI mislabels both with payment_method + conflictKey)
  const rawCompat = 'Tickets will be paid for at the venue. Online card payments are not required.';
  const aiCompat = {
    projectTypes: ['business_website'],
    projectEvidence: 'Tickets',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Pay at the venue',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Tickets will be paid for at the venue.',
        actor: '',
        action: 'pay',
        object: 'tickets',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Venue payment.',
        conflictKey: 'payment',
        supersededByEvidence: '',
      },
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Online card payments',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Online card payments are not required.',
        actor: '',
        action: 'pay',
        object: 'online card payments',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Excluded online card payments.',
        conflictKey: 'payment',
        supersededByEvidence: '',
      },
    ],
  };
  const resCompat = reconcileAiAnalysis(rawCompat, aiCompat, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(resCompat, rawCompat);
  assert.equal(resCompat.validation.valid, true);
  assert.ok(resCompat.firewall.acceptedConfirmed.some((f) => /venue/i.test(f.evidence)));
  assert.ok(resCompat.firewall.rejectedFindings.some((f) => /Online card payments/i.test(f.evidence)));
  assert.equal(resCompat.firewall.blockedFindings.filter((f) => f.status === 'needs_review').length, 0);

  // Case 1b: Full compound payment sentence quoted on BOTH venue + excluded online card payments -> NO false conflict
  const rawCompoundPay = 'Tickets will be paid for at the venue, and online payments are not required.';
  const resCompoundPay = reconcileAiAnalysis(rawCompoundPay, {
    projectTypes: ['booking_platform'],
    projectEvidence: 'Tickets',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Tickets paid at the venue',
        disposition: 'requested',
        status: 'confirmed',
        evidence: rawCompoundPay,
        actor: '',
        action: 'pay',
        object: 'tickets',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Venue payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Online payments',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: rawCompoundPay,
        actor: '',
        action: '',
        object: 'online payments',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Online payment excluded.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });
  assertAllOffsets(resCompoundPay, rawCompoundPay);
  assert.ok(resCompoundPay.firewall.acceptedConfirmed.some((f) => f.field === 'pay_at_venue'));
  assert.ok(resCompoundPay.firewall.rejectedFindings.some((f) => f.field === 'online_payment'));
  assert.equal(resCompoundPay.firewall.blockedFindings.filter((f) => f.status === 'needs_review').length, 0);

  // Case 2: COD only + Online card payments superseded
  const rawCodSup =
    'Initially we wanted online card payments, but for phase one customers will pay cash on delivery only.';
  const aiCodSup = {
    projectTypes: ['ecommerce'],
    projectEvidence: 'customers',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'online_payment',
        category: 'payment',
        value: 'Online card payments',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'Initially we wanted online card payments',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Replaced by COD only.',
        conflictKey: 'payment',
        supersededByEvidence: 'customers will pay cash on delivery only',
      },
      {
        field: 'cash_on_delivery',
        category: 'payment',
        value: 'Cash on delivery only',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'customers will pay cash on delivery only',
        actor: 'Customers',
        action: 'pay',
        object: 'cash on delivery',
        permissionEffect: 'none',
        allowed: true,
        reason: 'COD confirmed.',
        conflictKey: 'payment',
        supersededByEvidence: '',
      },
    ],
  };
  const resCodSup = reconcileAiAnalysis(rawCodSup, aiCodSup, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(resCodSup, rawCodSup);
  assert.ok(resCodSup.firewall.acceptedConfirmed.some((f) => f.field === 'cash_on_delivery'));
  assert.ok(resCodSup.firewall.supersededFindings.some((f) => f.field === 'online_payment'));
  assert.equal(resCodSup.firewall.blockedFindings.filter((f) => f.status === 'needs_review').length, 0);

  // Case 3: Genuinely undecided payment -> unclear, no false conflict
  const rawUndecided = 'Build an online store. Payment method has not yet been decided.';
  const aiUndecided = {
    projectTypes: ['ecommerce'],
    projectEvidence: 'online store',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'online_store',
        category: 'project_type',
        value: 'E-commerce Store',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'online store',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Store.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Payment method',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'Payment method has not yet been decided.',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Undecided.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };
  const resUndecided = reconcileAiAnalysis(rawUndecided, aiUndecided);
  assert.ok(resUndecided.firewall.blockedFindings.some((f) => f.status === 'unclear' && f.category === 'payment'));
  assert.equal(resUndecided.firewall.blockedFindings.filter((f) => f.status === 'needs_review').length, 0);

  // Case 4: Two genuinely contradictory payment instructions (same channel requested & rejected, AND exclusive only vs online)
  const rawRealConflict =
    'Customers will pay cash on delivery only. All orders must be paid online with Stripe. Actually wait do not accept Stripe.';
  const aiRealConflict = {
    projectTypes: ['ecommerce'],
    projectEvidence: 'Customers',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'cash_on_delivery',
        category: 'payment',
        value: 'Cash on delivery only',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers will pay cash on delivery only.',
        actor: 'Customers',
        action: 'pay',
        object: 'cash on delivery',
        permissionEffect: 'none',
        allowed: true,
        reason: 'COD only.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_provider',
        category: 'payment',
        value: 'Stripe',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'All orders must be paid online with Stripe.',
        actor: '',
        action: 'pay',
        object: 'Stripe',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Stripe required.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_provider',
        category: 'payment',
        value: 'Stripe',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'do not accept Stripe.',
        actor: '',
        action: '',
        object: 'Stripe',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Stripe rejected.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };
  const resRealConflict = reconcileAiAnalysis(rawRealConflict, aiRealConflict);
  const reviewConflicts = resRealConflict.firewall.blockedFindings.filter(
    (f) => f.status === 'needs_review' && Boolean(f.conflictId)
  );
  assert.ok(reviewConflicts.length >= 2);
});

test('Conference registration + Notification reconciliation: exact channel/event scope, no SMS replacement link, and no unnecessary missing blockers', () => {
  const raw =
    'Build a website for our one-day tech conference. Visitors can view event schedules, speakers, and register online. We initially planned to send every event update through email, but now we want only registration confirmations to be emailed. Other updates can appear on the website. SMS notifications have not yet been decided. Tickets will be paid for at the venue. Online card payments are not required. It should support English and desktop and mobile browsers.';

  const ai = {
    projectTypes: ['business_website', 'booking_platform'],
    projectEvidence: 'website for our one-day tech conference',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'event_schedule_viewing',
        category: 'feature',
        value: 'View event schedules',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'view event schedules',
        actor: 'Visitors',
        action: 'view',
        object: 'event schedules',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Visitor capability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_registration',
        category: 'feature',
        value: 'Online registration',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'register online',
        actor: 'Visitors',
        action: 'register',
        object: 'online',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Visitor capability.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_all_event_updates',
        category: 'feature',
        value: 'Email notifications for every event update',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'initially planned to send every event update through email',
        actor: '',
        action: 'send',
        object: 'email updates',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Replaced by registration confirmation emails only.',
        conflictKey: '',
        supersededByEvidence: 'now we want only registration confirmations to be emailed',
      },
      {
        field: 'registration_confirmation_emails',
        category: 'feature',
        value: 'Registration confirmation emails',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'now we want only registration confirmations to be emailed',
        actor: '',
        action: 'email',
        object: 'registration confirmations',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Narrowed email policy.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'website_updates',
        category: 'feature',
        value: 'Display other event updates on website',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Other updates can appear on the website.',
        actor: '',
        action: 'display',
        object: 'updates',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Website updates.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'sms_notifications',
        category: 'feature',
        value: 'SMS notifications',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'SMS notifications have not yet been decided.',
        actor: '',
        action: '',
        object: 'SMS notifications',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Undecided SMS channel.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'payment_method',
        category: 'payment',
        value: 'Pay for tickets at the venue',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Tickets will be paid for at the venue.',
        actor: '',
        action: 'pay',
        object: 'tickets',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Venue payment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_card_payments',
        category: 'payment',
        value: 'Online card payments',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Online card payments are not required.',
        actor: '',
        action: '',
        object: 'online card payments',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Excluded online card payments.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'language_support',
        category: 'technology',
        value: 'English language support',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'English',
        actor: '',
        action: '',
        object: 'English',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Language.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'browser_compatibility',
        category: 'technology',
        value: 'Desktop and mobile browsers',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'desktop and mobile browsers',
        actor: '',
        action: '',
        object: 'browsers',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Browser support.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(raw, ai, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, raw);
  assert.equal(res.validation.valid, true);

  // Notification reconciliation checks
  const supersededEmail = res.firewall.supersededFindings.find(
    (f) => f.field === 'email_all_event_updates'
  );
  const regConfirmEmail = res.firewall.acceptedConfirmed.find(
    (f) => f.field === 'registration_confirmation_emails'
  );
  const smsUnclear = res.firewall.blockedFindings.find(
    (f) => f.field === 'sms_notifications' && f.status === 'unclear'
  );
  assert.ok(supersededEmail);
  assert.ok(regConfirmEmail);
  assert.ok(smsUnclear);
  // MUST NOT link undecided SMS as replacement for superseded email policy
  assert.equal(supersededEmail.supersededBy, regConfirmEmail.id);
  assert.notEqual(supersededEmail.supersededBy, smsUnclear.id);
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'website_updates'));

  // Missing detector: no contact_method, no scheduling_rules, no booking_services, no page_count blocker
  const missingFields = res.missing.map((m) => m.field);
  assert.equal(missingFields.includes('contact_method'), false);
  assert.equal(missingFields.includes('scheduling_rules'), false);
  assert.equal(missingFields.includes('booking_services'), false);
  assert.equal(missingFields.includes('page_count'), false);

  // SMS question asks separately without treating SMS as email replacement
  const smsQ = res.questions.find((q) => q.field === 'sms_notifications');
  assert.ok(smsQ);

  // Final brief organization checks (zero duplication across display sections + clean Functional/Tech/Payment separation)
  const display = getBriefDisplaySections(res.generatedBrief);
  const permsDisplay = display.find((s) => s.id === 'permissions');
  const payDisplay = display.find((s) => s.id === 'payment_integrations');
  const techDisplay = display.find((s) => s.id === 'technical');

  assert.ok(permsDisplay.items.some((i) => i.field === 'online_registration' && i.actor === 'Visitors'));
  assert.equal(permsDisplay.placeholder, null);
  assert.ok(payDisplay.items.some((i) => i.field === 'pay_at_venue'));
  assert.ok(techDisplay.items.some((i) => i.field === 'language_support'));
  assert.ok(techDisplay.items.some((i) => i.field === 'browser_compatibility'));

  // Every brief item ID across all display sections appears only once (no duplicate display cloning)
  const seenItemIds = display.flatMap((s) => s.items.map((i) => i.id));
  assert.equal(new Set(seenItemIds).size, seenItemIds.length);
});

test('LMS and Repair Booking missing-detection & question priority refinement', () => {
  // LMS with explicit student login and student/instructor/admin workflows
  const lmsRaw =
    'Build an LMS platform. Students can sign in to student login, enrol in courses, and submit quizzes. Instructors can grade assignments. Administrators can manage courses.';
  const lmsAi = {
    projectTypes: ['learning_management'],
    projectEvidence: 'LMS platform',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'student_login',
        category: 'feature',
        value: 'Student login',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'student login',
        actor: 'Students',
        action: 'sign in',
        object: 'student login',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Login requested.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'enrol_courses',
        category: 'feature',
        value: 'Enrol in courses',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'enrol in courses',
        actor: 'Students',
        action: 'enrol',
        object: 'courses',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Course enrolment.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'grade_assignments',
        category: 'feature',
        value: 'Grade assignments',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Instructors can grade assignments.',
        actor: 'Instructors',
        action: 'grade',
        object: 'assignments',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Grading.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'manage_courses',
        category: 'feature',
        value: 'Manage courses',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Administrators can manage courses.',
        actor: 'Administrators',
        action: 'manage',
        object: 'courses',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Course management.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };
  const lmsRes = reconcileAiAnalysis(lmsRaw, lmsAi);
  assert.deepEqual(lmsRes.missing, []);
  const lmsDisplay = getBriefDisplaySections(lmsRes.generatedBrief);
  const lmsPerms = lmsDisplay.find((s) => s.id === 'permissions');
  assert.ok(lmsPerms.items.length >= 3);

  // Repair booking with online booking + confirmation emails -> no contact_method Missing blocker, medium scheduling_rules, no page_count High blocker
  const repairRaw =
    'Build an appliance repair booking website. Customers can book repair appointments online and receive confirmation emails. Staff can update booking status.';
  const repairAi = {
    projectTypes: ['booking_platform', 'business_website'],
    projectEvidence: 'repair booking website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'appointment_booking',
        category: 'feature',
        value: 'Book repair appointments online',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'book repair appointments online',
        actor: 'Customers',
        action: 'book',
        object: 'repair appointments',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Booking.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'confirmation_emails',
        category: 'feature',
        value: 'Appointment confirmation emails',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'receive confirmation emails',
        actor: 'Customers',
        action: 'receive',
        object: 'confirmation emails',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Confirmations.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'update_booking_status',
        category: 'feature',
        value: 'Update booking status',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Staff can update booking status.',
        actor: 'Staff',
        action: 'update',
        object: 'booking status',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Staff status updates.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };
  const repairRes = reconcileAiAnalysis(repairRaw, repairAi);
  const repairMissing = repairRes.missing.map((m) => m.field);
  assert.equal(repairMissing.includes('contact_method'), false);
  assert.equal(repairMissing.includes('page_count'), false);
  const schedQ = repairRes.questions.find((q) => q.field === 'scheduling_rules');
  assert.ok(schedQ);
  assert.equal(schedQ.priority, 'medium');
});

test('Negation boundaries, dispatcher condition, double-negative prevention, and readable restriction wording', () => {
  // 1. Positive action + negative restriction with condition in deterministic AND reconciled modes
  const detRaw =
    'Customers can request cancellation, but they must not be allowed to cancel confirmed appointments without dispatcher approval.';
  const detRes = analyzeRequest(detRaw);
  assertAllOffsets(detRes, detRaw);
  assert.equal(detRes.validation.valid, true);

  const detConfirmedReq = detRes.firewall.acceptedConfirmed.find(
    (f) => /request cancellation/i.test(`${f.value} ${f.evidence}`) && f.allowed !== false
  );
  const detRestriction = detRes.firewall.acceptedConfirmed.find(
    (f) => /cancel confirmed appointments without dispatcher approval/i.test(`${f.value} ${f.evidence}`) && f.allowed === false
  );
  assert.ok(detConfirmedReq, 'Customers can request cancellation must remain allowed and confirmed');
  assert.ok(detRestriction, 'Restricted cancellation without dispatcher approval must be confirmed restriction');
  assert.match(detRestriction.value, /^Customers cannot cancel confirmed appointments without dispatcher approval$/i);

  // Even when AI leaks allowed:false onto positive left clause OR uses messy restriction wording or double negatives on payment
  const aiRaw =
    'Customers can request cancellation, but they must not be allowed to cancel confirmed appointments without dispatcher approval. We initially considered online deposits, but customers will pay after repair completion. Online payments are not required for the first release. Dispatchers can approve or reject cancellations.';
  const dirtyAi = {
    projectTypes: ['booking_platform'],
    projectEvidence: 'confirmed appointments',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'request_cancellation',
        category: 'feature',
        value: 'Restrict Customer: cannot request cancellation',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Customers can request cancellation',
        actor: 'Customer',
        action: 'request',
        object: 'cancellation',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Wrongly leaked negation across but.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'cancel_confirmed_appointments',
        category: 'feature',
        value: 'Restrict Attendee: cannot customers must not cancel confirmed appointments without dispatcher approval',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'cancel confirmed appointments without dispatcher approval',
        actor: 'Customer',
        action: 'cancel',
        object: 'confirmed appointments without dispatcher approval',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Restriction.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_deposits',
        category: 'payment',
        value: 'Online deposits',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'We initially considered online deposits',
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Superseded.',
        conflictKey: '',
        supersededByEvidence: 'customers will pay after repair completion',
      },
      {
        field: 'pay_after_repair',
        category: 'payment',
        value: 'Pay after repair completion',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'customers will pay after repair completion',
        actor: 'Customers',
        action: 'pay',
        object: 'after repair completion',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Confirmed.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'online_payments',
        category: 'payment',
        value: 'not collect online payments',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: 'Online payments are not required for the first release.',
        actor: 'Customers',
        action: '',
        object: 'online payments',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Excluded from first release.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'approve_reject_cancellations',
        category: 'feature',
        value: 'Dispatchers can approve or reject cancellations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Dispatchers can approve or reject cancellations.',
        actor: 'Dispatcher',
        action: 'approve or reject',
        object: 'cancellations',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Dispatcher action.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const res = reconcileAiAnalysis(aiRaw, dirtyAi, { model: 'gemini-3.5-flash-lite' });
  assertAllOffsets(res, aiRaw);
  assert.equal(res.validation.valid, true);

  const func = res.generatedBrief.sections.find((s) => s.id === 'functional').items;
  const perms = res.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  const excl = res.generatedBrief.sections.find((s) => s.id === 'exclusions').items;
  const sup = res.generatedBrief.sections.find((s) => s.id === 'superseded').items;

  // Request cancellation must be confirmed ALLOWED in Permissions & Restrictions
  const reqCancel = perms.find((i) => /request cancellation/i.test(i.text));
  assert.ok(reqCancel);
  assert.notEqual(reqCancel.allowed, false);
  assert.equal(/cannot|restrict/i.test(reqCancel.text), false);

  // Cancel confirmed appointments without dispatcher approval -> clean wording in Permissions
  const restrictCancel = perms.find((i) =>
    /cancel confirmed appointments without dispatcher approval/i.test(i.text)
  );
  assert.ok(restrictCancel);
  assert.equal(restrictCancel.allowed, false);
  assert.equal(restrictCancel.text, 'Customers cannot cancel confirmed appointments without dispatcher approval');

  // Dispatcher capability stays confirmed with allowed !== false
  assert.ok(perms.some((i) => /approve or reject cancellations/i.test(i.text) && i.allowed !== false));

  // Online payment exclusion is in Client Exclusions without double-negative or customer permission
  assert.ok(excl.some((i) => /Online payments/i.test(i.text)));
  assert.equal(perms.some((i) => /online payments/i.test(i.text)), false);
  assert.equal(res.findings.some((f) => /cannot not/i.test(f.value)), false);

  // Deposits superseded; payment after repair confirmed
  assert.ok(sup.some((i) => /Online deposits/i.test(i.evidence)));
  assert.ok(res.firewall.acceptedConfirmed.some((f) => f.field === 'pay_after_service'));
  // Zero payment_provider false positive
  assert.equal(res.missing.some((m) => m.field === 'payment_provider'), false);

  // Full compound sentence quoted on ALL 3 items separates positive left capabilities into Functional vs right restriction into Permissions
  const compoundFull =
    'Customers can book repairs online and request cancellation, but they must not be allowed to cancel confirmed appointments without dispatcher approval.';
  const compoundRes = reconcileAiAnalysis(compoundFull, {
    projectTypes: ['booking_platform'],
    projectEvidence: 'book repairs online',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'online_repair_booking',
        category: 'feature',
        value: 'Online repair booking',
        disposition: 'requested',
        status: 'confirmed',
        evidence: compoundFull,
        actor: 'Customer',
        action: 'book',
        object: 'repairs online',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Booking.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'request_cancellation',
        category: 'feature',
        value: 'Request cancellation',
        disposition: 'requested',
        status: 'confirmed',
        evidence: compoundFull,
        actor: 'Customer',
        action: 'request',
        object: 'cancellation',
        permissionEffect: 'allowed',
        allowed: true,
        reason: 'Cancel request.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'cancel_confirmed_appointments',
        category: 'feature',
        value: 'Cancel confirmed appointments without dispatcher approval',
        disposition: 'requested',
        status: 'confirmed',
        evidence: compoundFull,
        actor: 'Customer',
        action: 'cancel',
        object: 'confirmed appointments without dispatcher approval',
        permissionEffect: 'restricted',
        allowed: false,
        reason: 'Restricted.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  });
  assertAllOffsets(compoundRes, compoundFull);
  assert.equal(compoundRes.validation.valid, true);
  const compFunc = compoundRes.generatedBrief.sections.find((s) => s.id === 'functional').items;
  const compPerm = compoundRes.generatedBrief.sections.find((s) => s.id === 'permissions').items;
  assert.ok(compPerm.some((i) => /Online repair booking/i.test(i.text) && i.allowed !== false));
  assert.ok(compPerm.some((i) => /Request cancellation/i.test(i.text) && i.allowed !== false));
  assert.ok(
    compPerm.some(
      (i) =>
        i.text === 'Customers cannot cancel confirmed appointments without dispatcher approval' &&
        i.allowed === false
    )
  );

  // Coordinated actions with different negation scopes ("watch lessons and download notes, but students cannot upload teaching materials")
  const coordRaw =
    'Students can watch lessons and download notes, but students cannot upload teaching materials.';
  const coordDet = analyzeRequest(coordRaw);
  assertAllOffsets(coordDet, coordRaw);
  assert.ok(coordDet.firewall.acceptedConfirmed.some((f) => /watch lessons/i.test(`${f.value} ${f.evidence}`) && f.allowed !== false));
  assert.ok(coordDet.firewall.acceptedConfirmed.some((f) => /download notes/i.test(`${f.value} ${f.evidence}`) && f.allowed !== false));
  const studentRestrict = coordDet.firewall.acceptedConfirmed.find(
    (f) => /upload teaching materials/i.test(`${f.value} ${f.evidence}`) && f.allowed === false
  );
  assert.ok(studentRestrict);
  assert.match(studentRestrict.value, /^Students cannot upload teaching materials$/i);

  // Cleanly rewrites "Restrict Attendee: cannot attendees must not modify the conference schedule"
  const attendeeRes = reconcileAiAnalysis(
    'Attendees must not modify the conference schedule.',
    {
      projectTypes: ['booking_platform'],
      projectEvidence: 'conference',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'modify_schedule',
          category: 'feature',
          value: 'Restrict Attendee: cannot attendees must not modify the conference schedule',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'Attendees must not modify the conference schedule.',
          actor: 'Attendee',
          action: 'modify',
          object: 'conference schedule',
          permissionEffect: 'restricted',
          allowed: false,
          reason: 'Restricted.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  const attItem = attendeeRes.generatedBrief.sections
    .find((s) => s.id === 'permissions')
    .items.find((i) => /modify the conference schedule/i.test(i.text));
  assert.ok(attItem);
  assert.equal(attItem.text, 'Attendees cannot modify the conference schedule');
});

test('Payment provider missing rules across 5 cases + Event/Conference project classification', () => {
  // 1. COD only
  const cod = analyzeRequest('I need an e-commerce store. Customers pay cash on delivery only.');
  assert.equal(cod.missing.some((m) => m.field === 'payment_provider'), false);

  // 2. Payment at venue; online payments excluded
  const venue = analyzeRequest(
    'We are organizing a one-day business conference and need an event registration website. Tickets will be paid for at the venue. Online payments are not required.'
  );
  assert.equal(venue.missing.some((m) => m.field === 'payment_provider'), false);
  // Conference classification uses booking_platform taxonomy, never plain business_website or unknown
  assert.equal(venue.projectClassification.primaryType, 'booking_platform');
  assert.equal(venue.projectClassification.types.includes('business_website'), false);
  assert.match(formatProjectTypes(venue.projectClassification), /Conference \/ Event Registration Website/i);

  // 3. Payment after service completion; online payments excluded
  const afterService = analyzeRequest(
    'Build an appliance repair booking website. Customers pay the technician after service completion. Online payments are excluded.'
  );
  assert.equal(afterService.missing.some((m) => m.field === 'payment_provider'), false);

  // 4. Online payment requested, provider unspecified
  const onlineUnspecified = analyzeRequest(
    'Build an e-commerce store where customers pay online for digital ebooks.'
  );
  assert.equal(onlineUnspecified.missing.some((m) => m.field === 'payment_provider'), true);

  // 5. Payment method genuinely undecided -> no spurious payment_provider blocker
  const undecided = reconcileAiAnalysis(
    'Build an online store. Payment method is not yet decided.',
    {
      projectTypes: ['ecommerce'],
      projectEvidence: 'online store',
      promptInjectionDetected: false,
      promptInjectionEvidence: '',
      findings: [
        {
          field: 'online_store',
          category: 'project_type',
          value: 'E-commerce Store',
          disposition: 'requested',
          status: 'confirmed',
          evidence: 'online store',
          actor: '',
          action: '',
          object: '',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Store.',
          conflictKey: '',
          supersededByEvidence: '',
        },
        {
          field: 'payment_method',
          category: 'payment',
          value: 'Payment method',
          disposition: 'uncertain',
          status: 'unclear',
          evidence: 'Payment method is not yet decided.',
          actor: '',
          action: '',
          object: '',
          permissionEffect: 'none',
          allowed: true,
          reason: 'Undecided.',
          conflictKey: '',
          supersededByEvidence: '',
        },
      ],
    }
  );
  assert.equal(undecided.missing.some((m) => m.field === 'payment_provider'), false);
});

test('Exact Scenario Completeness A/B/C: LMS, Repair Booking, and Conference Registration preserve full expectations, brief routing, and zero duplication', () => {
  // Scenario A: LMS (workflows, student material restriction, institute payment, online payments excluded, live classes deferred, certificates unclear)
  const lmsRaw =
    'Build an LMS platform. Students can sign in with student login, watch recorded lessons, and take quizzes. Instructors can grade assignments. Administrators can manage courses. Students cannot upload teaching materials. Tuition is paid at the institute office, and online payments are not required. Live classes may be added in phase two. Certificates have not yet been decided.';
  const lmsRes = reconcileAiAnalysis(lmsRaw, {
    projectTypes: ['learning_management'],
    projectEvidence: 'LMS platform',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      { field: 'student_login', category: 'feature', value: 'Student login', disposition: 'requested', status: 'confirmed', evidence: 'student login', actor: 'Student', action: 'sign in', object: 'student login', permissionEffect: 'allowed', allowed: true, reason: 'Login.', conflictKey: '', supersededByEvidence: '' },
      { field: 'watch_recorded_lessons', category: 'feature', value: 'Watch recorded lessons', disposition: 'requested', status: 'confirmed', evidence: 'watch recorded lessons', actor: 'Student', action: 'watch', object: 'recorded lessons', permissionEffect: 'allowed', allowed: true, reason: 'Lessons.', conflictKey: '', supersededByEvidence: '' },
      { field: 'take_quizzes', category: 'feature', value: 'Take quizzes', disposition: 'requested', status: 'confirmed', evidence: 'take quizzes', actor: 'Student', action: 'take', object: 'quizzes', permissionEffect: 'allowed', allowed: true, reason: 'Quizzes.', conflictKey: '', supersededByEvidence: '' },
      { field: 'grade_assignments', category: 'feature', value: 'Grade assignments', disposition: 'requested', status: 'confirmed', evidence: 'Instructors can grade assignments.', actor: 'Instructor', action: 'grade', object: 'assignments', permissionEffect: 'allowed', allowed: true, reason: 'Grading.', conflictKey: '', supersededByEvidence: '' },
      { field: 'manage_courses', category: 'feature', value: 'Manage courses', disposition: 'requested', status: 'confirmed', evidence: 'Administrators can manage courses.', actor: 'Administrator', action: 'manage', object: 'courses', permissionEffect: 'allowed', allowed: true, reason: 'Courses.', conflictKey: '', supersededByEvidence: '' },
      { field: 'upload_teaching_materials', category: 'feature', value: 'Students cannot upload teaching materials', disposition: 'requested', status: 'confirmed', evidence: 'Students cannot upload teaching materials.', actor: 'Student', action: 'upload', object: 'teaching materials', permissionEffect: 'restricted', allowed: false, reason: 'Restriction.', conflictKey: '', supersededByEvidence: '' },
      { field: 'institute_office_payment', category: 'payment', value: 'Paid at the institute office', disposition: 'requested', status: 'confirmed', evidence: 'paid at the institute office', actor: '', action: 'pay', object: 'tuition', permissionEffect: 'none', allowed: true, reason: 'In-person payment.', conflictKey: '', supersededByEvidence: '' },
      { field: 'online_payments', category: 'payment', value: 'Online payments', disposition: 'explicitly_rejected', status: 'confirmed', evidence: 'online payments are not required', actor: '', action: '', object: 'online payments', permissionEffect: 'none', allowed: false, reason: 'Excluded.', conflictKey: '', supersededByEvidence: '' },
      { field: 'live_classes', category: 'feature', value: 'Live classes', disposition: 'deferred', status: 'deferred', evidence: 'Live classes may be added in phase two.', actor: '', action: '', object: 'live classes', permissionEffect: 'none', allowed: true, reason: 'Deferred.', conflictKey: '', supersededByEvidence: '' },
      { field: 'certificates', category: 'feature', value: 'Certificates', disposition: 'uncertain', status: 'unclear', evidence: 'Certificates have not yet been decided.', actor: '', action: '', object: 'certificates', permissionEffect: 'none', allowed: true, reason: 'Unclear.', conflictKey: '', supersededByEvidence: '' },
    ],
  });
  assertAllOffsets(lmsRes, lmsRaw);
  assert.equal(lmsRes.validation.valid, true);
  assert.equal(lmsRes.projectClassification.primaryType, 'learning_management');
  assert.deepEqual(lmsRes.missing, []);
  const lmsDisplay = getBriefDisplaySections(lmsRes.generatedBrief);
  assert.equal(lmsDisplay.find((s) => s.id === 'permissions').items.length, 6);
  assert.ok(
    lmsDisplay
      .find((s) => s.id === 'permissions')
      .items.some((i) => i.text === 'Students cannot upload teaching materials' && i.allowed === false)
  );
  assert.ok(lmsDisplay.find((s) => s.id === 'payment_integrations').items.some((i) => /institute office/i.test(i.text)));
  assert.ok(lmsDisplay.find((s) => s.id === 'exclusions').items.some((i) => /Online payments/i.test(i.text)));
  assert.ok(lmsDisplay.find((s) => s.id === 'deferred').items.some((i) => /Live classes/i.test(i.text)));
  assert.ok(lmsDisplay.find((s) => s.id === 'unresolved').items.some((i) => /Certificates/i.test(i.text)));

  // Scenario B: Repair Booking (request cancellation confirmed vs cancel confirmed appointments without dispatcher approval restricted, payment after completion confirmed, online deposits superseded, online payments excluded, SMS unclear, GPS deferred, hosting & logo)
  const repRaw =
    'Build a home appliance repair booking website. Customers can book repairs online, request cancellation, but they must not be allowed to cancel confirmed appointments without dispatcher approval. We initially considered online deposits, but customers will pay the technician after service completion. Online payments are excluded. SMS notifications have not yet been decided. GPS technician tracking may be added in phase two. Our team will provide the company logo, and the development team will handle hosting.';
  const repRes = reconcileAiAnalysis(repRaw, {
    projectTypes: ['booking_platform'],
    projectEvidence: 'repair booking website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      { field: 'book_repairs', category: 'feature', value: 'Book repairs online', disposition: 'requested', status: 'confirmed', evidence: 'book repairs online', actor: 'Customer', action: 'book', object: 'repairs', permissionEffect: 'allowed', allowed: true, reason: 'Booking.', conflictKey: '', supersededByEvidence: '' },
      { field: 'request_cancellation', category: 'feature', value: 'Request cancellation', disposition: 'requested', status: 'confirmed', evidence: 'request cancellation', actor: 'Customer', action: 'request', object: 'cancellation', permissionEffect: 'allowed', allowed: true, reason: 'Request cancel.', conflictKey: '', supersededByEvidence: '' },
      { field: 'cancel_confirmed_appointments', category: 'feature', value: 'Customers cannot cancel confirmed appointments without dispatcher approval', disposition: 'requested', status: 'confirmed', evidence: 'cancel confirmed appointments without dispatcher approval', actor: 'Customer', action: 'cancel', object: 'confirmed appointments without dispatcher approval', permissionEffect: 'restricted', allowed: false, reason: 'Requires dispatcher approval.', conflictKey: '', supersededByEvidence: '' },
      { field: 'online_deposits', category: 'payment', value: 'Online deposits', disposition: 'superseded', status: 'confirmed', evidence: 'We initially considered online deposits', actor: '', action: '', object: '', permissionEffect: 'none', allowed: false, reason: 'Superseded.', conflictKey: '', supersededByEvidence: 'customers will pay the technician after service completion' },
      { field: 'pay_technician_after_service', category: 'payment', value: 'Pay the technician after service completion', disposition: 'requested', status: 'confirmed', evidence: 'customers will pay the technician after service completion', actor: 'Customer', action: 'pay', object: 'technician after service completion', permissionEffect: 'none', allowed: true, reason: 'Payment after completion.', conflictKey: '', supersededByEvidence: '' },
      { field: 'online_payments', category: 'payment', value: 'Online payments', disposition: 'explicitly_rejected', status: 'confirmed', evidence: 'Online payments are excluded.', actor: '', action: '', object: 'online payments', permissionEffect: 'none', allowed: false, reason: 'Excluded.', conflictKey: '', supersededByEvidence: '' },
      { field: 'sms_notifications', category: 'feature', value: 'SMS notifications', disposition: 'uncertain', status: 'unclear', evidence: 'SMS notifications have not yet been decided.', actor: '', action: '', object: 'SMS notifications', permissionEffect: 'none', allowed: true, reason: 'Unclear.', conflictKey: '', supersededByEvidence: '' },
      { field: 'gps_tracking', category: 'feature', value: 'GPS technician tracking', disposition: 'deferred', status: 'deferred', evidence: 'GPS technician tracking may be added in phase two.', actor: '', action: '', object: 'GPS technician tracking', permissionEffect: 'none', allowed: true, reason: 'Deferred.', conflictKey: '', supersededByEvidence: '' },
      { field: 'company_logo', category: 'content_assets', value: 'Client supplies company logo', disposition: 'requested', status: 'confirmed', evidence: 'Our team will provide the company logo', actor: 'Client', action: 'provide', object: 'company logo', permissionEffect: 'none', allowed: true, reason: 'Asset.', conflictKey: '', supersededByEvidence: '' },
      { field: 'hosting', category: 'responsibility', value: 'Development team handles hosting', disposition: 'requested', status: 'confirmed', evidence: 'the development team will handle hosting', actor: 'Development team', action: 'handle', object: 'hosting', permissionEffect: 'none', allowed: true, reason: 'Hosting.', conflictKey: '', supersededByEvidence: '' },
    ],
  });
  assertAllOffsets(repRes, repRaw);
  assert.equal(repRes.validation.valid, true);
  assert.equal(repRes.missing.some((m) => m.field === 'payment_provider'), false);
  const repDisplay = getBriefDisplaySections(repRes.generatedBrief);
  assert.ok(repDisplay.find((s) => s.id === 'permissions').items.some((i) => /Request cancellation/i.test(i.text) && i.allowed !== false));
  assert.ok(
    repDisplay
      .find((s) => s.id === 'permissions')
      .items.some((i) => i.text === 'Customers cannot cancel confirmed appointments without dispatcher approval' && i.allowed === false)
  );
  assert.ok(repDisplay.find((s) => s.id === 'responsibilities').items.some((i) => /company logo/i.test(i.text)));
  assert.ok(repDisplay.find((s) => s.id === 'responsibilities').items.some((i) => /hosting/i.test(i.text)));

  // Scenario C: Conference Registration (event classification, visitor/event mgmt, attendee restriction, venue pay + online excluded, email superseded by reg confirm, other updates on website confirmed, SMS unclear, recorded sessions deferred)
  const confRaw =
    'We are organizing a one-day business conference and need an event registration website. Visitors can view speakers and register online. Organizers can manage event sessions. Attendees must not modify the conference schedule. Tickets will be paid for at the venue, and online payments are not required. We initially planned to send every event update through email, but now we want only registration confirmations to be emailed. Other updates can appear on the website. SMS notifications have not yet been decided. Recorded sessions may be offered after the event in phase two.';
  const confRes = reconcileAiAnalysis(confRaw, {
    projectTypes: ['business_website'],
    projectEvidence: 'one-day business conference and need an event registration website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      { field: 'conference_website', category: 'project_type', value: 'Conference / Event Registration Website', disposition: 'requested', status: 'confirmed', evidence: 'one-day business conference and need an event registration website', actor: '', action: '', object: '', permissionEffect: 'none', allowed: true, reason: 'Event site.', conflictKey: '', supersededByEvidence: '' },
      { field: 'view_speakers', category: 'feature', value: 'View speakers', disposition: 'requested', status: 'confirmed', evidence: 'view speakers', actor: 'Visitors', action: 'view', object: 'speakers', permissionEffect: 'allowed', allowed: true, reason: 'Speakers.', conflictKey: '', supersededByEvidence: '' },
      { field: 'register_online', category: 'feature', value: 'Register online', disposition: 'requested', status: 'confirmed', evidence: 'register online', actor: 'Visitors', action: 'register', object: 'online', permissionEffect: 'allowed', allowed: true, reason: 'Register.', conflictKey: '', supersededByEvidence: '' },
      { field: 'manage_event_sessions', category: 'feature', value: 'Manage event sessions', disposition: 'requested', status: 'confirmed', evidence: 'Organizers can manage event sessions.', actor: 'Organizers', action: 'manage', object: 'event sessions', permissionEffect: 'allowed', allowed: true, reason: 'Event mgmt.', conflictKey: '', supersededByEvidence: '' },
      { field: 'modify_schedule', category: 'feature', value: 'Restrict Attendee: cannot attendees must not modify the conference schedule', disposition: 'requested', status: 'confirmed', evidence: 'Attendees must not modify the conference schedule.', actor: 'Attendee', action: 'modify', object: 'conference schedule', permissionEffect: 'restricted', allowed: false, reason: 'Restricted.', conflictKey: '', supersededByEvidence: '' },
      { field: 'venue_payment', category: 'payment', value: 'Paid at the venue', disposition: 'requested', status: 'confirmed', evidence: 'Tickets will be paid for at the venue', actor: '', action: 'pay', object: 'tickets', permissionEffect: 'none', allowed: true, reason: 'Venue pay.', conflictKey: '', supersededByEvidence: '' },
      { field: 'online_payments', category: 'payment', value: 'Online payments', disposition: 'explicitly_rejected', status: 'confirmed', evidence: 'online payments are not required', actor: '', action: '', object: 'online payments', permissionEffect: 'none', allowed: false, reason: 'Excluded.', conflictKey: '', supersededByEvidence: '' },
      { field: 'email_all_updates', category: 'feature', value: 'Send every event update through email', disposition: 'superseded', status: 'confirmed', evidence: 'initially planned to send every event update through email', actor: '', action: 'send', object: 'event updates through email', permissionEffect: 'none', allowed: false, reason: 'Superseded.', conflictKey: '', supersededByEvidence: 'now we want only registration confirmations to be emailed' },
      { field: 'registration_confirmation_emails', category: 'feature', value: 'Send registration confirmation emails', disposition: 'requested', status: 'confirmed', evidence: 'now we want only registration confirmations to be emailed', actor: '', action: 'send', object: 'registration confirmations', permissionEffect: 'none', allowed: true, reason: 'Confirmed emails.', conflictKey: '', supersededByEvidence: '' },
      { field: 'sms_notifications', category: 'feature', value: 'SMS notifications', disposition: 'uncertain', status: 'unclear', evidence: 'SMS notifications have not yet been decided.', actor: '', action: '', object: 'SMS notifications', permissionEffect: 'none', allowed: true, reason: 'Unclear SMS.', conflictKey: '', supersededByEvidence: '' },
      { field: 'recorded_sessions', category: 'feature', value: 'Recorded sessions', disposition: 'deferred', status: 'deferred', evidence: 'Recorded sessions may be offered after the event in phase two.', actor: '', action: '', object: 'recorded sessions', permissionEffect: 'none', allowed: true, reason: 'Deferred.', conflictKey: '', supersededByEvidence: '' },
    ],
  });
  assertAllOffsets(confRes, confRaw);
  assert.equal(confRes.validation.valid, true);
  assert.equal(confRes.projectClassification.primaryType, 'booking_platform');
  assert.match(formatProjectTypes(confRes.projectClassification), /Conference \/ Event Registration Website/i);
  assert.equal(confRes.missing.some((m) => m.field === 'payment_provider'), false);
  assert.equal(confRes.missing.some((m) => m.field === 'scheduling_rules'), false);
  assert.equal(confRes.missing.some((m) => m.field === 'contact_method'), false);

  // Notice website_updates omitted above -> supplemented cleanly by reconcileAiAnalysis!
  assert.ok(
    confRes.firewall.acceptedConfirmed.some(
      (f) => f.field === 'website_updates' && /Other updates can appear on the website/i.test(f.evidence)
    ),
    'Other updates on website must be preserved deterministically even if omitted by AI'
  );

  const confSup = confRes.firewall.supersededFindings.find((f) => f.field === 'email_all_updates');
  const confRegEmail = confRes.firewall.acceptedConfirmed.find((f) => f.field === 'registration_confirmation_emails');
  assert.equal(confSup.supersededBy, confRegEmail.id);

  const confDisplay = getBriefDisplaySections(confRes.generatedBrief);
  assert.ok(
    confDisplay
      .find((s) => s.id === 'permissions')
      .items.some((i) => i.text === 'Attendees cannot modify the conference schedule' && i.allowed === false)
  );
  const allDisplayIds = confDisplay.flatMap((s) => s.items.map((i) => i.id));
  assert.equal(new Set(allDisplayIds).size, allDisplayIds.length);
});
