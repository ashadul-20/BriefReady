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

/**
 * Full BriefReady analysis pipeline:
 * Clause Splitter -> Requirement Extractor -> Project Classifier ->
 * Four-State Classification -> Missing Detection -> Question Generation ->
 * Impact Prioritization -> Assumption Firewall -> Brief Generation -> Output Validation.
 *
 * @param {string} rawRequest
 * @returns {object}
 */
export function analyzeRequest(rawRequest) {
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const normalizedText = normalizeRequestText(sourceText);
  const brief = createEmptyBrief(sourceText);

  if (!normalizedText) {
    return brief;
  }

  const clauses = splitClauses(sourceText);
  const extractedFindings = extractRequirements(sourceText, clauses);
  const projectClassification = classifyProject(extractedFindings, sourceText);
  const findings = classifyRequirements(extractedFindings, sourceText, clauses);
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
  };
}
