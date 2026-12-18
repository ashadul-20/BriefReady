const PROJECT_TYPE_LABELS = {
  portfolio: 'Portfolio Website',
  business_website: 'Business Website',
  restaurant_website: 'Restaurant Website',
  ecommerce: 'E-commerce Store',
  dashboard: 'Dashboard',
  mobile_app: 'Mobile Application',
  web_application: 'Web Application',
  api_backend: 'API / Backend',
  booking_platform: 'Booking Platform',
  marketplace: 'Marketplace',
  learning_management: 'Learning Management Platform',
  project_management: 'Project Management Application',
  healthcare_website: 'Healthcare / Hospital Website',
  food_delivery: 'Food Delivery Application',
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
  { id: 'permissions', title: 'Permissions & Restrictions' },
  { id: 'design', title: 'Design Requirements' },
  { id: 'timeline', title: 'Timeline' },
  { id: 'budget', title: 'Budget' },
  { id: 'responsibilities', title: 'Responsibilities & Assets' },
  { id: 'deliverables', title: 'Deliverables' },
  { id: 'acceptance', title: 'Acceptance Criteria' },
  { id: 'exclusions', title: 'Client Exclusions' },
  { id: 'superseded', title: 'Superseded / Historical Decisions' },
  { id: 'deferred', title: 'Deferred / Future-Phase Requirements' },
  { id: 'unresolved', title: 'To Be Confirmed' },
  { id: 'review', title: 'Needs Human Review' },
];

export const CONFIRMED_SECTION_IDS = new Set([
  'scope',
  'functional',
  'permissions',
  'design',
  'timeline',
  'budget',
  'responsibilities',
  'deliverables',
  'acceptance',
]);

function formatMissingFieldText(field) {
  if (field === 'compliance_security') {
    return 'Compliance / Security';
  }
  return String(field ?? '')
    .replace(/_/g, ' ')
    .trim();
}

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
    const evText = Array.isArray(projectClassification.evidence)
      ? projectClassification.evidence.map((e) => `${e?.value ?? ''} ${e?.evidence ?? ''}`).join(' ')
      : '';
    const isEventConference =
      projectClassification.types.includes('booking_platform') &&
      /\b(?:conference|summit|seminar|symposium|event\s+registration)\b/i.test(evText);
    return projectClassification.types
      .map((type) =>
        type === 'booking_platform' && isEventConference
          ? 'Conference / Event Registration Website'
          : PROJECT_TYPE_LABELS[type] ?? type
      )
      .join(' + ');
  }

  return 'Unclassified Project Brief';
}

