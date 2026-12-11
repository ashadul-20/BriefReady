import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { formatFullBriefText } from '../src/utils/briefAdapter.js';

function assertStrictOffsets(rawRequest, res) {
  for (const f of res.findings) {
    assert.equal(
      rawRequest.slice(f.start, f.end),
      f.evidence,
      `Offset mismatch for finding ${f.id} (${f.field})`
    );
    if (Array.isArray(f.evidenceReferences)) {
      for (const ref of f.evidenceReferences) {
        assert.equal(
          rawRequest.slice(ref.start, ref.end),
          ref.evidence,
          `Offset mismatch for finding ${f.id} evidenceReference`
        );
      }
    }
  }
  assert.equal(res.validation.valid, true);
}

test('Regression 1 — Learning Management Platform: student/teacher permissions, coordinated exclusions, future deferral, approximate INR budget, and domain vs user registration separation', () => {
  const raw =
    'We need a learning management platform. Students can enrol in courses, watch recorded lessons, download study materials, and take online quizzes. Teachers can upload lessons and monitor student progress. Maybe we can introduce certificate generation in the future. We do not need video calling, recorded lessons or a subscription system. Budget is approximately ₹3,00,000, including domain registration but excluding hosting.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['learning_management']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'course_enrolment' && f.actor === 'student'));
  assert.ok(confirmed.some((f) => f.field === 'study_materials' && f.actor === 'student'));
  assert.ok(confirmed.some((f) => f.field === 'online_quizzes' && f.actor === 'student'));
  assert.ok(confirmed.some((f) => f.field === 'lesson_upload' && f.actor === 'teacher'));
  assert.ok(confirmed.some((f) => f.field === 'progress_tracking' && f.actor === 'teacher'));

  // Approximate budget & domain inclusion / hosting exclusion handled cleanly
  assert.ok(confirmed.some((f) => f.field === 'budget_amount' && f.evidence === 'approximately ₹3,00,000'));
  assert.ok(confirmed.some((f) => f.field === 'budget_scope_inclusion' && f.evidence === 'including domain registration'));
  assert.ok(confirmed.some((f) => f.field === 'budget_scope_exclusion' && f.evidence === 'excluding hosting'));

  // Domain registration must NOT trigger user account registration
  assert.equal(
    res.findings.some((f) => f.field === 'account_creation'),
    false
  );

  // Deferred future capability stays deferred, never confirmed or rejected
  assert.ok(
    res.firewall.deferredFindings.some(
      (f) => f.field === 'certificate_generation' && f.status === 'deferred'
    )
  );

  // Coordinated exclusion list items each rejected independently
  const rejectedFields = res.firewall.rejectedFindings.map((f) => f.field);
  assert.ok(rejectedFields.includes('video_calls'));
  assert.ok(rejectedFields.includes('recorded_lessons'));
  assert.ok(rejectedFields.includes('subscriptions'));

  // Student + teacher permissions suppress redundant roles_permissions missing item
  assert.equal(
    res.missing.some((m) => m.field === 'roles_permissions'),
    false
  );
});

test('Regression 2 — Project Management Application: RBAC actor prohibitions vs admin permissions, coordinated exclusions, and INR budget range without conflict', () => {
  const raw =
    'Build a project management application. Team members can create tasks and assign them to colleagues. Users can set due dates and add comments. Regular team members must not be allowed to delete projects or invite new users. Only administrators can manage user accounts and delete projects. We do not need in-app chat or video calls. Budget is between ₹5,00,000 and ₹6,00,000, excluding ongoing maintenance.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['project_management']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'task_creation' && f.actor === 'team_member'));
  assert.ok(confirmed.some((f) => f.field === 'task_assignment' && f.actor === 'team_member'));
  assert.ok(confirmed.some((f) => f.field === 'due_dates'));
  assert.ok(confirmed.some((f) => f.field === 'comments'));

  // Regular team member prohibitions AND admin permissions coexist as confirmed without false conflict
  assert.ok(
    confirmed.some(
      (f) =>
        f.field === 'role_permission_restriction' &&
        f.actor === 'team_member' &&
        f.permissionTarget === 'project_deletion'
    )
  );
  assert.ok(
    confirmed.some(
      (f) =>
        f.field === 'role_permission_restriction' &&
        f.actor === 'team_member' &&
        f.permissionTarget === 'user_invitation'
    )
  );
  assert.ok(confirmed.some((f) => f.field === 'user_account_management' && f.actor === 'admin'));
  assert.ok(confirmed.some((f) => f.field === 'project_deletion' && f.actor === 'admin'));

  // Range "between ₹5,00,000 and ₹6,00,000" is a single confirmed range, not conflicting budgets
  assert.ok(
    confirmed.some(
      (f) =>
        f.field === 'budget_range' &&
        f.evidence === 'between ₹5,00,000 and ₹6,00,000'
    )
  );
  assert.ok(
    confirmed.some(
      (f) => f.field === 'budget_scope_exclusion' && f.evidence === 'excluding ongoing maintenance'
    )
  );

  const rejectedFields = res.firewall.rejectedFindings.map((f) => f.field);
  assert.ok(rejectedFields.includes('in_app_chat'));
  assert.ok(rejectedFields.includes('video_calls'));

  assert.equal(res.missing.some((m) => m.field === 'roles_permissions'), false);
  assert.equal(res.missing.some((m) => m.field === 'core_workflows'), false);
  assert.deepEqual(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review'),
    []
  );
});

