export const BRIEF_SECTIONS = [
  {
    key: 'objectives',
    title: 'Project Objectives',
    emptyText: 'No objectives extracted yet.',
  },
  {
    key: 'deliverables',
    title: 'Key Deliverables',
    emptyText: 'No deliverables extracted yet.',
  },
  {
    key: 'constraints',
    title: 'Constraints & Timeline',
    emptyText: 'No constraints or timeline details extracted yet.',
  },
  {
    key: 'openQuestions',
    title: 'Open Questions & Ambiguities',
    emptyText: 'No ambiguities flagged yet.',
  },
];

/**
 * Create an empty structured brief conforming to the BriefReady contract.
 * @param {string} [rawRequest='']
 * @returns {object}
 */
export function createEmptyBrief(rawRequest = '') {
  return {
    version: 1,
    status: 'idle',
    rawRequest,
    generatedAt: null,
    summary: '',
    clauses: [],
    projectClassification: {
      primaryType: 'unknown',
      types: ['unknown'],
      isMultiType: false,
      status: 'idle',
      needsReview: false,
      evidence: [],
      reason: '',
    },
    findings: [],
    missing: [],
    questions: [],
    firewall: {
      acceptedConfirmed: [],
      excludedItems: [],
      rejectedFindings: [],
      blockedFindings: [],
      supersededFindings: [],
      deferredFindings: [],
      validationIssues: [],
    },
    generatedBrief: null,
    validation: null,
    analysisMeta: {
      source: 'deterministic_fallback',
      model: null,
      usage: null,
      label: 'Deterministic Local Analysis',
      fallbackReason: null,
      rejectedAiCount: 0,
      promptInjectionNeutralized: false,
    },
    sections: {
      objectives: [],
      deliverables: [],
      constraints: [],
      openQuestions: [],
    },
    evidence: [],
  };
}
