import { CONFIRMED_SECTION_IDS, editBriefItem } from '../analysis/generateBrief.js';

export const MAX_REQUEST_LENGTH = 25000;

const PROJECT_TYPE_LABELS = {
  portfolio: 'Portfolio Website',
  business_website: 'Business Website',
  restaurant_website: 'Restaurant Website',
  ecommerce: 'E-commerce Store',
  dashboard: 'Analytics / Metrics Dashboard',
  mobile_app: 'Mobile Application',
  web_application: 'Web Application',
  api_backend: 'API / Backend',
  booking_platform: 'Booking Platform',
  marketplace: 'Marketplace',
  learning_management: 'Learning Management Platform',
  project_management: 'Project Management Application',
  healthcare_website: 'Healthcare / Hospital Website',
  food_delivery: 'Food Delivery Application',
  unknown: 'Unknown / Needs Review',
};

export const EXAMPLE_REQUESTS = [
  {
    id: 'portfolio',
    label: 'Photography Portfolio',
    text: `I need a photography portfolio website with a gallery.
We don't need a contact form, and maybe add a blog later.
Needs a minimalist, premium look. Launch before next month, budget is $1,500.
I'll provide all photographs.`,
  },
  {
    id: 'ecommerce',
    label: 'E-commerce Store',
    text: `Build an e-commerce store selling physical products with a product catalog and shopping cart.
Customers can pay online, and we need source code delivered within 4 weeks.
Not sure about shipping rates yet.`,
  },
  {
    id: 'mixed',
    label: 'Mixed & Conflicting',
    text: `We need a client onboarding portal with user login and an admin dashboard.
Deliver it within three days. Actually, deliver it next month.
Tight budget, maybe dark mode, and keep the coastal magic vibes.`,
  },
];

/**
 * Validate raw client request input before running analysis.
 * Never trims or mutates the caller's input string.
 *
 * @param {string} rawText
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateRequestInput(rawText) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return {
      valid: false,
      error: 'Please enter or paste a client project request before analysing.',
    };
  }

  if (rawText.length > MAX_REQUEST_LENGTH) {
    return {
      valid: false,
      error: `Request exceeds ${MAX_REQUEST_LENGTH.toLocaleString()} characters (${rawText.length.toLocaleString()} entered). Please shorten the message before analysing.`,
    };
  }

  return { valid: true, error: null };
}

const FIELD_DISPLAY_LABELS = {
  compliance_security: 'Compliance / Security',
  api_backend: 'API / Backend',
  shipping_fulfilment: 'Shipping & Fulfilment',
  cash_on_delivery: 'Cash on Delivery',
};

export function formatRequirementFieldLabel(field) {
  const key = String(field ?? '').trim();
  if (FIELD_DISPLAY_LABELS[key]) {
    return FIELD_DISPLAY_LABELS[key];
  }
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Format project classification types into human-readable text.
 *
 * @param {object} projectClassification
 * @returns {string}
 */
export function formatProjectTypes(projectClassification) {
  const types = Array.isArray(projectClassification?.types)
    ? projectClassification.types
    : ['unknown'];
  const evText = Array.isArray(projectClassification?.evidence)
    ? projectClassification.evidence.map((e) => `${e?.value ?? ''} ${e?.evidence ?? ''}`).join(' ')
    : '';
  const isEventConference =
    types.includes('booking_platform') &&
    /\b(?:conference|summit|seminar|symposium|event\s+registration)\b/i.test(evText);

  return types
    .map((type) =>
      type === 'booking_platform' && isEventConference
        ? 'Conference / Event Registration Website'
        : PROJECT_TYPE_LABELS[type] ?? type
    )
    .join(' + ');
}

/**
 * Adapt raw `analyzeRequest()` output into structured dashboard counts and groups
 * without re-implementing classification, prioritization, or firewall rules.
 *
 * @param {object | null} analysis
 * @returns {object | null}
 */
