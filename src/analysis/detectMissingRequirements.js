const HOSTING_TECH_RE = /^(?:Vercel|Netlify|Cloudflare|AWS|Docker|WordPress|Webflow|Squarespace|Wix|Shopify)$/i;
const PAYMENT_PROVIDER_RE = /^(?:Stripe|PayPal|Razorpay|Square|Braintree|Adyen|Paddle)$/i;
const DATA_TECH_RE = /^(?:PostgreSQL|MySQL|MongoDB|SQLite|Supabase|Firebase|REST API|GraphQL|HubSpot|Salesforce)$/i;
const BACKEND_TECH_RE = /^(?:Node\.js|Express|Python|Django|Flask|FastAPI|Ruby on Rails|PHP|Laravel|Firebase|Supabase|REST API|GraphQL|AWS|Docker)$/i;

function isPhysicalProductsContext(findings) {
  return (
    findings.some(
      (f) =>
        f.field === 'product_nature' &&
        f.value === 'Physical Products' &&
        f.disposition !== 'explicitly_rejected'
    ) ||
    hasEvidenceMatching(
      findings,
      /\b(?:physical\s+(?:products?|goods|items|merchandise)|shipped\s+goods|parcels)\b/i
    )
  );
}

function isDigitalProductsContext(findings) {
  return findings.some(
    (f) =>
      f.field === 'product_nature' &&
      f.value === 'Digital Products' &&
      f.disposition !== 'explicitly_rejected'
  );
}

function isInventoryRelevantContext(findings) {
  return (
    isPhysicalProductsContext(findings) ||
    hasEvidenceMatching(
      findings,
      /\b(?:stock|skus?|warehouse|variants?|sizes?\s+and\s+colors?)\b/i
    )
  );
}

function hasAnyField(findings, fields) {
  return findings.some((f) => fields.includes(f.field));
}

function hasActiveField(findings, fields) {
  return findings.some(
    (f) => fields.includes(f.field) && f.disposition !== 'explicitly_rejected'
  );
}

function hasTechMatching(findings, regex) {
  return findings.some(
    (f) => f.category === 'technology' && regex.test(f.value)
  );
}

function hasEvidenceMatching(findings, regex) {
  return findings.some(
    (f) => typeof f.evidence === 'string' && regex.test(f.evidence)
  );
}

