import {
  getPriorityBand,
  IMPACT_WEIGHTS,
  prioritizeQuestions,
  resolveImpactCategory,
} from './impactPrioritizer.js';

function buildMissingQuestion(item, primaryType) {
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
        impactCategory: 'core_functionality',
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
    case 'target_platforms':
      return {
        field: item.field,
        question: 'Which mobile platforms should the app target (iOS, Android, or both)?',
        reason: item.reason,
        impactCategory: 'external_dependencies',
      };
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
        impactCategory: 'scope_deliverables',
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
        question: 'How should visitors contact you (for example, a contact form, email link, or booking)?',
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
    default:
      return {
        field: item.field,
        question: `Could you clarify the requirements for ${item.field.replace(/_/g, ' ')}?`,
        reason: item.reason,
        impactCategory: resolveImpactCategory(item),
      };
  }
}

function buildUnclearQuestion(finding) {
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
      question: `Should ${finding.value.toLowerCase()} ("${finding.evidence}") be included in this phase or deferred?`,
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

  if (unclearFindings.length === 0 && openMissing.length === 0) {
    return [];
  }

  const questionMap = new Map();

  const upsertQuestion = (field, template, sourceId) => {
    if (questionMap.has(field)) {
      const existing = questionMap.get(field);
      if (sourceId && !existing.sourceFindingIds.includes(sourceId)) {
        existing.sourceFindingIds.push(sourceId);
      }
      return;
    }

    const impactCategory = template.impactCategory ?? resolveImpactCategory({ field });
    const impactScore = IMPACT_WEIGHTS[impactCategory];
    questionMap.set(field, {
      id: `question-${String(questionMap.size + 1).padStart(3, '0')}`,
      field,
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

  for (const item of openMissing) {
    if (consumedMissingFields.has(item.field)) {
      continue;
    }
    const template = buildMissingQuestion(item, primaryType);
    upsertQuestion(template.field, template, item.id);
  }

  for (const finding of unclearFindings) {
    const template = buildUnclearQuestion(finding);
    upsertQuestion(template.field, template, finding.id);
  }

  const rawQuestions = Array.from(questionMap.values());
  return prioritize ? prioritizeQuestions(rawQuestions) : rawQuestions;
}