export function buildDashboardViewModel(analysis) {
  if (!analysis || !analysis.generatedBrief) {
    return null;
  }

  const findings = Array.isArray(analysis.findings) ? analysis.findings : [];
  const missing = Array.isArray(analysis.missing) ? analysis.missing : [];
  const questions = Array.isArray(analysis.questions) ? analysis.questions : [];
  const firewall = analysis.firewall ?? {};

  const confirmed = Array.isArray(firewall.acceptedConfirmed)
    ? firewall.acceptedConfirmed
    : [];
  const rejected = Array.isArray(firewall.rejectedFindings)
    ? firewall.rejectedFindings
    : [];
  const blocked = Array.isArray(firewall.blockedFindings)
    ? firewall.blockedFindings
    : [];
  const superseded = Array.isArray(firewall.supersededFindings)
    ? firewall.supersededFindings
    : [];
  const deferred = Array.isArray(firewall.deferredFindings)
    ? firewall.deferredFindings
    : [];
  const findingsById = new Map(findings.map((f) => [f.id, f]));
  const supersededWithReplacement = superseded.map((item) => {
    const replacement = item.supersededBy
      ? findingsById.get(item.supersededBy) ?? null
      : null;
    return {
      ...item,
      replacementValue: replacement?.value ?? null,
      replacementEvidence: replacement?.evidence ?? null,
      replacementDisposition: replacement?.disposition ?? null,
    };
  });

  const unclear = blocked.filter((f) => f.status === 'unclear');
  const needsReview = blocked.filter((f) => f.status === 'needs_review');

  const rawMeta = analysis.analysisMeta ?? {
    source: 'deterministic_fallback',
    model: null,
    label: 'Local Deterministic Analysis',
    fallbackReason: null,
    rejectedAiCount: 0,
    promptInjectionNeutralized: false,
  };

  return {
    projectTypeLabel: formatProjectTypes(analysis.projectClassification),
    projectNeedsReview: Boolean(analysis.projectClassification?.needsReview),
    validationValid: Boolean(analysis.validation?.valid),
    validationErrors: analysis.validation?.errors ?? [],
    analysisMeta: {
      source: rawMeta.source === 'gemini' ? 'gemini' : 'deterministic_fallback',
      model: rawMeta.model ?? null,
      label:
        rawMeta.label ??
        (rawMeta.source === 'gemini'
          ? 'AI-Assisted (Gemini + Firewall)'
          : 'Local Deterministic Fallback'),
      fallbackReason: rawMeta.fallbackReason ?? null,
      rejectedAiCount: Number.isInteger(rawMeta.rejectedAiCount)
        ? rawMeta.rejectedAiCount
        : 0,
      promptInjectionNeutralized: Boolean(rawMeta.promptInjectionNeutralized),
    },
    counts: {
      total:
        confirmed.length +
        unclear.length +
        missing.length +
        needsReview.length +
        rejected.length +
        supersededWithReplacement.length +
        deferred.length,
      extracted:
        confirmed.length +
        unclear.length +
        needsReview.length +
        rejected.length +
        supersededWithReplacement.length +
        deferred.length,
      confirmed: confirmed.length,
      unclear: unclear.length,
      missing: missing.length,
      needsReview: needsReview.length,
      rejected: rejected.length,
      superseded: supersededWithReplacement.length,
      deferred: deferred.length,
      questions: questions.length,
    },
    groupedFindings: {
      confirmed,
      unclear,
      missing,
      needsReview,
      rejected,
      superseded: supersededWithReplacement,
      deferred,
    },
  };
}

/**
 * Reset a manually edited brief item back to its original generated wording.
 * Never modifies evidence, offsets, classification status, or disposition.
 *
 * @param {object} brief
 * @param {string} sectionId
 * @param {string} itemId
 * @returns {object}
 */
export function resetBriefItem(brief, sectionId, itemId) {
  if (!brief || !Array.isArray(brief.sections)) {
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
          return {
            ...item,
            text: item.generatedText,
            edited: false,
            editedAt: null,
          };
        }),
      };
    }),
  };
}

/**
 * Safely apply a manual text edit to a brief item using the engine's immutable editor.
 */
export { editBriefItem };

const TECH_COMPAT_FIELD_RE =
  /^(?:languages?|language_support|multi_language|multilingual(?:_.*)?|browser_compatibility|browser_support|supported_browsers|cross_browser(?:_.*)?|desktop_and_mobile_browsers|device_compatibility|device_support|supported_devices|desktop_tablet_mobile(?:_.*)?|platforms?|target_platforms|platform_support|launch_platform|release_platform|mobile_platform|target_os|android_only|ios_only|cross_platform|os_support|operating_system(?:_.*)?|runtime_environment|responsive_design|responsive_compatibility|accessibility)$/i;
const PAYMENT_INTEGRATION_FIELD_RE =
  /^(?:payment|payment_method|payment_acceptance|payment_provider|payment_gateway|payment_processor|online_payment|online_card_payments|card_payment|cash_on_delivery|pay_at_venue|pay_at_clinic|in_person_payment|checkout|checkout_payment)$/i;
