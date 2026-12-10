const PROJECT_TYPE_LABELS = {
  portfolio: 'Portfolio Website',
  business_website: 'Business Website',
  ecommerce: 'E-commerce Store',
  dashboard: 'Dashboard',
  mobile_app: 'Mobile Application',
  web_application: 'Web Application',
  api_backend: 'API / Backend',
};

const CONFIRMED_CATEGORY_TO_SECTION = {
  project_type: 'scope',
  project_description: 'scope',
  scope: 'scope',
  feature: 'functional',
  technology: 'functional',
  payment: 'functional',
  constraint: 'functional',
  design: 'design',
  timeline: 'timeline',
  budget: 'budget',
  responsibility: 'responsibilities',
  content_assets: 'responsibilities',
  deliverable: 'deliverables',
  acceptance_criteria: 'acceptance',
};

const SECTION_DEFINITIONS = [
  { id: 'scope', title: 'Confirmed Project Scope' },
  { id: 'functional', title: 'Functional Requirements' },
  { id: 'design', title: 'Design Requirements' },
  { id: 'timeline', title: 'Timeline' },
  { id: 'budget', title: 'Budget' },
  { id: 'responsibilities', title: 'Responsibilities' },
  { id: 'deliverables', title: 'Deliverables' },
  { id: 'acceptance', title: 'Acceptance Criteria' },
  { id: 'exclusions', title: 'Client Exclusions' },
  { id: 'unresolved', title: 'To Be Confirmed' },
  { id: 'review', title: 'Needs Human Review' },
];

export const CONFIRMED_SECTION_IDS = new Set([
  'scope',
  'functional',
  'design',
  'timeline',
  'budget',
  'responsibilities',
  'deliverables',
  'acceptance',
]);

function buildTitle(acceptedConfirmed, projectClassification) {
  const confirmedTypes = acceptedConfirmed
    .filter((f) => f.category === 'project_type')
    .map((f) => f.value);

  const uniqueTypes = [...new Set(confirmedTypes)];
  if (uniqueTypes.length > 0) {
    return uniqueTypes.join(' + ');
  }

  if (
    projectClassification?.status === 'confirmed' &&
    Array.isArray(projectClassification.types) &&
    projectClassification.types[0] !== 'unknown'
  ) {
    return projectClassification.types
      .map((type) => PROJECT_TYPE_LABELS[type] ?? type)
      .join(' + ');
  }

  return 'Unclassified Project Brief';
}

function buildOverview(acceptedConfirmed, projectClassification) {
  const confirmedTypes = [
    ...new Set(
      acceptedConfirmed
        .filter((f) => f.category === 'project_type')
        .map((f) => f.value)
    ),
  ];
  const purposes = [
    ...new Set(
      acceptedConfirmed
        .filter((f) => f.category === 'project_description')
        .map((f) => f.value)
    ),
  ];

  if (confirmedTypes.length === 0 && purposes.length === 0) {
    return 'Project overview to be confirmed based on pending client clarifications.';
  }

  const parts = [];
  if (confirmedTypes.length > 0) {
    parts.push(`Confirmed project type: ${confirmedTypes.join(', ')}.`);
  } else if (
    projectClassification?.status === 'confirmed' &&
    projectClassification.primaryType !== 'unknown'
  ) {
    parts.push(
      `Project type: ${PROJECT_TYPE_LABELS[projectClassification.primaryType] ?? projectClassification.primaryType}.`
    );
  }

  if (purposes.length > 0) {
    parts.push(`Stated purpose: ${purposes.join('; ')}.`);
  }

  return parts.join(' ');
}

function createBriefItem({
  index,
  text,
  field,
  category,
  status,
  disposition,
  evidence,
  start,
  end,
  sourceFindingIds,
  reason,
  conflictId = null,
}) {
  return {
    id: `brief-item-${String(index).padStart(3, '0')}`,
    text,
    generatedText: text,
    field,
    category,
    status,
    disposition,
    evidence: evidence ?? null,
    start: Number.isInteger(start) ? start : null,
    end: Number.isInteger(end) ? end : null,
    sourceFindingIds: [...sourceFindingIds],
    reason,
    conflictId,
    edited: false,
    editedAt: null,
  };
}

/**
 * Generate an editable structured project brief draft strictly from
 * Assumption Firewall-validated findings and missing items.
 *
 * @param {{
 *   projectClassification?: object,
 *   firewall?: {
 *     acceptedConfirmed?: Array<object>,
 *     excludedItems?: Array<object>,
 *     rejectedFindings?: Array<object>,
 *     blockedFindings?: Array<object>
 *   },
 *   missing?: Array<object>
 * }} input
 * @returns {object}
 */