function getVerifiedClassificationEvidence(projectClassification) {
  if (
    projectClassification?.status !== 'confirmed' ||
    projectClassification?.needsReview ||
    !Array.isArray(projectClassification?.types) ||
    !projectClassification.types.some((t) => t !== 'unknown')
  ) {
    return [];
  }

  const rawEvidence = Array.isArray(projectClassification.evidence)
    ? projectClassification.evidence
    : [];
  return rawEvidence.filter(
    (entry) =>
      typeof entry?.evidence === 'string' &&
      entry.evidence.trim().length > 0 &&
      Number.isInteger(entry.start) &&
      Number.isInteger(entry.end)
  );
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
  const verifiedEvidence = getVerifiedClassificationEvidence(projectClassification);
  const hasVerifiedClassification = verifiedEvidence.length > 0;

  if (confirmedTypes.length === 0 && purposes.length === 0 && !hasVerifiedClassification) {
    return 'Project overview to be confirmed based on pending client clarifications.';
  }

  const parts = [];
  if (confirmedTypes.length > 0) {
    parts.push(`Confirmed project type: ${confirmedTypes.join(', ')}.`);
  } else if (hasVerifiedClassification) {
    const evText = verifiedEvidence.map((e) => `${e?.value ?? ''} ${e?.evidence ?? ''}`).join(' ');
    const isEventConference =
      projectClassification.types.includes('booking_platform') &&
      /\b(?:conference|summit|seminar|symposium|event\s+registration)\b/i.test(evText);
    const labelList = projectClassification.types
      .filter((t) => t !== 'unknown')
      .map((type) =>
        type === 'booking_platform' && isEventConference
          ? 'Conference / Event Registration Website'
          : PROJECT_TYPE_LABELS[type] ?? type
      );
    parts.push(`Confirmed project type: ${labelList.join(' + ')}.`);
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
  evidenceReferences = null,
  start,
  end,
  sourceFindingIds,
  reason,
  conflictId = null,
  actor = null,
  action = null,
  object = null,
  allowed = true,
  permissionEffect = null,
  supersededBy = null,
  replacementValue = null,
  replacementEvidence = null,
  messageAttribution = null,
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
    evidenceReferences: Array.isArray(evidenceReferences)
      ? evidenceReferences.map((ref) => ({ ...ref }))
      : null,
    start: Number.isInteger(start) ? start : null,
    end: Number.isInteger(end) ? end : null,
    sourceFindingIds: [...sourceFindingIds],
    reason,
    conflictId,
    ...(actor ? { actor } : {}),
    ...(action ? { action } : {}),
    ...(object ? { object } : {}),
    ...(allowed === false ? { allowed: false } : {}),
    ...(permissionEffect ? { permissionEffect } : {}),
    ...(supersededBy ? { supersededBy } : {}),
    ...(replacementValue ? { replacementValue } : {}),
    ...(replacementEvidence ? { replacementEvidence } : {}),
    ...(messageAttribution ? { messageAttribution: { ...messageAttribution } } : {}),
    edited: false,
    editedAt: null,
  };
}

const PERMISSION_POLICY_FIELD_RE =
  /^(?:roles_permissions|role_permission_restriction|access_control|rbac|permission_policy|guest_checkout|guest_enquiry|account_provisioning|(?!android_only$|ios_only$).*_only(?:_.*)?)$/i;

const TECH_COMPAT_FIELD_RE =
  /^(?:languages?|language_support|multi_language|multilingual(?:_.*)?|browser_compatibility|browser_support|supported_browsers|cross_browser(?:_.*)?|desktop_and_mobile_browsers|device_compatibility|device_support|supported_devices|desktop_tablet_mobile(?:_.*)?|platforms?|target_platforms|platform_support|launch_platform|release_platform|mobile_platform|target_os|android_only|ios_only|cross_platform|os_support|operating_system(?:_.*)?|runtime_environment|responsive_design|responsive_compatibility|accessibility)$/i;

const SYSTEM_NON_ROLE_ACTOR_RE = /^(?:system|app|application|platform|website|server|backend)$/i;

const ASSET_OWNERSHIP_RE =
  /\b(?:will\s+(?:provide|supply|handle|manage|deliver|own)|client[- ]supplied|customer[- ]supplied|our\s+team\s+(?:will|handles?)|development\s+team|vendor\s+(?:will|handles?)|provided\s+by\s+(?:the\s+)?(?:client|us|team|you)|who\s+(?:provides?|supplies?|owns?|manages?)|domain\s+(?:name|ownership|registration)|web\s+hosting|hosting\s+setup)\b/i;

const USER_CAPABILITY_ACTION_RE =
  /^(?:view|browse|search|filter|read|see|upload|download|edit|add|remove|delete|manage|update|create|order|buy|purchase|book|request|submit|receive|track|share|zoom|preview)$/i;

const USER_CAPABILITY_EVIDENCE_RE =
  /\b(?:customers?|users?|visitors?|patients?|students?|admins?|administrators?|staff|managers?|partners?|doctors?|receptionists?)\s+(?:can|may|should(?:\s+be\s+able\s+to)?)\s+(?:view|browse|see|read|upload|download|manage|add|edit|remove|delete)\b/i;