const PAYMENT_OR_EXTERNAL_TEXT_RE =
  /\b(?:payment|stripe|razorpay|paypal|square|braintree|adyen|paddle|gateway|checkout|third[- ]party\s+api|external\s+api|webhook|crm|erp)\b/i;
const TECH_COMPAT_TEXT_RE =
  /\b(?:desktop|tablet|mobile\s+(?:devices?|browsers?)|chrome|firefox|safari|edge|browsers?|responsive|screen\s+sizes?|operating\s+systems?|ios|android|windows|macos|linux|language\s+support|multilingual|accessibility|wcag)\b/i;
const RESPONSIBILITY_FIELD_RE =
  /^(?:domain|hosting|client_supplied_domain|content_ownership|client_responsibility|vendor_responsibility)$/i;
const SCOPE_DELIVERY_IDS = ['scope', 'timeline', 'budget', 'deliverables', 'acceptance'];

const REPLACEMENT_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'have',
  'been',
  'will',
  'should',
  'would',
  'could',
  'now',
  'later',
  'client',
  'revision',
  'decision',
  'instead',
  'replaced',
  'superseded',
  'sent',
  'send',
  'sending',
  'only',
  'phase',
  'version',
  'website',
  'are',
  'was',
  'were',
  'has',
  'had',
  'earlier',
  'discussed',
  'but',
  'not',
]);

function normalizeKeywordToken(word) {
  const lower = word.toLowerCase();
  if (lower.length > 4 && lower.endsWith('s')) {
    return lower.slice(0, -1);
  }
  return lower;
}

