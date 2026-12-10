export const PROJECT_TYPES = [
  'portfolio',
  'business_website',
  'ecommerce',
  'dashboard',
  'mobile_app',
  'web_application',
  'api_backend',
  'unknown',
];

const RULE_TO_PROJECT_TYPE = {
  'project_type.photography_portfolio': 'portfolio',
  'project_type.portfolio': 'portfolio',
  'project_type.business_website': 'business_website',
  'project_type.landing_page': 'business_website',
  'project_type.blog': 'business_website',
  'project_type.ecommerce': 'ecommerce',
  'project_type.marketplace': 'ecommerce',
  'project_type.dashboard': 'dashboard',
  'project_type.mobile_app': 'mobile_app',
  'project_type.web_app': 'web_application',
  'project_type.portal': 'web_application',
  'project_type.booking_platform': 'web_application',
  'project_type.api_backend': 'api_backend',
};

function hasActiveFeature(findings, fields) {
  return findings.some(
    (f) =>
      f.category === 'feature' &&
      fields.includes(f.field) &&
      f.disposition !== 'explicitly_rejected'
  );
}

/**
 * Classify the project into one or more supported project categories using
 * extracted `project_type` findings and explicit contextual evidence.
 *
 * @param {Array<object>} findings
 * @param {string} [rawRequest='']
 * @returns {{
 *   primaryType: string,
 *   types: string[],
 *   isMultiType: boolean,
 *   status: 'confirmed' | 'uncertain' | 'needs_review',
 *   needsReview: boolean,
 *   evidence: Array<object>,
 *   reason: string
 * }}
 */
export function classifyProject(findings = [], rawRequest = '') {
  const safeFindings = Array.isArray(findings) ? findings : [];
  const activeProjectFindings = safeFindings.filter(
    (f) => f.category === 'project_type' && f.disposition !== 'explicitly_rejected'
  );

  const detectedTypes = [];
  const evidence = [];
  let hasUncertainType = false;
  let hasGenericWebsiteOnly = false;

  const addType = (type, finding) => {
    if (!detectedTypes.includes(type)) {
      detectedTypes.push(type);
    }
    if (finding) {
      evidence.push({
        value: finding.value,
        evidence: finding.evidence,
        start: finding.start,
        end: finding.end,
        clauseId: finding.clauseId,
      });
      if (finding.disposition === 'conditional' || finding.disposition === 'uncertain') {
        hasUncertainType = true;
      }
    }
  };

  for (const finding of activeProjectFindings) {
    const mapped = RULE_TO_PROJECT_TYPE[finding.ruleId];
    if (mapped) {
      addType(mapped, finding);
      continue;
    }

    // Generic "Website" without business/portfolio/ecommerce qualifier
    if (finding.ruleId === 'project_type.website') {
      hasGenericWebsiteOnly = true;
      evidence.push({
        value: finding.value,
        evidence: finding.evidence,
        start: finding.start,
        end: finding.end,
        clauseId: finding.clauseId,
      });
    }
  }

  // Only infer ecommerce/portfolio from generic "website" if strong domain signals are explicitly present.
  if (detectedTypes.length === 0 && hasGenericWebsiteOnly) {
    if (
      hasActiveFeature(safeFindings, ['shopping_cart', 'checkout', 'product_catalog'])
    ) {
      detectedTypes.push('ecommerce');
    } else if (
      hasActiveFeature(safeFindings, ['gallery']) &&
      safeFindings.some(
        (f) =>
          f.category === 'content_assets' &&
          f.field === 'image_assets' &&
          f.disposition !== 'explicitly_rejected'
      )
    ) {
      detectedTypes.push('portfolio');
    }
  }

  // Explicit API/backend technology without a frontend project type
  if (
    detectedTypes.length === 0 &&
    safeFindings.some(
      (f) =>
        f.category === 'technology' &&
        /^(?:REST API|GraphQL)$/i.test(f.value) &&
        f.disposition !== 'explicitly_rejected'
    )
  ) {
    const apiFinding = safeFindings.find(
      (f) => f.category === 'technology' && /^(?:REST API|GraphQL)$/i.test(f.value)
    );
    addType('api_backend', apiFinding);
  }

  // If generic "Website" is paired with explicit API backend or mobile app without another web type, keep explicit types.
  if (detectedTypes.length === 0) {
    return {
      primaryType: 'unknown',
      types: ['unknown'],
      isMultiType: false,
      status: 'needs_review',
      needsReview: true,
      evidence,
      reason:
        typeof rawRequest === 'string' && rawRequest.trim().length > 0
          ? 'Project type could not be determined confidently from the request without guessing.'
          : 'No project input was provided to classify.',
    };
  }

  const primaryType = detectedTypes[0];
  const isMultiType = detectedTypes.length > 1;
  const status = hasUncertainType ? 'uncertain' : 'confirmed';

  return {
    primaryType,
    types: detectedTypes,
    isMultiType,
    status,
    needsReview: hasUncertainType,
    evidence,
    reason: isMultiType
      ? `Classified as multi-type project (${detectedTypes.join(', ')}) based on explicit project mentions.`
      : `Classified as ${primaryType} based on explicit project evidence.`,
  };
}
