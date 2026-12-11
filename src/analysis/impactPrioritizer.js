/**
 * Fixed deterministic impact weights across BriefReady's eight priority dimensions.
 * Weights are intentionally static and never adjusted dynamically.
 */
export const IMPACT_WEIGHTS = Object.freeze({
  payment: 95,
  core_functionality: 88,
  external_dependencies: 84,
  security_roles: 82,
  scope_deliverables: 80,
  deadline_scheduling: 70,
  optional_scope: 60,
  content_responsibilities: 58,
  visual_preferences: 35,
});

export const PRIORITY_THRESHOLDS = Object.freeze({
  HIGH: 80,
  MEDIUM: 50,
});

const FIELD_TO_IMPACT_CATEGORY = Object.freeze({
  // Payment & financial dependencies
  payment_provider: 'payment',
  payment_method: 'payment',
  payment_acceptance: 'payment',
  budget_amount: 'payment',
  budget_range: 'payment',
  budget_constraint: 'payment',

  // Core functionality
  project_type: 'core_functionality',
  product_nature: 'core_functionality',
  product_catalog: 'optional_scope',
  product_browsing: 'core_functionality',
  purchase_order_placement: 'core_functionality',
  checkout_payment: 'core_functionality',
  checkout: 'core_functionality',
  online_payment: 'core_functionality',
  core_workflows: 'core_functionality',
  required_metrics: 'core_functionality',
  api_endpoints: 'core_functionality',
  gallery: 'core_functionality',
  contact_form: 'core_functionality',
  contact_method: 'core_functionality',
  booking: 'core_functionality',
  shopping_cart: 'core_functionality',
  search: 'core_functionality',
  filtering: 'core_functionality',
  blog: 'core_functionality',
  notifications: 'core_functionality',
  analytics: 'core_functionality',
  cms: 'core_functionality',
  file_upload: 'core_functionality',
  multi_language: 'core_functionality',
  testimonials: 'core_functionality',
  newsletter: 'core_functionality',
  social_integration: 'core_functionality',
  data_export: 'core_functionality',
  data_import: 'external_dependencies',
  seo: 'core_functionality',
  booking_services: 'core_functionality',
  scheduling_rules: 'deadline_scheduling',
  payment_facilities: 'payment',
  online_classes: 'core_functionality',
  supplier_management: 'scope_deliverables',
  meal_planning: 'core_functionality',

  // External dependencies & integrations
  data_sources: 'external_dependencies',
  backend_api: 'external_dependencies',
  data_integrations: 'external_dependencies',
  api_consumers: 'external_dependencies',
  data_storage_deployment: 'external_dependencies',
  dependency: 'external_dependencies',
  target_platforms: 'external_dependencies',

  // User roles & security
  roles_permissions: 'security_roles',
  user_authentication: 'security_roles',
  account_provisioning: 'security_roles',
  account_creation: 'security_roles',
  social_login: 'security_roles',
  compliance_security: 'security_roles',

  // Project scope & deliverables
  page_count: 'optional_scope',
  content_volume: 'scope_deliverables',
  scope_pages_content: 'scope_deliverables',
  scope_phase: 'scope_deliverables',
  scope_size: 'scope_deliverables',
  scope_type: 'scope_deliverables',
  subjective_quality: 'scope_deliverables',
  shipping_fulfilment: 'scope_deliverables',
  inventory_management: 'scope_deliverables',
  source_code: 'scope_deliverables',
  design_mockups: 'scope_deliverables',
  deployment: 'scope_deliverables',
  documentation: 'scope_deliverables',
  training: 'scope_deliverables',
  branding: 'scope_deliverables',

  // Deadline & scheduling
  deadline: 'deadline_scheduling',
  duration: 'deadline_scheduling',
  data_refresh: 'deadline_scheduling',

  // Content & responsibilities
  content_ownership: 'content_responsibilities',
  domain: 'content_responsibilities',
  hosting: 'content_responsibilities',
  domain_hosting: 'content_responsibilities',
  client_responsibility: 'content_responsibilities',
  vendor_responsibility: 'content_responsibilities',
  image_assets: 'content_responsibilities',
  copy_content: 'content_responsibilities',

  // Visual preferences
  visual_style: 'visual_preferences',
  color_palette: 'visual_preferences',
  typography: 'visual_preferences',
  responsive_design: 'visual_preferences',
  design_reference: 'visual_preferences',
  dark_mode: 'visual_preferences',
});

const CATEGORY_FALLBACK_IMPACT = Object.freeze({
  payment: 'payment',
  budget: 'payment',
  feature: 'core_functionality',
  project_type: 'core_functionality',
  project_description: 'core_functionality',
  technology: 'external_dependencies',
  constraint: 'external_dependencies',
  acceptance_criteria: 'scope_deliverables',
  scope: 'scope_deliverables',
  deliverable: 'scope_deliverables',
  timeline: 'deadline_scheduling',
  content_assets: 'content_responsibilities',
  responsibility: 'content_responsibilities',
  design: 'visual_preferences',
});

/**
 * Resolve the fixed impact category for a question/finding.
 * @param {{ field?: string, category?: string, impactCategory?: string }} item
 * @returns {string}
 */
export function resolveImpactCategory(item) {
  if (item?.impactCategory && Object.hasOwn(IMPACT_WEIGHTS, item.impactCategory)) {
    return item.impactCategory;
  }
  if (item?.field && Object.hasOwn(FIELD_TO_IMPACT_CATEGORY, item.field)) {
    return FIELD_TO_IMPACT_CATEGORY[item.field];
  }
  if (item?.category && Object.hasOwn(CATEGORY_FALLBACK_IMPACT, item.category)) {
    return CATEGORY_FALLBACK_IMPACT[item.category];
  }
  return 'scope_deliverables';
}

/**
 * Derive priority band from a numeric impact score.
 * @param {number} impactScore
 * @returns {'high' | 'medium' | 'low'}
 */
export function getPriorityBand(impactScore) {
  if (impactScore >= PRIORITY_THRESHOLDS.HIGH) {
    return 'high';
  }
  if (impactScore >= PRIORITY_THRESHOLDS.MEDIUM) {
    return 'medium';
  }
  return 'low';
}

/**
 * Deterministically score and sort client questions by fixed impact weights.
 *
 * @param {Array<object>} questions
 * @returns {Array<object>}
 */
export function prioritizeQuestions(questions = []) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return [];
  }

  const scored = questions.map((question) => {
    const impactCategory = resolveImpactCategory(question);
    const impactScore = IMPACT_WEIGHTS[impactCategory];
    const priority = getPriorityBand(impactScore);

    return {
      ...question,
      priority,
      impactScore,
      impactCategory,
    };
  });

  scored.sort(
    (a, b) =>
      b.impactScore - a.impactScore ||
      a.impactCategory.localeCompare(b.impactCategory) ||
      a.field.localeCompare(b.field) ||
      a.question.localeCompare(b.question)
  );

  return scored.map((question, index) => ({
    ...question,
    id: `question-${String(index + 1).padStart(3, '0')}`,
  }));
}
