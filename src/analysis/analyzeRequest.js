import { countLines, normalizeRequestText } from '../utils/text.js';
import { runAssumptionFirewall } from './assumptionFirewall.js';
import { createEmptyBrief } from './briefSchema.js';
import { classifyProject } from './classifyProject.js';
import { classifyRequirements } from './classifyRequirements.js';
import { detectMissingRequirements } from './detectMissingRequirements.js';
import { extractRequirements } from './extractRequirements.js';
import { generateBrief } from './generateBrief.js';
import { generateQuestions } from './generateQuestions.js';
import { prioritizeQuestions } from './impactPrioritizer.js';
import { splitClauses } from './splitClauses.js';
import { validateBriefOutput } from './validateBrief.js';
import {
  applyConversationAttribution,
  filterHeaderClauses,
  reconcileConversationCorrections,
} from './conversationIntelligence.js';

/**
 * Run downstream BriefReady pipeline stages cleanly from validated classification + findings.
 * Shared by both deterministic fallback analysis and Gemini-reconciled analysis.
 *
 * @param {{
 *   rawRequest: string,
 *   clauses?: Array<object>,
 *   projectClassification: object,
 *   findings: Array<object>,
 *   analysisMeta?: object
 * }} params
 * @returns {object}
 */
export function finalizePipelineAnalysis({
  rawRequest,
  clauses = [],
  projectClassification,
  findings = [],
  analysisMeta = null,
  conversationMeta = null,
}) {
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const normalizedText = normalizeRequestText(sourceText);
  const brief = createEmptyBrief(sourceText);

  const missing = detectMissingRequirements(projectClassification, findings);
  const rawQuestions = generateQuestions(
    { projectClassification, findings, missing },
    { prioritize: false }
  );
  const questions = prioritizeQuestions(rawQuestions);
  const firewall = runAssumptionFirewall({
    findings,
    missing,
    rawRequest: sourceText,
    conversationMeta,
  });
  const rawBrief = generateBrief({
    projectClassification,
    firewall,
    missing,
  });
  const validation = validateBriefOutput({
    brief: rawBrief,
    firewall,
    missing,
    rawRequest: sourceText,
  });

  const resolvedMeta = analysisMeta ?? {
    source: 'deterministic_fallback',
    model: null,
    label: 'Deterministic Local Analysis',
    fallbackReason: null,
    rejectedAiCount: 0,
    promptInjectionNeutralized: findings.some((f) => Boolean(f.isPromptInjection)),
  };

  return {
    ...brief,
    status: 'placeholder',
    generatedAt: new Date().toISOString(),
    summary: `Captured ${clauses.length} clause(s), ${firewall.acceptedConfirmed.length} confirmed item(s), ${firewall.excludedItems.length} exclusion(s), ${missing.length} missing item(s), and ${questions.length} prioritized question(s) across ${countLines(normalizedText)} line(s).`,
    clauses,
    projectClassification,
    findings,
    missing,
    questions,
    firewall,
    generatedBrief: validation.safeBrief,
    validation,
    analysisMeta: resolvedMeta,
    ...(conversationMeta ? { conversationMeta } : {}),
  };
}

/**
 * Full BriefReady analysis pipeline:
 * Clause Splitter -> Requirement Extractor -> Project Classifier ->
 * Four-State Classification -> Missing Detection -> Question Generation ->
 * Impact Prioritization -> Assumption Firewall -> Brief Generation -> Output Validation.
 *
 * @param {string} rawRequest
 * @returns {object}
 */
export function analyzeRequest(rawRequest, options = {}) {
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const normalizedText = normalizeRequestText(sourceText);
  const brief = createEmptyBrief(sourceText);
  const conversationMeta = options?.conversationMeta ?? null;
  const messageSpans = Array.isArray(conversationMeta?.messageSpans)
    ? conversationMeta.messageSpans
    : [];

  if (!normalizedText) {
    return brief;
  }

  const rawClauses = splitClauses(sourceText);
  const clauses =
    messageSpans.length > 0 ? filterHeaderClauses(rawClauses, messageSpans) : rawClauses;
  const extractedFindings = extractRequirements(sourceText, clauses);
  const projectClassification = classifyProject(extractedFindings, sourceText);
  const classifiedFindings = classifyRequirements(extractedFindings, sourceText, clauses);
  const findings =
    messageSpans.length > 0
      ? reconcileConversationCorrections(
          applyConversationAttribution(classifiedFindings, messageSpans, sourceText),
          messageSpans,
          sourceText
        )
      : classifiedFindings;

  return finalizePipelineAnalysis({
    rawRequest: sourceText,
    clauses,
    projectClassification,
    findings,
    conversationMeta,
  });
}