function extractReplacementKeywords(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return [];
  }
  const tokens = text.match(/[A-Za-z0-9]{3,}/g) ?? [];
  const seen = new Set();
  const result = [];
  for (const raw of tokens) {
    const normalized = normalizeKeywordToken(raw);
    if (REPLACEMENT_STOPWORDS.has(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

function extractExplicitReplacementClause(item) {
  const evidence = typeof item?.evidence === 'string' ? item.evidence : '';
  const reason = typeof item?.reason === 'string' ? item.reason : '';

  const evidenceMatch = evidence.match(
    /(?:replaced(?:\s+with|\s+by)?\s*:?|instead\s*,?\s*|now\s+)(.+)$/i
  );
  if (evidenceMatch && evidenceMatch[1]) {
    const keywords = extractReplacementKeywords(evidenceMatch[1]);
    if (keywords.length > 0) {
      return keywords;
    }
  }

  const reasonMatch = reason.match(/(?:superseded\s+by|replaced\s+by)\s*:?\s*(.+)$/i);
  if (reasonMatch && reasonMatch[1]) {
    const keywords = extractReplacementKeywords(reasonMatch[1]);
    if (keywords.length > 0) {
      return keywords;
    }
  }

  return [];
}

function resolveDisplayReplacementForSuperseded(item, confirmedItems) {
  if (!item || item.edited) {
    return null;
  }

  if (item.replacementValue) {
    const linked = confirmedItems.filter(
      (c) =>
        c.text === item.replacementValue ||
        (item.replacementEvidence && c.evidence === item.replacementEvidence)
    );
    return {
      targetItemId: linked.length === 1 ? linked[0].id : null,
      targetText: item.replacementValue,
      replaceGenericText: false,
    };
  }

  if (!/Replaced by:\s*later client revision/i.test(item.text ?? '')) {
    return null;
  }

  const replacementKeywords = extractExplicitReplacementClause(item);
  if (replacementKeywords.length === 0) {
    return null;
  }

  const supersededKeywords = extractReplacementKeywords(
    `${item.text.replace(/—\s*Replaced by:.*$/i, '')} ${item.evidence ?? ''}`
  );
  const retiredKeywords = supersededKeywords.filter(
    (kw) => !replacementKeywords.includes(kw) && ['sms', 'cash', 'card', 'online'].includes(kw)
  );

  const matches = confirmedItems.filter((candidate) => {
    if (candidate.status !== 'confirmed' || candidate.disposition !== 'requested') {
      return false;
    }
    const candidateTokens = new Set(
      extractReplacementKeywords(`${candidate.text} ${candidate.evidence ?? ''}`)
    );
    const hasAllReplacement = replacementKeywords.every((kw) => candidateTokens.has(kw));
    if (!hasAllReplacement) {
      return false;
    }
    const hasRetiredChannel = retiredKeywords.some((kw) => candidateTokens.has(kw));
    return !hasRetiredChannel;
  });

  if (matches.length !== 1) {
    return null;
  }

  return {
    targetItemId: matches[0].id,
    targetText: matches[0].text,
    replaceGenericText: true,
  };
}

/**
 * Build display sections for the Brief Editor and exports, cleanly organizing
 * Scope & Delivery, Functional Requirements, Permissions & Restrictions,
 * Payment & Integrations, Technical / Compatibility Requirements, and
 * Responsibilities & Assets without duplicating items or breaking edit IDs.
 *
 * @param {object} brief
 * @returns {Array<object>}
 */
export function getBriefDisplaySections(brief) {
  if (!brief || !Array.isArray(brief.sections)) {
    return [];
  }

  const sectionsById = new Map(brief.sections.map((s) => [s.id, s]));
  const display = [];

  // 1. Scope & Delivery (budget, timeline, project scope, deliverables, acceptance)
  const scopeDeliveryItems = [];
  for (const srcId of SCOPE_DELIVERY_IDS) {
    const sec = sectionsById.get(srcId);
    if (!sec) continue;
    for (const item of sec.items) {
      scopeDeliveryItems.push({ ...item, sourceSectionId: srcId });
    }
  }
  const baseScopeSection = sectionsById.get('scope');
  display.push({
    id: 'scope_delivery',
    title: 'Scope & Delivery',
    items: scopeDeliveryItems,
    sourceFindingIds: [...new Set(scopeDeliveryItems.flatMap((i) => i.sourceFindingIds ?? []))],
    placeholder:
      scopeDeliveryItems.length === 0
        ? baseScopeSection?.placeholder || 'To be confirmed.'
        : null,
  });

  // 2. Partition Functional Requirements cleanly into Functional, Payment & Integrations,
  //    Technical / Compatibility Requirements, and any stray domain/hosting items
  const functionalSection = sectionsById.get('functional');
  const coreFunctionalItems = [];
  const paymentIntegrationItems = [];
  const technicalItems = [];
  const movedResponsibilityItems = [];

  if (functionalSection) {
    for (const item of functionalSection.items) {
      const field = item.field ?? '';
      const combined = `${item.text ?? ''} ${item.evidence ?? ''}`;
      const isCompatibilityItem =
        TECH_COMPAT_FIELD_RE.test(field) ||
        item.category === 'constraint' ||
        (item.category === 'technology' &&
          !PAYMENT_INTEGRATION_FIELD_RE.test(field) &&
          TECH_COMPAT_TEXT_RE.test(combined) &&
          !PAYMENT_OR_EXTERNAL_TEXT_RE.test(combined));

      if (RESPONSIBILITY_FIELD_RE.test(field)) {
        movedResponsibilityItems.push({ ...item, sourceSectionId: 'functional' });
      } else if (isCompatibilityItem) {
        technicalItems.push({ ...item, sourceSectionId: 'functional' });
      } else if (
        item.category === 'payment' ||
        PAYMENT_INTEGRATION_FIELD_RE.test(field) ||
        (item.category === 'technology' && !/^shipping(?:_.*)?$/i.test(field))
      ) {
        paymentIntegrationItems.push({ ...item, sourceSectionId: 'functional' });
      } else {
        coreFunctionalItems.push({ ...item, sourceSectionId: 'functional' });
      }
    }

    display.push({
      ...functionalSection,
      items: coreFunctionalItems,
      placeholder: coreFunctionalItems.length === 0 ? 'To be confirmed.' : null,
    });
  }

  // 3. Permissions & Restrictions
  const permissionsSection = sectionsById.get('permissions');
  if (permissionsSection) {
    display.push({
      ...permissionsSection,
      items: permissionsSection.items.map((item) => ({
        ...item,
        sourceSectionId: 'permissions',
      })),
    });
  }

  // 4. Payment & Integrations
  if (paymentIntegrationItems.length > 0) {
    display.push({
      id: 'payment_integrations',
      title: 'Payment & Integrations',
      items: paymentIntegrationItems,
      sourceFindingIds: [
        ...new Set(paymentIntegrationItems.flatMap((i) => i.sourceFindingIds ?? [])),
      ],
      placeholder: null,
    });
  }

  // 5. Technical / Compatibility Requirements
  if (technicalItems.length > 0) {
    display.push({
      id: 'technical',
      title: 'Technical / Compatibility Requirements',
      items: technicalItems,
      sourceFindingIds: [...new Set(technicalItems.flatMap((i) => i.sourceFindingIds ?? []))],
      placeholder: null,
    });
  }

  // 6. Design Requirements
  const designSection = sectionsById.get('design');
  if (designSection) {
    display.push({
      ...designSection,
      items: designSection.items.map((item) => ({ ...item, sourceSectionId: 'design' })),
    });
  }

  // 7. Responsibilities & Assets
  const respSection = sectionsById.get('responsibilities');
  if (respSection || movedResponsibilityItems.length > 0) {
    const combinedRespItems = [
      ...(respSection?.items ?? []).map((item) => ({
        ...item,
        sourceSectionId: 'responsibilities',
      })),
      ...movedResponsibilityItems,
    ];
    display.push({
      id: 'responsibilities',
      title: 'Responsibilities & Assets',
      items: combinedRespItems,
      sourceFindingIds: [...new Set(combinedRespItems.flatMap((i) => i.sourceFindingIds ?? []))],
      placeholder: combinedRespItems.length === 0 ? 'To be confirmed.' : null,
    });
  }

  // 8. Exclusions, Superseded, Deferred, Unresolved, Needs Review
  const confirmedPool = display
    .filter((sec) => CONFIRMED_SECTION_IDS.has(sec.id) || ['scope_delivery', 'payment_integrations', 'technical'].includes(sec.id))
    .flatMap((sec) => sec.items ?? []);

  for (const tailId of ['exclusions', 'superseded', 'deferred', 'unresolved', 'review']) {
    const section = sectionsById.get(tailId);
    if (!section) continue;
    if ((tailId === 'superseded' || tailId === 'deferred') && section.items.length === 0) {
      continue;
    }
    display.push({
      ...section,
      items: section.items.map((item) => {
        if (tailId !== 'superseded') {
          return { ...item, sourceSectionId: tailId };
        }
        const resolved = resolveDisplayReplacementForSuperseded(item, confirmedPool);
        if (!resolved) {
          return { ...item, sourceSectionId: tailId };
        }
        return {
          ...item,
          sourceSectionId: tailId,
          text: resolved.replaceGenericText
            ? item.text.replace(
                /—\s*Replaced by:\s*later client revision/i,
                `— Replaced by: ${resolved.targetText}`
              )
            : item.text,
          replacementTargetItemId: resolved.targetItemId,
          replacementTargetText: resolved.targetText,
        };
      }),
    });
  }

  return display;
}

function formatBriefItemLine(item) {
  const editedTag = item.edited
    ? ` [Edited by you — Original generated: "${item.generatedText}"]`
    : '';
  let evidenceTag = '';
  if (Array.isArray(item.evidenceReferences) && item.evidenceReferences.length > 1) {
    evidenceTag = ` (Evidence: ${item.evidenceReferences.map((r) => `"${r.evidence}"`).join(', ')})`;
  } else if (item.evidence) {
    evidenceTag = ` (Evidence: "${item.evidence}")`;
  }
  return `- ${item.text}${editedTag}${evidenceTag}`;
}

/**
 * Format the full editable brief into structured Markdown/plain text for clipboard export.
 *
 * @param {object} brief
 * @returns {string}
 */
export function formatFullBriefText(brief) {
  if (!brief) {
    return '';
  }

  const lines = [
    `# ${brief.title || 'Project Brief'}`,
    '',
    '## Project Overview',
    brief.overview || 'To be confirmed.',
    '',
  ];

  for (const section of getBriefDisplaySections(brief)) {
    lines.push(`## ${section.title}`);
    if (section.items.length === 0) {
      lines.push(section.placeholder || 'To be confirmed.');
    } else {
      for (const item of section.items) {
        lines.push(formatBriefItemLine(item));
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

/**
 * Format prioritized client questions for clipboard export.
 *
 * @param {Array<object>} questions
 * @returns {string}
 */
export function formatQuestionsText(questions = []) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return '';
  }

  const lines = ['# Client Clarification Questions', ''];
  questions.forEach((q, idx) => {
    lines.push(
      `${idx + 1}. [${q.priority.toUpperCase()} | Impact ${q.impactScore}] ${q.question}`
    );
    lines.push(`   Why it matters: ${q.reason}`);
  });

  return lines.join('\n').trim();
}

/**
 * Format ONLY confirmed brief sections for clipboard export (never exclusions or unresolved).
 *
 * @param {object} brief
 * @returns {string}
 */
export function formatConfirmedScopeText(brief) {
  if (!brief) {
    return '';
  }

  const lines = [`# ${brief.title || 'Project Brief'} — Confirmed Scope`, ''];
  let hasAnyItem = false;

  const CONFIRMED_DISPLAY_IDS = new Set([
    ...CONFIRMED_SECTION_IDS,
    'scope_delivery',
    'payment_integrations',
    'technical',
  ]);
  for (const section of getBriefDisplaySections(brief)) {
    if (!CONFIRMED_DISPLAY_IDS.has(section.id)) {
      continue;
    }

    lines.push(`## ${section.title}`);
    if (section.items.length === 0) {
      lines.push('To be confirmed.');
    } else {
      hasAnyItem = true;
      for (const item of section.items) {
        lines.push(formatBriefItemLine(item));
      }
    }
    lines.push('');
  }

  if (!hasAnyItem) {
    lines.push('No confirmed items yet.');
  }

  return lines.join('\n').trim();
}

/**
 * Format unresolved (To Be Confirmed) and Needs Human Review items as a checklist.
 *
 * @param {object} brief
 * @returns {string}
 */
export function formatUnresolvedChecklistText(brief) {
  if (!brief || !Array.isArray(brief.sections)) {
    return '';
  }

  const targetSections = brief.sections.filter(
    (s) => s.id === 'unresolved' || s.id === 'review'
  );
  const lines = [`# ${brief.title || 'Project Brief'} — Unresolved Checklist`, ''];

  let total = 0;
  for (const section of targetSections) {
    lines.push(`## ${section.title}`);
    if (section.items.length === 0) {
      lines.push('None.');
    } else {
      for (const item of section.items) {
        total += 1;
        lines.push(`- [ ] [${item.status.toUpperCase()}] ${item.text}`);
        if (item.reason) {
          lines.push(`      Reason: ${item.reason}`);
        }
      }
    }
    lines.push('');
  }

  return total === 0 ? '' : lines.join('\n').trim();
}

/**
 * Validate a persisted workspace payload restored from localStorage.
 * Rejects malformed or outdated shapes safely.
 *
 * @param {unknown} stored
 * @returns {boolean}
 */
export function isValidStoredWorkspace(stored) {
  if (!stored || typeof stored !== 'object') {
    return false;
  }
  if (stored.version !== 1 || typeof stored.rawRequest !== 'string') {
    return false;
  }
  if (
    stored.inputMode !== undefined &&
    stored.inputMode !== 'single' &&
    stored.inputMode !== 'conversation'
  ) {
    return false;
  }
  if (stored.conversationMessages !== undefined) {
    if (
      !Array.isArray(stored.conversationMessages) ||
      stored.conversationMessages.some(
        (m) => !m || typeof m !== 'object' || typeof m.text !== 'string'
      )
    ) {
      return false;
    }
  }
  if (stored.analysis !== null) {
    if (
      typeof stored.analysis !== 'object' ||
      !Array.isArray(stored.analysis.findings) ||
      !Array.isArray(stored.analysis.missing) ||
      !Array.isArray(stored.analysis.questions) ||
      !stored.analysis.generatedBrief ||
      !Array.isArray(stored.analysis.generatedBrief.sections)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Migrate and normalize a validated stored workspace payload (v1 single-message
 * or conversation-enabled workspace) with safe defaults.
 *
 * @param {object} stored
 * @returns {{
 *   rawRequest: string,
 *   analysis: object | null,
 *   inputMode: 'single' | 'conversation',
 *   conversationMessages: Array<object>,
 *   conversationMeta: object | null,
 *   savedAt: string | null
 * } | null}
 */
export function normalizeStoredWorkspace(stored) {
  if (!isValidStoredWorkspace(stored)) {
    return null;
  }

  return {
    rawRequest: stored.rawRequest,
    analysis: stored.analysis,
    inputMode: stored.inputMode === 'conversation' ? 'conversation' : 'single',
    conversationMessages: Array.isArray(stored.conversationMessages)
      ? stored.conversationMessages.map((msg, index) => ({
          id:
            typeof msg.id === 'string' && msg.id.trim().length > 0
              ? msg.id
              : `msg-${index + 1}`,
          speaker: typeof msg.speaker === 'string' ? msg.speaker : 'client',
          timestamp: typeof msg.timestamp === 'string' ? msg.timestamp : '',
          text: msg.text,
        }))
      : [],
    conversationMeta:
      stored.conversationMeta && typeof stored.conversationMeta === 'object'
        ? stored.conversationMeta
        : stored.analysis?.conversationMeta ?? null,
    savedAt: stored.savedAt ?? null,
  };
}