export function generateBrief({
  projectClassification = {},
  firewall = {},
  missing = [],
} = {}) {
  const acceptedConfirmed = Array.isArray(firewall.acceptedConfirmed)
    ? firewall.acceptedConfirmed
    : [];
  const excludedItems = Array.isArray(firewall.excludedItems)
    ? firewall.excludedItems
    : [];
  const blockedFindings = Array.isArray(firewall.blockedFindings)
    ? firewall.blockedFindings
    : [];
  const safeMissing = Array.isArray(missing) ? missing : [];

  const sectionBuckets = new Map(SECTION_DEFINITIONS.map((def) => [def.id, []]));
  let itemCounter = 0;

  // 1. Confirmed scope items (ONLY firewall-accepted requested findings)
  for (const finding of acceptedConfirmed) {
    const sectionId = CONFIRMED_CATEGORY_TO_SECTION[finding.category] ?? 'scope';
    itemCounter += 1;
    sectionBuckets.get(sectionId).push(
      createBriefItem({
        index: itemCounter,
        text: finding.value,
        field: finding.field,
        category: finding.category,
        status: 'confirmed',
        disposition: 'requested',
        evidence: finding.evidence,
        start: finding.start,
        end: finding.end,
        sourceFindingIds: [finding.id],
        reason: finding.reason,
        conflictId: null,
      })
    );
  }

  // 2. Client exclusions (explicitly rejected findings only)
  for (const excl of excludedItems) {
    itemCounter += 1;
    sectionBuckets.get('exclusions').push(
      createBriefItem({
        index: itemCounter,
        text: `Excluded: ${excl.value}`,
        field: excl.field,
        category: excl.category,
        status: 'excluded',
        disposition: 'explicitly_rejected',
        evidence: excl.evidence,
        start: excl.start,
        end: excl.end,
        sourceFindingIds: excl.sourceFindingIds ?? [],
        reason: excl.reason,
        conflictId: null,
      })
    );
  }

  // 3. Unclear and Needs Review items from firewall.blockedFindings
  for (const blocked of blockedFindings) {
    if (blocked.status === 'unclear') {
      itemCounter += 1;
      sectionBuckets.get('unresolved').push(
        createBriefItem({
          index: itemCounter,
          text: `${blocked.value} ("${blocked.evidence}") — To be confirmed.`,
          field: blocked.field,
          category: blocked.category,
          status: 'unclear',
          disposition: blocked.disposition,
          evidence: blocked.evidence,
          start: blocked.start,
          end: blocked.end,
          sourceFindingIds: [blocked.id],
          reason: blocked.firewallReason || blocked.reason,
          conflictId: blocked.conflictId ?? null,
        })
      );
      continue;
    }

    itemCounter += 1;
    const label = blocked.evidence
      ? `"${blocked.evidence}" — ${blocked.firewallReason || blocked.reason}`
      : blocked.firewallReason || blocked.reason;
    sectionBuckets.get('review').push(
      createBriefItem({
        index: itemCounter,
        text: label,
        field: blocked.field,
        category: blocked.category,
        status: 'needs_review',
        disposition: blocked.disposition,
        evidence: blocked.evidence ?? null,
        start: blocked.start ?? null,
        end: blocked.end ?? null,
        sourceFindingIds: [blocked.id],
        reason: blocked.firewallReason || blocked.reason,
        conflictId: blocked.conflictId ?? null,
      })
    );
  }

  // 4. Missing requirements go under To Be Confirmed (never agreed)
  for (const missingItem of safeMissing) {
    if (missingItem.status !== 'missing') {
      continue;
    }
    itemCounter += 1;
    sectionBuckets.get('unresolved').push(
      createBriefItem({
        index: itemCounter,
        text: `Missing ${missingItem.field.replace(/_/g, ' ')} — To be confirmed.`,
        field: missingItem.field,
        category: missingItem.category,
        status: 'missing',
        disposition: 'unknown',
        evidence: null,
        start: null,
        end: null,
        sourceFindingIds: [missingItem.id],
        reason: missingItem.reason,
        conflictId: null,
      })
    );
  }

  const sections = SECTION_DEFINITIONS.map((def) => {
    const items = sectionBuckets.get(def.id);
    const sourceFindingIds = [
      ...new Set(items.flatMap((item) => item.sourceFindingIds)),
    ];

    return {
      id: def.id,
      title: def.title,
      items,
      sourceFindingIds,
      placeholder: items.length === 0 ? 'To be confirmed.' : null,
    };
  });

  return {
    id: 'brief-001',
    title: buildTitle(acceptedConfirmed, projectClassification),
    status: 'draft',
    overview: buildOverview(acceptedConfirmed, projectClassification),
    projectType: Array.isArray(projectClassification?.types)
      ? [...projectClassification.types]
      : ['unknown'],
    sections,
  };
}

/**
 * Safely edit the display text of an individual brief item without altering
 * original evidence, source offsets, classification status, or dispositions.
 *
 * @param {object} brief
 * @param {string} sectionId
 * @param {string} itemId
 * @param {string} nextText
 * @returns {object}
 */
export function editBriefItem(brief, sectionId, itemId, nextText) {
  if (!brief || !Array.isArray(brief.sections) || typeof nextText !== 'string') {
    return brief;
  }

  const trimmed = nextText.trim();
  if (!trimmed) {
    return brief;
  }

  return {
    ...brief,
    sections: brief.sections.map((section) => {
      if (section.id !== sectionId) {
        return section;
      }
      return {
        ...section,
        items: section.items.map((item) => {
          if (item.id !== itemId) {
            return item;
          }
          // Preserve immutable evidence, offsets, status, disposition, and sourceFindingIds.
          return {
            ...item,
            text: trimmed,
            edited: true,
            editedAt: new Date().toISOString(),
          };
        }),
      };
    }),
  };
}