const EXPLICIT_PLATFORM_COMPAT_RE =
  /\b(?:android|ios|mobile\s+platforms?|operating\s+systems?|chrome|firefox|safari|edge|desktop(?:\s*(?:,|and|or|\/)\s*(?:tablet|mobile))+)\b/i;

const NON_PERMISSION_CATEGORIES = new Set([
  'payment',
  'responsibility',
  'content_assets',
  'budget',
  'timeline',
  'design',
  'deliverable',
  'acceptance_criteria',
  'scope',
  'project_type',
  'project_description',
]);

function formatPermissionCapabilityText(value, actor) {
  const cleanValue = String(value ?? '').trim();
  const cleanActor = String(actor ?? '').trim();
  if (!cleanActor || !cleanValue) {
    return cleanValue;
  }
  const escapedActor = cleanActor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`^${escapedActor}s?\\s*:`, 'i').test(cleanValue)) {
    return cleanValue;
  }
  return `${cleanActor}: ${cleanValue}`;
}

/**
 * Categorize a firewall-accepted confirmed finding into target brief sections:
 * - Functional capability (WHAT the product must do)
 * - Role/permission capability (WHO can perform an action)
 * - Explicit restriction (WHO cannot / conditional restriction)
 * - Technical/compatibility, Design, Responsibility/asset, Scope/timeline, or Payment
 *
 * Positive actor-attributed capabilities contribute to BOTH Functional Requirements
 * and Permissions & Restrictions without duplicating within either section.
 *
 * @param {object} finding
 * @returns {{
 *   requirementKind: string,
 *   targetSections: Array<string>,
 *   effectiveCategory: string,
 *   functionalText: string,
 *   permissionText: string
 * }}
 */