const MISSING_RULES_BY_TYPE = {
  portfolio: [
    {
      field: 'page_count',
      category: 'scope',
      isAddressed: (findings) => hasAnyField(findings, ['page_count', 'scope_size']),
      reason: 'Number of pages or sections was not specified, which determines layout and navigation scope.',
    },
    {
      field: 'content_volume',
      category: 'scope',
      isAddressed: (findings) => hasAnyField(findings, ['content_volume']),
      reason: 'Expected number of photographs or projects was not specified, which affects gallery performance and asset prep.',
    },
    {
      field: 'domain',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['domain']) || hasEvidenceMatching(findings, /\bdomain\b/i),
      reason: 'Domain ownership and DNS setup responsibility were not specified.',
    },
    {
      field: 'hosting',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['hosting']) ||
        hasTechMatching(findings, HOSTING_TECH_RE) ||
        hasEvidenceMatching(findings, /\bhost(?:ing)?\b/i),
      reason: 'Hosting responsibility was not specified, which affects deployment and ongoing maintenance.',
    },
  ],

  ecommerce: [
    {
      field: 'product_nature',
      category: 'scope',
      isAddressed: (findings) =>
        hasAnyField(findings, ['product_nature']) ||
        isPhysicalProductsContext(findings) ||
        isDigitalProductsContext(findings),
      reason: 'Whether the store sells physical products, digital products, or both was not specified, which determines fulfillment and inventory scope.',
    },
    {
      field: 'product_catalog',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['product_catalog']),
      reason: 'Product catalog structure (categories, variants, and item details) was not specified.',
    },
    {
      field: 'checkout_payment',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['checkout', 'online_payment']),
      reason: 'Checkout flow and payment acceptance requirements were not specified.',
    },
    {
      field: 'payment_provider',
      category: 'payment',
      isApplicable: (findings) => hasActiveField(findings, ['online_payment', 'checkout']),
      isAddressed: (findings) =>
        hasAnyField(findings, ['payment_provider']) ||
        hasTechMatching(findings, PAYMENT_PROVIDER_RE),
      reason: 'Online payment or checkout was requested, but no payment provider was specified.',
    },
    {
      field: 'shipping_fulfilment',
      category: 'feature',
      isApplicable: (findings) => isPhysicalProductsContext(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, ['shipping_fulfilment']) ||
        hasEvidenceMatching(findings, /\b(?:shipping|fulfil+ment|digital\s+downloads?)\b/i),
      reason: 'Shipping and physical fulfillment rules were not specified for physical products.',
    },
    {
      field: 'inventory_management',
      category: 'feature',
      isApplicable: (findings) => isInventoryRelevantContext(findings),
      isAddressed: (findings) =>
        hasAnyField(findings, ['inventory_management', 'admin_dashboard']),
      reason: 'Inventory tracking and stock management needs were not specified for physical/stocked items.',
    },
  ],

  dashboard: [
    {
      field: 'data_sources',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) ||
        hasTechMatching(findings, DATA_TECH_RE) ||
        hasEvidenceMatching(findings, /\bdata\s+sources?\b/i),
      reason: 'Data sources or integrations feeding the dashboard were not specified.',
    },
    {
      field: 'required_metrics',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['required_metrics']) ||
        hasEvidenceMatching(findings, /\b(?:kpis?|metrics\s+for|charts?|graphs?)\b/i),
      reason: 'Specific KPIs, metrics, or visualizations to display on the dashboard were not specified.',
    },
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['roles_permissions']) ||
        findings.some(
          (f) => f.field === 'user_authentication' && f.disposition === 'explicitly_rejected'
        ),
      reason: 'User roles and access permissions were not specified for dashboard data visibility.',
    },
    {
      field: 'data_refresh',
      category: 'constraint',
      isAddressed: (findings) => hasAnyField(findings, ['data_refresh']),
      reason: 'Data refresh cadence (real-time, scheduled, or manual) was not specified.',
    },
  ],

  mobile_app: [
    {
      field: 'target_platforms',
      category: 'technology',
      isAddressed: (findings) =>
        hasTechMatching(findings, /^(?:iOS|Android)$/i) ||
        hasEvidenceMatching(findings, /\b(?:ios|android|cross[- ]platform)\b/i),
      reason: 'Target mobile platforms (iOS, Android, or both) were not specified.',
    },
    {
      field: 'backend_api',
      category: 'technology',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) ||
        hasTechMatching(findings, BACKEND_TECH_RE) ||
        hasEvidenceMatching(findings, /\b(?:backend|api|offline[- ]only)\b/i),
      reason: 'Backend or API requirements for app data sync and storage were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['user_authentication']),
      reason: 'User authentication requirements were not specified for the mobile application.',
    },
    {
      field: 'notifications',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['notifications']),
      reason: 'Push notification requirements were not specified.',
    },
  ],

  business_website: [
    {
      field: 'page_count',
      category: 'scope',
      isAddressed: (findings) => hasAnyField(findings, ['page_count', 'scope_size']),
      reason: 'Page list or scope size was not specified.',
    },
    {
      field: 'content_ownership',
      category: 'content_assets',
      isAddressed: (findings) =>
        findings.some(
          (f) =>
            f.category === 'content_assets' ||
            f.field === 'client_responsibility' ||
            f.field === 'vendor_responsibility'
        ),
      reason: 'Content and copywriting ownership was not specified.',
    },
    {
      field: 'contact_method',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['contact_form', 'booking']),
      reason: 'Preferred customer contact method (e.g., contact form or booking) was not specified.',
    },
    {
      field: 'domain',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['domain']) || hasEvidenceMatching(findings, /\bdomain\b/i),
      reason: 'Domain ownership and setup responsibility were not specified.',
    },
    {
      field: 'hosting',
      category: 'responsibility',
      isAddressed: (findings) =>
        hasAnyField(findings, ['hosting']) ||
        hasTechMatching(findings, HOSTING_TECH_RE) ||
        hasEvidenceMatching(findings, /\bhost(?:ing)?\b/i),
      reason: 'Hosting responsibility was not specified.',
    },
  ],

  web_application: [
    {
      field: 'roles_permissions',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['roles_permissions']),
      reason: 'User roles and permission levels were not specified.',
    },
    {
      field: 'core_workflows',
      category: 'project_description',
      isAddressed: (findings) =>
        findings.some((f) => f.category === 'project_description') ||
        hasAnyField(findings, ['booking']),
      reason: 'Primary user workflows and core actions were not clearly described.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['user_authentication']),
      reason: 'User authentication requirements were not specified.',
    },
    {
      field: 'data_integrations',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) || hasTechMatching(findings, DATA_TECH_RE),
      reason: 'Data storage and external integration requirements were not specified.',
    },
  ],

  api_backend: [
    {
      field: 'api_endpoints',
      category: 'feature',
      isAddressed: (findings) => hasAnyField(findings, ['api_endpoints']),
      reason: 'Required API endpoints or operations were not specified.',
    },
    {
      field: 'api_consumers',
      category: 'constraint',
      isAddressed: (findings) =>
        hasAnyField(findings, ['dependency']) ||
        hasEvidenceMatching(findings, /\b(?:consumers?|integrat(?:ing|e)\s+(?:with|apps?))\b/i),
      reason: 'API consumers or integrating systems were not specified.',
    },
    {
      field: 'user_authentication',
      category: 'feature',
      isAddressed: (findings) =>
        hasAnyField(findings, ['user_authentication', 'roles_permissions']) ||
        hasEvidenceMatching(findings, /\b(?:oauth|jwt|api\s+keys?)\b/i),
      reason: 'API authentication and authorization requirements were not specified.',
    },
    {
      field: 'data_storage_deployment',
      category: 'constraint',
      isAddressed: (findings) =>
        hasTechMatching(findings, DATA_TECH_RE) ||
        hasTechMatching(findings, HOSTING_TECH_RE) ||
        hasAnyField(findings, ['hosting']),
      reason: 'Data storage and deployment environment requirements were not specified.',
    },
  ],
};

