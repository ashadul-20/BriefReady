import {
  getPriorityBand,
  IMPACT_WEIGHTS,
  prioritizeQuestions,
  resolveImpactCategory,
} from './impactPrioritizer.js';

function formatFeaturePhraseForQuestion(value) {
  return String(value ?? '').replace(/\b([A-Za-z0-9]+)\b/g, (word) => {
    // Preserve all-uppercase acronyms (e.g. SMS, API, PDF, COD, OTP, UI, UX)
    if (word.length >= 2 && word === word.toUpperCase() && /[A-Z]/.test(word)) {
      return word;
    }
    return word.toLowerCase();
  });
}

function buildMissingQuestion(item, primaryType, projectClassification = {}) {
  switch (item.field) {
    case 'payment_provider':
      return {
        field: item.field,
        question: 'Which payment provider would you like to use?',
        reason: item.reason,
        impactCategory: 'payment',
      };
    case 'product_nature':
      return {
        field: item.field,
        question: 'Are the products you plan to sell physical, digital, or both?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'product_catalog':
      return {
        field: item.field,
        question:
          'How should the product catalog be organized (categories, product variants, and approximate item count)?',
        reason: item.reason,
        impactCategory: 'optional_scope',
      };
    case 'checkout_payment':
      return {
        field: item.field,
        question: 'What checkout flow and payment methods should customers be able to use?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'shipping_fulfilment':
      return {
        field: item.field,
        question: 'How should shipping rates, delivery zones, and order fulfillment be handled?',
        reason: item.reason,
        impactCategory: 'scope_deliverables',
      };
    case 'digital_delivery':
      return {
        field: item.field,
        question:
          'How should digital products be delivered or accessed by customers (for example, instant download links, customer account library, or email delivery)?',
        reason: item.reason,
        impactCategory: 'scope_deliverables',
      };
    case 'inventory_management':
      return {
        field: item.field,
        question: 'Who will manage product inventory, and how should stock levels be tracked?',
        reason: item.reason,
        impactCategory: 'scope_deliverables',
      };
    case 'data_sources':
      return {
        field: item.field,
        question: 'Which data sources should the dashboard connect to?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    case 'required_metrics':
      return {
        field: item.field,
        question: 'Which specific metrics, KPIs, or charts should users see on the dashboard?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'roles_permissions':
      return {
        field: item.field,
        question:
          primaryType === 'dashboard'
            ? 'What user roles and permissions are required to view or manage dashboard data?'
            : 'What user roles and permission levels are required?',
        reason: item.reason,
        impactCategory: 'security_roles',
      };
    case 'data_refresh':
      return {
        field: item.field,
        question:
          'How frequently should dashboard data refresh (for example, real-time, scheduled, or manual)?',
        reason: item.reason,
        impactCategory: 'deadline_scheduling',
      };
    case 'target_platforms': {
      const types = Array.isArray(projectClassification?.types) && projectClassification.types.length > 0
        ? projectClassification.types
        : [primaryType];
      const isMobileAppTarget =
        types.includes('mobile_app') ||
        (types.includes('food_delivery') &&
          !types.some(
            (t) =>
              t.endsWith('_website') ||
              t === 'portfolio' ||
              t === 'ecommerce' ||
              t === 'web_application'
          ));
      return {
        field: item.field,
        question: isMobileAppTarget
          ? 'Which mobile platforms should the app target (iOS, Android, or both)?'
          : 'Which devices and browsers should the website support: desktop, tablet, mobile, or all three?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    }
    case 'backend_api':
      return {
        field: item.field,
        question: 'What backend or API requirements are needed for data sync and storage?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    case 'user_authentication':
      return {
        field: item.field,
        question: 'Is user authentication (login, registration, or account management) required?',
        reason: item.reason,
        impactCategory: 'security_roles',
      };
    case 'authentication_method':
      return {
        field: item.field,
        question:
          'How should customers sign in after registration: email and password, phone number with OTP, or another method?',
        reason: item.reason,
        impactCategory: 'security_roles',
      };
    case 'notifications':
      return {
        field: item.field,
        question: 'Are push notifications required, and which events should trigger them?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'page_count':
      return {
        field: item.field,
        question:
          primaryType === 'portfolio'
            ? 'How many pages or sections should the portfolio contain?'
            : 'How many pages or main sections should the website include?',
        reason: item.reason,
        impactCategory: 'optional_scope',
      };
    case 'content_volume':
      return {
        field: item.field,
        question: 'Approximately how many photographs or projects should the portfolio showcase?',
        reason: item.reason,
        impactCategory: 'scope_deliverables',
      };
    case 'content_ownership':
      return {
        field: item.field,
        question: 'Who will provide the written copy, images, and brand assets?',
        reason: item.reason,
        impactCategory: 'content_responsibilities',
      };
    case 'contact_method':
      return {
        field: item.field,
        question:
          primaryType === 'healthcare_website'
            ? 'Which clinic contact details should be displayed (for example, phone number, email address, clinic address, or an inquiry form)?'
            : 'How should visitors contact you (for example, a contact form, email link, or booking)?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'domain':
      return {
        field: item.field,
        question: 'Who will own and manage the domain name and DNS configuration?',
        reason: item.reason,
        impactCategory: 'content_responsibilities',
      };
    case 'hosting':
      return {
        field: item.field,
        question: 'Who will manage hosting and deployment for the project?',
        reason: item.reason,
        impactCategory: 'content_responsibilities',
      };
    case 'core_workflows':
      return {
        field: item.field,
        question: 'What are the main user workflows and actions the application must support?',
        reason: item.reason,
        impactCategory: 'scope_deliverables',
      };
    case 'data_integrations':
      return {
        field: item.field,
        question: 'What data storage and external integrations are required?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    case 'api_endpoints':
      return {
        field: item.field,
        question: 'Which API endpoints or operations need to be supported?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'api_consumers':
      return {
        field: item.field,
        question: 'Which applications or external systems will consume this API?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    case 'data_storage_deployment':
      return {
        field: item.field,
        question: 'What database storage and deployment environment should the API use?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
    case 'booking_services':
      return {
        field: item.field,
        question: 'Which bookable services, durations, and pricing tiers should be listed?',
        reason: item.reason,
        impactCategory: 'core_functionality',
      };
    case 'scheduling_rules':
      return {
        field: item.field,
        question: 'What working hours, slot durations, and cancellation rules should apply?',
        reason: item.reason,
        impactCategory: 'deadline_scheduling',
      };
    case 'compliance_security':
      return {
        field: item.field,
        question: 'Which patient data privacy, security, or regulatory compliance standards apply?',
        reason: item.reason,
        impactCategory: 'security_roles',
      };
    default:
      return {
        field: item.field,
        question: `Could you clarify the requirements for ${item.field.replace(/_/g, ' ')}?`,
        reason: item.reason,
        impactCategory: resolveImpactCategory(item),
      };
  }
}

const DECISION_DOMAIN_PATTERNS = [
  {
    domain: 'target_platforms',
    fieldRe:
      /^(?:target_platforms|platforms|platform_selection|launch_platform|release_platform|mobile_platform|target_os|android_only|ios_only|browser_compatibility|browser_support|supported_browsers|cross_browser(?:_.*)?|desktop_and_mobile_browsers|device_compatibility|device_support|supported_devices|desktop_tablet_mobile(?:_.*)?|mobile_platforms|os_support|app_platforms)$/i,
    textRe:
      /\b(?:android|ios|mobile\s+platforms?|cross[- ]platform|desktop(?:\s*(?:,|and|or|\/)\s*(?:tablet|mobile))+|mobile\s+browsers?|web\s+browsers?|browsers?|chrome|firefox|safari|edge)\b/i,
  },
  {
    domain: 'authentication_method',
    fieldRe:
      /^(?:authentication_method|auth_method|sign_in_method|login_method|otp_login|email_password_login|social_login|sso|login|user_login|sign_in)$/i,
    textRe:
      /\b(?:sign[- ]in\s+method|login\s+method|authentication\s+method|how\s+(?:users|customers)\s+sign\s+in)\b/i,
  },
  {
    domain: 'user_registration',
    fieldRe:
      /^(?:user_authentication|account_creation|registration|customer_registration|user_registration|sign_up|user_accounts|customer_accounts)$/i,
  },
  {
    domain: 'payment_provider',
    fieldRe:
      /^(?:payment_provider|payment_gateway|payment_gateway_selection|payment_processor)$/i,
    textRe:
      /\b(?:payment\s+(?:gateway|provider|processor)|gateway\s+selection)\b/i,
  },
  {
    domain: 'checkout_payment',
    fieldRe:
      /^(?:checkout_payment|payment_method|online_payment|payment_acceptance|checkout)$/i,
  },
  {
    domain: 'product_nature',
    fieldRe: /^(?:product_nature|product_type)$/i,
  },
  {
    domain: 'product_categories',
    fieldRe: /^(?:product_catalog|product_categories|catalog_structure)$/i,
  },
  {
    domain: 'shipping_fulfilment',
    fieldRe:
      /^(?:shipping_fulfilment|shipping|fulfilment|fulfillment|delivery_zones|shipping_rates|physical_shipping)$/i,
    textRe: /\b(?:physical\s+shipping|shipping\s+rates?|delivery\s+zones?)\b/i,
  },
  {
    domain: 'digital_delivery',
    fieldRe: /^(?:digital_delivery|download_links?|file_delivery|digital_access)$/i,
    textRe: /\b(?:digital\s+(?:delivery|access|downloads?)|download\s+links?)\b/i,
  },
  {
    domain: 'notifications',
    fieldRe: /^(?:notifications|push_notifications|notification_channels|notification_preferences)$/i,
  },
  {
    domain: 'design',
    fieldRe: /^(?:visual_style|design_style|design_references|branding|tablet_layout|layout)$/i,
    textRe: /\b(?:tablet[- ]optimized\s+layout|tablet\s+layout)\b/i,
  },
  {
    domain: 'content_ownership',
    fieldRe: /^(?:content_ownership|content_assets|copywriting)$/i,
  },
];

export function resolveQuestionDecisionDomain(itemOrFinding = {}) {
  const field = String(itemOrFinding.field ?? '').trim();
  const category = String(itemOrFinding.category ?? '').trim();
  const text = `${itemOrFinding.value ?? ''} ${itemOrFinding.evidence ?? ''}`.trim();

  for (const rule of DECISION_DOMAIN_PATTERNS) {
    if (field && rule.fieldRe.test(field)) {
      return rule.domain;
    }
    if (rule.textRe && rule.textRe.test(text)) {
      if (
        rule.domain === 'target_platforms' &&
        category !== 'payment' &&
        category !== 'design' &&
        category !== 'budget'
      ) {
        return rule.domain;
      }
      if (rule.domain !== 'target_platforms') {
        return rule.domain;
      }
    }
    if (rule.domain === 'design' && category === 'design') {
      return rule.domain;
    }
    if (rule.domain === 'checkout_payment' && category === 'payment') {
      return rule.domain;
    }
  }

  return null;
}

function buildUnclearQuestion(finding, allFindings = []) {
  const domain = resolveQuestionDecisionDomain(finding);

  if (domain === 'target_platforms') {
    const isMobilePlatform = /\b(?:ios|android|mobile\s+platforms?)\b/i.test(
      `${finding.value ?? ''} ${finding.evidence ?? ''}`
    );
    return {
      field: 'target_platforms',
      question: isMobilePlatform
        ? `You noted "${finding.evidence}"—which mobile platforms should the app target (iOS, Android, or both)?`
        : `You noted "${finding.evidence}"—which devices and browsers should be supported?`,
      reason: finding.reason,
      impactCategory: 'external_dependencies',
    };
  }

  if (domain === 'authentication_method') {
    return {
      field: 'authentication_method',
      question:
        'How should customers sign in after registration: email and password, phone number with OTP, or another method?',
      reason: finding.reason,
      impactCategory: 'security_roles',
    };
  }

  if (domain === 'payment_provider') {
    return {
      field: 'payment_provider',
      question: 'Which payment gateway would you prefer to integrate?',
      reason: finding.reason,
      impactCategory: 'payment',
    };
  }

  if (domain === 'checkout_payment') {
    const hasConfirmedOnlinePayment = allFindings.some(
      (f) =>
        f.status === 'confirmed' &&
        f.disposition === 'requested' &&
        ([
          'online_payment',
          'online_payments',
          'online_checkout',
          'payment_acceptance',
          'payment_gateway',
          'checkout',
        ].includes(f.field) ||
          /\b(?:online\s+(?:card\s+)?payments?|online\s+checkout)\b/i.test(
            `${f.value ?? ''} ${f.evidence ?? ''}`
          ))
    );
    return {
      field: hasConfirmedOnlinePayment ? 'payment_provider' : finding.field,
      question: hasConfirmedOnlinePayment
        ? 'Which payment gateway would you prefer to integrate?'
        : 'How should customers pay: online during checkout, on collection or delivery, or through both options?',
      reason: finding.reason,
      impactCategory: 'payment',
    };
  }

  if (domain === 'shipping_fulfilment') {
    return {
      field: 'shipping_fulfilment',
      question: 'How should shipping rates, delivery zones, and order fulfillment be handled?',
      reason: finding.reason,
      impactCategory: 'scope_deliverables',
    };
  }

  if (domain === 'digital_delivery') {
    return {
      field: 'digital_delivery',
      question:
        'How should digital products be delivered or accessed by customers (for example, instant download links, customer account library, or email delivery)?',
      reason: finding.reason,
      impactCategory: 'scope_deliverables',
    };
  }
  if (domain === 'design' && /\btablet[- ]optimized\s+layout\b/i.test(`${finding.value ?? ''} ${finding.evidence ?? ''}`)) {
    return {
      field: finding.field,
      question: 'Would you like to include a tablet-optimized layout in the first release?',
      reason: finding.reason,
      impactCategory: 'visual_preferences',
    };
  }

  if (finding.category === 'design' && finding.field === 'visual_style') {
    return {
      field: finding.field,
      question: `What visual references best represent the desired "${finding.evidence}" style?`,
      reason: finding.reason,
      impactCategory: 'visual_preferences',
    };
  }

  if (finding.category === 'scope' && finding.field === 'subjective_quality') {
    return {
      field: finding.field,
      question: `What concrete behaviors or acceptance criteria define "${finding.evidence}"?`,
      reason: finding.reason,
      impactCategory: 'scope_deliverables',
    };
  }

  if (finding.category === 'budget' && finding.field === 'budget_constraint') {
    return {
      field: finding.field,
      question: `You mentioned "${finding.evidence}"—what target budget range should we plan around?`,
      reason: finding.reason,
      impactCategory: 'payment',
    };
  }

  if (finding.category === 'timeline') {
    return {
      field: finding.field,
      question: `You noted "${finding.evidence}"—what specific target date or timeframe are you aiming for?`,
      reason: finding.reason,
      impactCategory: 'deadline_scheduling',
    };
  }

  if (finding.ruleId === 'project_type.website') {
    return {
      field: 'project_type',
      question:
        'What type of website is this (such as a portfolio, company website, online store, or web app) and what is its primary purpose?',
      reason: finding.reason,
      impactCategory: 'core_functionality',
    };
  }

  if (finding.category === 'feature') {
    return {
      field: finding.field,
      question: `Should ${formatFeaturePhraseForQuestion(finding.value)} ("${finding.evidence}") be included in this phase or deferred?`,
      reason: finding.reason,
      impactCategory: resolveImpactCategory(finding),
    };
  }

  return {
    field: finding.field,
    question: `Could you clarify the details for ${finding.value} ("${finding.evidence}")?`,
    reason: finding.reason,
    impactCategory: resolveImpactCategory(finding),
  };
}

/**
 * Generate deduplicated, project-aware client questions from unclear and missing
 * findings, without inventing assumptions or turning needs_review items into questions.
 *
 * @param {{
 *   projectClassification?: object,
 *   findings?: Array<object>,
 *   missing?: Array<object>
 * }} input
 * @param {{ prioritize?: boolean }} [options]
 * @returns {Array<object>}
 */
export function generateQuestions(
  { projectClassification = {}, findings = [], missing = [] } = {},
  { prioritize = true } = {}
) {
  const safeFindings = Array.isArray(findings) ? findings : [];
  const safeMissing = Array.isArray(missing) ? missing : [];
  const primaryType = projectClassification?.primaryType ?? 'unknown';

  const unclearFindings = safeFindings.filter((f) => f.status === 'unclear');
  const openMissing = safeMissing.filter((m) => m.status === 'missing');

  const loginFindings = safeFindings.filter(
    (f) => f.field === 'user_authentication' && f.disposition === 'requested'
  );
  const rejectedRegistrationFindings = safeFindings.filter(
    (f) => f.field === 'account_creation' && f.disposition === 'explicitly_rejected'
  );
  const needsProvisioningQuestion =
    loginFindings.length > 0 && rejectedRegistrationFindings.length > 0;

  const needsWebsiteOptionalQuestions =
    ((primaryType === 'portfolio' && safeFindings.length > 0) ||
      (primaryType === 'business_website' &&
        safeFindings.some((f) => f.category === 'project_type'))) &&
    (!safeFindings.some((f) => ['page_count', 'scope_size'].includes(f.field)) ||
      !safeFindings.some((f) => ['domain', 'hosting'].includes(f.field)));

  const needsEcommerceCatalogOptional =
    primaryType === 'ecommerce' &&
    safeFindings.length > 0 &&
    !safeFindings.some((f) =>
      ['product_catalog', 'product_categories', 'catalog_structure'].includes(f.field)
    );

  if (
    unclearFindings.length === 0 &&
    openMissing.length === 0 &&
    !needsProvisioningQuestion &&
    !needsWebsiteOptionalQuestions &&
    !needsEcommerceCatalogOptional &&
    !safeFindings.some((f) => f.status === 'needs_review' && Boolean(f.conflictId))
  ) {
    return [];
  }

  const questionMap = new Map();

  const upsertQuestion = (field, template, sourceId, decisionDomain = null) => {
    const mapKey = decisionDomain ? `domain:${decisionDomain}` : `field:${field}`;
    if (questionMap.has(mapKey)) {
      const existing = questionMap.get(mapKey);
      if (sourceId && !existing.sourceFindingIds.includes(sourceId)) {
        existing.sourceFindingIds.push(sourceId);
      }
      return;
    }

    const impactCategory = template.impactCategory ?? resolveImpactCategory({ field });
    const impactScore = IMPACT_WEIGHTS[impactCategory];
    questionMap.set(mapKey, {
      id: `question-${String(questionMap.size + 1).padStart(3, '0')}`,
      field,
      decisionDomain: decisionDomain ?? field,
      question: template.question,
      priority: getPriorityBand(impactScore),
      impactScore,
      impactCategory,
      reason: template.reason,
      sourceFindingIds: sourceId ? [sourceId] : [],
      status: 'open',
    });
  };

  // Detect mergeable pairs from missing/unclear pools before individual emission.
  const missingByField = new Map(openMissing.map((m) => [m.field, m]));
  const consumedMissingFields = new Set();

  if (missingByField.has('domain') && missingByField.has('hosting')) {
    const domainItem = missingByField.get('domain');
    const hostingItem = missingByField.get('hosting');
    consumedMissingFields.add('domain');
    consumedMissingFields.add('hosting');
    upsertQuestion(
      'domain_hosting',
      {
        question: 'Who will manage domain ownership and hosting?',
        reason:
          'Domain and hosting responsibilities determine DNS access, deployment setup, and ongoing maintenance costs.',
        impactCategory: 'content_responsibilities',
      },
      domainItem.id
    );
    upsertQuestion('domain_hosting', {}, hostingItem.id);
  }

  if (
    primaryType === 'portfolio' &&
    missingByField.has('page_count') &&
    missingByField.has('content_volume')
  ) {
    const pageItem = missingByField.get('page_count');
    const volumeItem = missingByField.get('content_volume');
    consumedMissingFields.add('page_count');
    consumedMissingFields.add('content_volume');
    upsertQuestion(
      'scope_pages_content',
      {
        question: 'How many pages or projects should the portfolio contain?',
        reason:
          'Page count and project volume define the navigation structure, gallery layout, and asset preparation scope.',
        impactCategory: 'scope_deliverables',
      },
      pageItem.id
    );
    upsertQuestion('scope_pages_content', {}, volumeItem.id);
  }

  // Process unclear findings BEFORE missing rules so evidence-linked clarifications
  // take precedence and suppress duplicate missing questions in the same decision domain.
  for (const finding of unclearFindings) {
    const template = buildUnclearQuestion(finding, safeFindings);
    const domain = resolveQuestionDecisionDomain(finding);
    upsertQuestion(template.field, template, finding.id, domain);
  }

  for (const item of openMissing) {
    if (consumedMissingFields.has(item.field)) {
      continue;
    }
    const template = buildMissingQuestion(item, primaryType, projectClassification);
    const domain = resolveQuestionDecisionDomain(item);
    upsertQuestion(template.field, template, item.id, domain);
  }

  if (needsProvisioningQuestion) {
    for (const loginFinding of loginFindings) {
      upsertQuestion(
        'account_provisioning',
        {
          question:
            'Customer login is requested while self-registration is excluded—how will customer accounts be created or provisioned (for example, admin-created accounts, invitations, or imported users)?',
          reason:
            'Self-service registration was explicitly rejected while customer login remains in scope, so the account provisioning workflow must be clarified.',
          impactCategory: 'security_roles',
        },
        loginFinding.id
      );
    }
    for (const regFinding of rejectedRegistrationFindings) {
      upsertQuestion('account_provisioning', {}, regFinding.id);
    }
  }

  // Emit one neutral clarification question per unique unresolved conflictId.
  const conflictsById = new Map();
  for (const finding of safeFindings) {
    if (finding.status === 'needs_review' && finding.conflictId) {
      if (!conflictsById.has(finding.conflictId)) {
        conflictsById.set(finding.conflictId, []);
      }
      conflictsById.get(finding.conflictId).push(finding);
    }
  }

  for (const [conflictId, conflictItems] of conflictsById.entries()) {
    const quotes = conflictItems
      .map((item) => (typeof item.evidence === 'string' ? item.evidence.trim() : ''))
      .filter(Boolean);
    if (quotes.length < 2) {
      continue;
    }

    const first = conflictItems[0];
    const hasPermissionConflict = conflictItems.some(
      (item) =>
        Boolean(item.actor) ||
        (Boolean(item.permissionEffect) && item.permissionEffect !== 'none')
    );
    const topicLabel = (first.object || first.field || first.category || 'this requirement')
      .replace(/_/g, ' ')
      .toLowerCase();

    let questionText;
    let impactCategory = 'scope_deliverables';
    if (hasPermissionConflict) {
      questionText = `We found two conflicting permission statements concerning ${topicLabel}: "${quotes[0]}" versus "${quotes[1]}". Which permission rule should apply?`;
      impactCategory = 'security_roles';
    } else if (first.category === 'timeline') {
      questionText = `We found conflicting timeline statements (${quotes.map((q) => `"${q}"`).join(' vs ')}). Which target date or timeframe should guide delivery?`;
      impactCategory = 'deadline_scheduling';
    } else if (first.category === 'budget') {
      questionText = `We found conflicting budget figures (${quotes.map((q) => `"${q}"`).join(' vs ')}). Which budget figure should we plan around?`;
      impactCategory = 'payment';
    } else {
      questionText = `We found conflicting requirements regarding ${topicLabel}: ${quotes.map((q) => `"${q}"`).join(' versus ')}. Which requirement should apply?`;
    }

    for (const item of conflictItems) {
      upsertQuestion(
        `conflict_${conflictId}`,
        {
          question: questionText,
          reason: `Unresolved contradiction (${conflictId}) requires explicit client clarification before either statement can enter confirmed scope.`,
          impactCategory,
        },
        item.id
      );
    }
  }

  if (
    (primaryType === 'portfolio' ||
      (primaryType === 'business_website' &&
        safeFindings.some((f) => f.category === 'project_type'))) &&
    !missingByField.has('page_count') &&
    !safeFindings.some((f) => ['page_count', 'scope_size'].includes(f.field))
  ) {
    const anchorFinding =
      safeFindings.find((f) => f.category === 'project_type') ?? safeFindings[0] ?? null;
    if (anchorFinding?.id) {
      upsertQuestion(
        'page_count',
        {
          question:
            primaryType === 'portfolio'
              ? 'How many pages or sections should the portfolio contain?'
              : 'How many pages or main sections should the website include?',
          reason:
            'Optional planning clarification: helps estimate layout and navigation scope without delaying initial discovery.',
          impactCategory: 'optional_scope',
        },
        anchorFinding.id
      );
    }
  }

  if (
    primaryType === 'portfolio' &&
    !missingByField.has('domain') &&
    !missingByField.has('hosting') &&
    !safeFindings.some((f) => ['domain', 'hosting'].includes(f.field))
  ) {
    const anchorFinding =
      safeFindings.find((f) => f.category === 'project_type') ?? safeFindings[0] ?? null;
    if (anchorFinding?.id) {
      upsertQuestion(
        'domain_hosting',
        {
          question: 'Who will manage domain ownership and hosting?',
          reason:
            'Optional planning detail: clarifies DNS access and deployment ownership without assuming developer responsibility.',
          impactCategory: 'content_responsibilities',
        },
        anchorFinding.id
      );
    }
  }

  if (
    primaryType === 'ecommerce' &&
    !missingByField.has('product_catalog') &&
    !safeFindings.some((f) =>
      ['product_catalog', 'product_categories', 'catalog_structure'].includes(f.field)
    )
  ) {
    const anchorFinding =
      safeFindings.find((f) => f.category === 'project_type') ?? safeFindings[0] ?? null;
    if (anchorFinding?.id) {
      upsertQuestion(
        'product_catalog',
        {
          question:
            'How should the product catalog be organized (categories, product variants, and approximate item count)?',
          reason:
            'Optional planning clarification: helps estimate catalog taxonomy, filtering, and data entry scope without blocking initial requirements.',
          impactCategory: 'optional_scope',
        },
        anchorFinding.id
      );
    }
  }

  const rawQuestions = Array.from(questionMap.values());
  return prioritize ? prioritizeQuestions(rawQuestions) : rawQuestions;
}