test('Regression 3 — E-commerce Store: distinctions (wishlist, personalization, stock vs orders, Razorpay + COD), charge exclusions, geographic deferral, and flexible INR budget', () => {
  const raw =
    'I need an online store. Customers can browse products by category, filter by size and colour, add items to a wishlist, and enter custom text for personalized products. Administrators can manage stock and process orders. Customers can pay via Razorpay and Cash on Delivery. Payment gateway charges excluded. We may consider selling internationally next year, but initially only within India. Budget ₹2,50,000, but there may be flexibility depending on final scope.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['ecommerce']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'product_browsing'));
  assert.ok(confirmed.some((f) => f.field === 'size_filtering'));
  assert.ok(confirmed.some((f) => f.field === 'colour_filtering'));
  assert.ok(confirmed.some((f) => f.field === 'wishlist'));
  assert.ok(confirmed.some((f) => f.field === 'product_personalization'));
  assert.ok(confirmed.some((f) => f.field === 'inventory_management' && f.actor === 'admin'));
  assert.ok(confirmed.some((f) => f.field === 'order_management' && f.actor === 'admin'));

  // Razorpay AND Cash on Delivery both confirmed without rejecting each other
  assert.ok(confirmed.some((f) => f.field === 'online_payment'));
  assert.ok(confirmed.some((f) => f.field === 'payment_provider' && f.value === 'Razorpay'));
  assert.ok(confirmed.some((f) => f.field === 'payment_method' && f.value === 'Cash on Delivery'));

  // "Payment gateway charges excluded" stays in budget exclusions, does NOT reject gateway integration
  assert.ok(confirmed.some((f) => f.field === 'budget_exclusion'));
  assert.equal(
    res.firewall.rejectedFindings.some((f) => f.field === 'payment_gateway' || f.field === 'online_payment'),
    false
  );

  // Geographic scope: India confirmed, international selling deferred
  assert.ok(confirmed.some((f) => f.field === 'geographic_scope' && f.value.includes('India')));
  assert.ok(
    res.firewall.deferredFindings.some(
      (f) => f.field === 'international_selling' && f.status === 'deferred'
    )
  );

  // Budget flexibility unclear rather than rejected or conflicting with ₹2,50,000
  assert.ok(confirmed.some((f) => f.field === 'budget_amount' && f.evidence === '₹2,50,000'));
  assert.ok(
    res.findings.some(
      (f) => f.field === 'budget_constraint' && f.status === 'unclear'
    )
  );

  // Explicit "manage stock" suppresses missing inventory_management
  assert.equal(
    res.missing.some((m) => m.field === 'inventory_management'),
    false
  );
  assert.deepEqual(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review'),
    []
  );
});

test('Regression 4 — Healthcare / Hospital Website: department directory, appointment form, medical report downloads, and isolated exclusions without rejecting appointments', () => {
  const raw =
    'We need a healthcare website for a hospital. Patients can view doctors by department, request appointments through a form, and download medical reports. We do not need online payments, live consultations or ambulance booking.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['healthcare_website']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'doctor_directory' && f.actor === 'patient'));
  assert.ok(confirmed.some((f) => f.field === 'appointment_requests' && f.actor === 'patient'));
  assert.ok(confirmed.some((f) => f.field === 'medical_reports' && f.actor === 'patient'));

  const rejectedFields = res.firewall.rejectedFindings.map((f) => f.field);
  assert.ok(rejectedFields.includes('online_payment'));
  assert.ok(rejectedFields.includes('live_consultations'));
  assert.ok(rejectedFields.includes('ambulance_booking'));
  assert.equal(rejectedFields.includes('booking'), false);
  assert.equal(rejectedFields.includes('appointment_requests'), false);

  assert.deepEqual(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review'),
    []
  );
});