/**
 * Detect context-aware missing requirements based on classified project types
 * and already addressed (confirmed, rejected, unclear, or needs_review) findings.
 *
 * @param {object} projectClassification
 * @param {Array<object>} classifiedFindings
 * @returns {Array<object>}
 */
export function detectMissingRequirements(
  projectClassification,
  classifiedFindings = []
) {
  const types = Array.isArray(projectClassification?.types)
    ? projectClassification.types
    : [];

  if (types.length === 0 || (types.length === 1 && types[0] === 'unknown')) {
    return [];
  }

  const safeFindings = Array.isArray(classifiedFindings) ? classifiedFindings : [];
  const missingItems = [];
  const seenFields = new Set();

  for (const projectType of types) {
    if (projectType === 'unknown') {
      continue;
    }

    const rules = MISSING_RULES_BY_TYPE[projectType] ?? [];
    for (const rule of rules) {
      if (seenFields.has(rule.field)) {
        continue;
      }
      if (typeof rule.isApplicable === 'function' && !rule.isApplicable(safeFindings)) {
        continue;
      }
      if (rule.isAddressed(safeFindings)) {
        continue;
      }

      seenFields.add(rule.field);
      missingItems.push({
        id: `missing-${String(missingItems.length + 1).padStart(3, '0')}`,
        field: rule.field,
        category: rule.category,
        value: null,
        status: 'missing',
        disposition: 'unknown',
        evidence: null,
        reason: rule.reason,
      });
    }
  }

  return missingItems;
}