export function categorizeConfirmedFinding(finding = {}) {
  const category = finding.category ?? 'scope';
  const field = finding.field ?? '';
  const isExplicitRestriction =
    finding.allowed === false || finding.permissionEffect === 'restricted';
  const isDomainOrHostingResp =
    field === 'domain' || field === 'client_supplied_domain' || field === 'hosting';
  const rawActor = typeof finding.actor === 'string' ? finding.actor.trim() : '';
  const hasExplicitActor =
    rawActor.length > 0 && !SYSTEM_NON_ROLE_ACTOR_RE.test(rawActor);
  const isPolicyOnlyField = PERMISSION_POLICY_FIELD_RE.test(field);
  const isTechCompat = TECH_COMPAT_FIELD_RE.test(field);
  const combinedText = `${finding.value ?? ''} ${finding.evidence ?? ''}`;
  const isExplicitOwnership =
    isDomainOrHostingResp ||
    /responsibility|ownership|supplied/i.test(field) ||
    ASSET_OWNERSHIP_RE.test(combinedText);
  const isUserAssetCapability =
    !isExplicitOwnership &&
    (USER_CAPABILITY_ACTION_RE.test(String(finding.action ?? '').trim()) ||
      USER_CAPABILITY_EVIDENCE_RE.test(combinedText));

  if (
    isDomainOrHostingResp ||
    ((category === 'responsibility' || category === 'content_assets') &&
      !isUserAssetCapability)
  ) {
    return {
      requirementKind: 'responsibility_asset',
      targetSections: ['responsibilities'],
      effectiveCategory: isDomainOrHostingResp ? 'responsibility' : category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  const effectiveCategory =
    (category === 'responsibility' || category === 'content_assets') && isUserAssetCapability
      ? 'feature'
      : category;

  if (category === 'design') {
    return {
      requirementKind: 'design',
      targetSections: ['design'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (
    !isExplicitRestriction &&
    (category === 'technology' || category === 'constraint' || category === 'scope') &&
    (isTechCompat || EXPLICIT_PLATFORM_COMPAT_RE.test(combinedText)) &&
    (!hasExplicitActor || isTechCompat || EXPLICIT_PLATFORM_COMPAT_RE.test(combinedText))
  ) {
    return {
      requirementKind: 'technical_compatibility',
      targetSections: ['functional'],
      effectiveCategory: category === 'scope' ? 'technology' : category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (
    category === 'budget' ||
    category === 'timeline' ||
    category === 'scope' ||
    category === 'project_type' ||
    category === 'project_description'
  ) {
    return {
      requirementKind: 'scope_timeline',
      targetSections: [CONFIRMED_CATEGORY_TO_SECTION[category] ?? 'scope'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (category === 'deliverable' || category === 'acceptance_criteria') {
    return {
      requirementKind: category,
      targetSections: [CONFIRMED_CATEGORY_TO_SECTION[category]],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (category === 'payment') {
    return {
      requirementKind: 'payment',
      targetSections: ['functional'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (isExplicitRestriction) {
    return {
      requirementKind: 'explicit_restriction',
      targetSections: ['permissions'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (isPolicyOnlyField) {
    return {
      requirementKind: 'role_permission',
      targetSections: ['permissions'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: formatPermissionCapabilityText(finding.value, finding.actor),
    };
  }

  if (
    (category === 'technology' || category === 'constraint') &&
    (!hasExplicitActor || isTechCompat)
  ) {
    return {
      requirementKind: 'technical_compatibility',
      targetSections: ['functional'],
      effectiveCategory: category,
      functionalText: finding.value,
      permissionText: finding.value,
    };
  }

  if (
    !NON_PERMISSION_CATEGORIES.has(effectiveCategory) &&
    (hasExplicitActor || (finding.permissionEffect === 'allowed' && hasExplicitActor))
  ) {
    return {
      requirementKind: 'role_and_functional',
      targetSections: ['functional', 'permissions'],
      effectiveCategory,
      functionalText: finding.value,
      permissionText: formatPermissionCapabilityText(finding.value, rawActor),
    };
  }

  return {
    requirementKind: 'functional_capability',
    targetSections: [CONFIRMED_CATEGORY_TO_SECTION[effectiveCategory] ?? 'functional'],
    effectiveCategory,
    functionalText: finding.value,
    permissionText: finding.value,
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
  const rejectedFindings = Array.isArray(firewall.rejectedFindings)
    ? firewall.rejectedFindings
    : [];
  const blockedFindings = Array.isArray(firewall.blockedFindings)
    ? firewall.blockedFindings
    : [];
  const supersededFindings = Array.isArray(firewall.supersededFindings)
    ? firewall.supersededFindings
    : [];
  const deferredFindings = Array.isArray(firewall.deferredFindings)
    ? firewall.deferredFindings
    : [];
  const safeMissing = Array.isArray(missing) ? missing : [];

  const sectionBuckets = new Map(SECTION_DEFINITIONS.map((def) => [def.id, []]));
  let itemCounter = 0;

  // 1. Confirmed scope items (ONLY firewall-accepted requested findings)
  const seenSectionFindingKeys = new Set();
  for (const finding of acceptedConfirmed) {
    const mapped = categorizeConfirmedFinding(finding);
    const isAllowed =
      finding.allowed !== false && finding.permissionEffect !== 'restricted';

    for (const sectionId of mapped.targetSections) {
      const dedupeKey = `${sectionId}::${finding.id}`;
      if (seenSectionFindingKeys.has(dedupeKey)) {
        continue;
      }
      seenSectionFindingKeys.add(dedupeKey);
      itemCounter += 1;
      const itemText =
        sectionId === 'permissions' ? mapped.permissionText : mapped.functionalText;
      sectionBuckets.get(sectionId).push(
        createBriefItem({
          index: itemCounter,
          text: itemText,
          field: finding.field,
          category: mapped.effectiveCategory,
          status: 'confirmed',
          disposition: 'requested',
          evidence: finding.evidence,
          evidenceReferences: finding.evidenceReferences ?? null,
          start: finding.start,
          end: finding.end,
          sourceFindingIds: [finding.id],
          reason: finding.reason,
          conflictId: null,
          actor: finding.actor ?? null,
          action: finding.action ?? null,
          object: finding.object ?? null,
          allowed: isAllowed,
          permissionEffect: finding.permissionEffect ?? null,
          messageAttribution: finding.messageAttribution ?? null,
        })
      );
    }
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

  // 2b. Superseded / Historical Decisions (kept separate from confirmed scope and client exclusions)
  const findingsById = new Map(
    [...acceptedConfirmed, ...rejectedFindings, ...blockedFindings, ...supersededFindings].map(
      (f) => [f.id, f]
    )
  );
  for (const superseded of supersededFindings) {
    itemCounter += 1;
    const replacement = superseded.supersededBy
      ? findingsById.get(superseded.supersededBy) ?? null
      : null;
    const replacementSummary = replacement
      ? `${replacement.disposition === 'explicitly_rejected' ? 'Excluded: ' : ''}${replacement.value} ("${replacement.evidence}")`
      : 'later client revision';

    sectionBuckets.get('superseded').push(
      createBriefItem({
        index: itemCounter,
        text: `${superseded.value} — Replaced by: ${replacementSummary}`,
        field: superseded.field,
        category: superseded.category,
        status: 'superseded',
        disposition: 'superseded',
        evidence: superseded.evidence,
        start: superseded.start,
        end: superseded.end,
        sourceFindingIds: [superseded.id],
        reason: superseded.reason,
        conflictId: null,
        supersededBy: superseded.supersededBy ?? null,
        replacementValue: replacement?.value ?? null,
        replacementEvidence: replacement?.evidence ?? null,
      })
    );
  }

  // 2c. Deferred / Future-Phase Requirements (excluded from current scope without being rejected)
  for (const deferred of deferredFindings) {
    itemCounter += 1;
    sectionBuckets.get('deferred').push(
      createBriefItem({
        index: itemCounter,
        text: `Deferred (Future Phase): ${deferred.value}`,
        field: deferred.field,
        category: deferred.category,
        status: 'deferred',
        disposition: 'deferred',
        evidence: deferred.evidence,
        start: deferred.start,
        end: deferred.end,
        sourceFindingIds: [deferred.id],
        reason: deferred.reason,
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
        text: `Missing ${formatMissingFieldText(missingItem.field)} — To be confirmed.`,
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

  const verifiedClassificationEvidence =
    getVerifiedClassificationEvidence(projectClassification);
  const hasOtherConfirmed =
    sectionBuckets.get('functional').length > 0 ||
    sectionBuckets.get('permissions').length > 0 ||
    sectionBuckets.get('design').length > 0 ||
    sectionBuckets.get('timeline').length > 0 ||
    sectionBuckets.get('budget').length > 0 ||
    sectionBuckets.get('responsibilities').length > 0 ||
    sectionBuckets.get('deliverables').length > 0 ||
    sectionBuckets.get('acceptance').length > 0;

  const sections = SECTION_DEFINITIONS.map((def) => {
    const items = sectionBuckets.get(def.id);
    const sourceFindingIds = [
      ...new Set(items.flatMap((item) => item.sourceFindingIds)),
    ];

    let placeholder = items.length === 0 ? 'To be confirmed.' : null;
    if (
      def.id === 'scope' &&
      items.length === 0 &&
      (hasOtherConfirmed || verifiedClassificationEvidence.length > 0)
    ) {
      placeholder =
        'Verified scope requirements, permissions, and responsibilities are detailed across the confirmed sections below.';
    }

    return {
      id: def.id,
      title: def.title,
      items,
      sourceFindingIds,
      placeholder,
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
    projectTypeStatus: projectClassification?.status ?? 'unknown',
    projectTypeEvidence: verifiedClassificationEvidence.map((e) => ({ ...e })),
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