test('Regression 5 — Food Delivery Application: restaurant & delivery partner roles, coordinated COD/table-reservation exclusions, and deferred iOS target', () => {
  const raw =
    'Build a food delivery application. Restaurant owners can manage menus, prices and availability. Delivery partners can receive assigned orders and update delivery status. We do not need cash-on-delivery or table reservations. iOS can be considered in a future phase.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['food_delivery']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'menus_management' && f.actor === 'restaurant_owner'));
  assert.ok(confirmed.some((f) => f.field === 'prices_management' && f.actor === 'restaurant_owner'));
  assert.ok(confirmed.some((f) => f.field === 'availability_management' && f.actor === 'restaurant_owner'));
  assert.ok(confirmed.some((f) => f.field === 'assigned_orders' && f.actor === 'delivery_partner'));
  assert.ok(confirmed.some((f) => f.field === 'delivery_status_updates' && f.actor === 'delivery_partner'));

  assert.ok(
    res.firewall.rejectedFindings.some((f) => f.field === 'payment_method' && f.value === 'Cash on Delivery')
  );
  assert.ok(
    res.firewall.rejectedFindings.some((f) => f.field === 'table_reservations')
  );
  assert.ok(
    res.firewall.deferredFindings.some(
      (f) => f.category === 'technology' && f.value === 'iOS' && f.status === 'deferred'
    )
  );

  // Roles explicitly described -> roles_permissions not missing; deferred iOS leaves current target platforms missing
  assert.equal(res.missing.some((m) => m.field === 'roles_permissions'), false);
  assert.ok(res.missing.some((m) => m.field === 'target_platforms'));
  assert.deepEqual(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review'),
    []
  );
});

test('Regression 6 — Portfolio Website: designer private admin CRUD keeps portfolio confirmed, preserves full evidence, excludes blog/newsletter/login, and defers testimonials', () => {
  const raw =
    'I need a portfolio website. The designer should have a private admin area to add, edit and remove portfolio projects. We do not want a blog, newsletter or customer login system. We might add client testimonials in the future.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['portfolio']);
  assert.equal(res.projectClassification.status, 'confirmed');

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'private_admin_area' && f.actor === 'designer'));
  assert.ok(confirmed.some((f) => f.field === 'portfolio_project_creation' && f.actor === 'designer'));
  assert.ok(confirmed.some((f) => f.field === 'portfolio_project_editing' && f.actor === 'designer'));
  assert.ok(confirmed.some((f) => f.field === 'portfolio_project_removal' && f.actor === 'designer'));

  // Rejected items kept out of confirmed and never reject portfolio website
  const rejectedFields = res.firewall.rejectedFindings.map((f) => f.field);
  assert.ok(rejectedFields.includes('blog'));
  assert.ok(rejectedFields.includes('newsletter'));
  assert.ok(rejectedFields.includes('user_authentication'));
  assert.equal(rejectedFields.includes('project_type'), false);

  // Testimonials deferred
  assert.ok(
    res.firewall.deferredFindings.some(
      (f) => f.field === 'testimonials' && f.status === 'deferred'
    )
  );

  assert.deepEqual(
    res.firewall.blockedFindings.filter((f) => f.status === 'needs_review'),
    []
  );
});

test('Regression 7 — Tutor Marketplace: tutor/admin workflows satisfy roles & core workflows while deferring online classes and capturing budget inclusions', () => {
  const raw =
    'We need a tutor marketplace. Tutors can create profiles and set availability. Administrators can verify tutor profiles and manage reported profiles. Online classes may be introduced later. Including development and initial hosting.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  assert.deepEqual(res.projectClassification.types, ['marketplace']);

  const confirmed = res.firewall.acceptedConfirmed;
  assert.ok(confirmed.some((f) => f.field === 'profile_creation' && f.actor === 'tutor'));
  assert.ok(confirmed.some((f) => f.field === 'availability_scheduling' && f.actor === 'tutor'));
  assert.ok(confirmed.some((f) => f.field === 'tutor_verification' && f.actor === 'admin'));
  assert.ok(confirmed.some((f) => f.field === 'reported_profile_management' && f.actor === 'admin'));
  assert.ok(
    confirmed.some(
      (f) => f.field === 'budget_scope_inclusion' && f.evidence === 'Including development and initial hosting'
    )
  );

  assert.ok(
    res.firewall.deferredFindings.some(
      (f) => f.field === 'online_classes' && f.status === 'deferred'
    )
  );

  // Roles/permissions, user auth (profiles), and core workflows satisfied
  assert.equal(res.missing.some((m) => m.field === 'roles_permissions'), false);
  assert.equal(res.missing.some((m) => m.field === 'core_workflows'), false);

  // Deferred section present in brief
  const deferredSection = res.generatedBrief.sections.find((s) => s.id === 'deferred');
  assert.ok(deferredSection.items.some((i) => i.field === 'online_classes'));
  const exported = formatFullBriefText(res.generatedBrief);
  assert.ok(exported.includes('## Deferred / Future-Phase Requirements'));
});

test('Evidence completeness: admin CRUD actions retain full predicate evidence rather than single words like "add"', () => {
  const raw = 'The admin team needs to add and edit products.';
  const res = analyzeRequest(raw);

  assertStrictOffsets(raw, res);
  const creation = res.firewall.acceptedConfirmed.find((f) => f.field === 'product_creation');
  const editing = res.firewall.acceptedConfirmed.find((f) => f.field === 'product_editing');
  assert.ok(creation);
  assert.ok(editing);
  assert.notEqual(creation.evidence.trim().toLowerCase(), 'add');
  assert.notEqual(editing.evidence.trim().toLowerCase(), 'edit');
  assert.ok(creation.evidence.includes('add and edit products'));
  assert.ok(editing.evidence.includes('add and edit products'));
});
