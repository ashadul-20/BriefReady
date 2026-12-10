import { CONFIRMED_SECTION_IDS, editBriefItem } from '../analysis/generateBrief.js';

export const MAX_REQUEST_LENGTH = 25000;

const PROJECT_TYPE_LABELS = {
  portfolio: 'Portfolio Website',
  business_website: 'Business Website',
  ecommerce: 'E-commerce Store',
  dashboard: 'Analytics / Metrics Dashboard',
  mobile_app: 'Mobile Application',
  web_application: 'Web Application',
  api_backend: 'API / Backend',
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
  return types.map((type) => PROJECT_TYPE_LABELS[type] ?? type).join(' + ');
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

  const unclear = findings.filter((f) => f.status === 'unclear');
  const needsReview = blocked.filter((f) => f.status === 'needs_review');

  return {
    projectTypeLabel: formatProjectTypes(analysis.projectClassification),
    projectNeedsReview: Boolean(analysis.projectClassification?.needsReview),
    validationValid: Boolean(analysis.validation?.valid),
    validationErrors: analysis.validation?.errors ?? [],
    counts: {
      total: findings.length + missing.length,
      confirmed: confirmed.length,
      unclear: unclear.length,
      missing: missing.length,
      needsReview: needsReview.length,
      rejected: rejected.length,
      questions: questions.length,
    },
    groupedFindings: {
      confirmed,
      unclear,
      missing,
      needsReview,
      rejected,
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

/**
 * Build display sections for the Brief Editor, surfacing a Payment & Integrations
 * view when confirmed payment or technology items are present while preserving
 * each item's underlying `sourceSectionId` for safe editing.
 *
 * @param {object} brief
 * @returns {Array<object>}
 */
export function getBriefDisplaySections(brief) {
  if (!brief || !Array.isArray(brief.sections)) {
    return [];
  }

  const display = [];
  for (const section of brief.sections) {
    if (section.id === 'functional') {
      const coreItems = [];
      const integrationItems = [];

      for (const item of section.items) {
        if (item.category === 'payment' || item.category === 'technology') {
          integrationItems.push({ ...item, sourceSectionId: 'functional' });
        } else {
          coreItems.push({ ...item, sourceSectionId: 'functional' });
        }
      }

      display.push({
        ...section,
        items: coreItems,
        placeholder: coreItems.length === 0 ? 'To be confirmed.' : null,
      });

      if (integrationItems.length > 0) {
        display.push({
          id: 'payment_integrations',
          title: 'Payment & Integrations',
          items: integrationItems,
          sourceFindingIds: [
            ...new Set(integrationItems.flatMap((i) => i.sourceFindingIds ?? [])),
          ],
          placeholder: null,
        });
      }
      continue;
    }

    display.push({
      ...section,
      items: section.items.map((item) => ({
        ...item,
        sourceSectionId: section.id,
      })),
    });
  }

  return display;
}

function formatBriefItemLine(item) {
  const editedTag = item.edited
    ? ` [Edited by you — Original generated: "${item.generatedText}"]`
    : '';
  const evidenceTag = item.evidence ? ` (Evidence: "${item.evidence}")` : '';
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

  for (const section of getBriefDisplaySections(brief)) {
    const baseId = section.id === 'payment_integrations' ? 'functional' : section.id;
    if (!CONFIRMED_SECTION_IDS.has(baseId)) {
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
