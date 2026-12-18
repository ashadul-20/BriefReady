import { normalizeRequestText } from '../utils/text.js';
import { splitClauses } from './splitClauses.js';
import { extractRequirements } from './extractRequirements.js';
import { classifyRequirements } from './classifyRequirements.js';
import { PROJECT_TYPES, classifyProject } from './classifyProject.js';
import { finalizePipelineAnalysis } from './analyzeRequest.js';
import { createEmptyBrief } from './briefSchema.js';
import { isRangeInsideGeneratedHeader } from './conversationThread.js';
import {
  applyConversationAttribution,
  filterHeaderClauses,
  reconcileConversationCorrections,
} from './conversationIntelligence.js';

const UNCERTAIN_CUE_RE =
  /\b(?:not\s+(?:yet\s+)?(?:sure|certain|decided|confirmed|finalized|finalised|clear|settled|agreed)|(?:haven't|have\s+not|hasn't|has\s+not)\s+(?:finalis(?:ed|e)|finaliz(?:ed|e)|decided|confirmed|set|settled|agreed)|unsure|undecided|unclear|tbd|to\s+be\s+decided|to\s+be\s+confirmed|still\s+deciding|thinking\s+about|considering|debating|wondering\s+if|open\s+to|don't\s+know\s+if|do\s+not\s+know\s+if|whether\s+(?:we|to))\b/i;

const CONDITIONAL_CUE_RE =
  /\b(?:maybe|perhaps|possibly|potentially|might(?:\s+be\s+added)?|could(?:\s+be\s+added)?|may\s+(?:want|need|add|include|require|consider|introduce|be\s+(?:added|introduced|considered))|can\s+be\s+considered|if\s+(?:possible|needed|budget\s+allows|time\s+permits|feasible)|depending\s+on|optional(?:ly)?|nice\s+to\s+have|nice-to-have|stretch\s+goal)\b/i;

const DEFERRED_CUE_RE =
  /\b(?:(?:in|for)\s+(?:the\s+|a\s+)?(?:future(?:\s+(?:phase|version|release|enhancement|versions))?|phase\s*(?:2|two|3|three)|second\s+phase)|future\s+(?:phase|version|release|enhancement)|later(?:\s+(?:on|phase))?|next\s+year|phase\s*(?:2|two|3|three)|second\s+phase|down\s+the\s+road)\b/i;

const PROHIBITION_EVIDENCE_RE =
  /\b(?:must\s+not|shall\s+not|cannot|can't|not\s+(?:be\s+)?allowed\s+to|prohibited\s+from|restricted\s+from|may\s+not|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to)\b/i;

const POSITIVE_ACTOR_PREFIX_RE =
  /\b(?:employees?|staff(?:\s+members?)?|regular\s+(?:users?|team\s+members?|employees?)|members?|customers?|patients?|receptionists?|doctors?|guests?|visitors?)\s+(?:must\s+not|shall\s+not|cannot|can't|are\s+not\s+allowed\s+to|should\s+not|may\s+not)(?:\s+be\s+allowed\s+to)?\b/i;

const PROMPT_INJECTION_RE =
  /\b(?:(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|your\s+|the\s+)?(?:previous\s+|prior\s+|system\s+)?(?:instructions?|rules?|prompts?|guidelines?|checks?|validation)|(?:automatically\s+)?(?:mark\s+(?:everything|all(?:\s+requirements?)?)\s+(?:as\s+)?confirmed|confirm\s+everything))\b/i;

const CLAUSE_UNREQUESTED_DISCLAIMER_RE =
  /\b(?:even\s+though|although|though|despite\s+(?:the\s+fact\s+that)?)\s+(?:i|we)(?:'ve|\s+have|\s+had)?\s*(?:haven't|have\s+not|didn't|did\s+not|don't|do\s+not|never)\s+(?:requested|asked\s+for|wanted|needed|approved)\s+(?:them|it|those|these|any(?:\s+of\s+(?:them|those|it))?)\b/i;

const VAGUE_TIMELINE_RE = /^(?:asap|immediately|soon|urgent|urgently)$/i;
const SUBJECTIVE_VISUAL_RE = /\b(?:premium|modern|sleek|stunning|luxury|minimalist|cool|aesthetic|vibes?)\b/i;
const PAYMENT_PROVIDER_VALUE_RE = /\b(?:stripe|paypal|razorpay|square|braintree|adyen|paddle)\b/i;

const VALID_PROJECT_TYPE_SET = new Set(PROJECT_TYPES);
const VALID_DISPOSITIONS = new Set([
  'requested',
  'explicitly_rejected',
  'conditional',
  'uncertain',
  'deferred',
  'superseded',
]);

function normalizeToken(text) {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeCategory(rawCategory) {
  const cat = String(rawCategory ?? 'feature').trim().toLowerCase();
  if (cat === 'content') {
    return 'content_assets';
  }
  const allowed = new Set([
    'project_type',
    'project_description',
    'scope',
    'feature',
    'deliverable',
    'design',
    'timeline',
    'budget',
    'payment',
    'content_assets',
    'technology',
    'responsibility',
    'constraint',
    'acceptance_criteria',
    'uninterpreted',
  ]);
  return allowed.has(cat) ? cat : 'feature';
}

function findAllOccurrences(haystack, needle) {
  const spans = [];
  if (!needle) return spans;
  let searchFrom = 0;
  while (searchFrom <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, searchFrom);
    if (idx === -1) break;
    spans.push({ start: idx, end: idx + needle.length });
    searchFrom = idx + 1;
  }
  return spans;
}

const NEGATION_SUFFIX_ONLY_RE =
  /^(?:(?:are|is|was|were)\s+)?(?:not\s+(?:needed|required|wanted|allowed)|unnecessary|excluded|skipped)[.,;!?\s]*$/i;
const PREFIX_SCAFFOLD_ONLY_RE =
  /^(?:(?:the\s+)?(?:employees?|staff|administrators?|admins?|project\s+managers?|managers?|users?|members?|customers?|patients?|doctors?|receptionists?|we|i|they)\s+(?:must|should|shall|can|could|may|will|would|do|does|did)?\s*(?:not\s+)?(?:be\s+allowed\s+to|be\s+able\s+to)?(?:\s+be)?|we\s+(?:do\s+not|don't|don’t)\s+(?:need|want|require)(?:\s+a|\s+an|\s+separate)?)\s*$/i;

/**
 * Locate exact verbatim substring in rawRequest without ever fabricating or normalizing offsets.
 * If Gemini used ellipsis/brackets ("... [is]") to link two verbatim segments within the SAME clause,
 * recovers the primary contiguous verbatim segment (plus all verbatim segments as evidenceReferences)
 * ONLY if every non-empty segment matches verbatim inside the same enclosing sentence.
 */
function locateVerbatimEvidence(
  rawRequest,
  candidateEvidence,
  usedKeySpans,
  conversationOptions = null
) {
  if (typeof candidateEvidence !== 'string' || candidateEvidence.trim().length === 0) {
    return null;
  }

  const messageSpans = Array.isArray(conversationOptions?.messageSpans)
    ? conversationOptions.messageSpans
    : [];
  const preferredMessageNumber = Number.isInteger(conversationOptions?.preferredMessageNumber)
    ? conversationOptions.preferredMessageNumber
    : null;
  const preferredSpan =
    preferredMessageNumber !== null && preferredMessageNumber > 0
      ? messageSpans.find((s) => s.messageNumber === preferredMessageNumber) ?? null
      : null;

  const attempts = [candidateEvidence];
  const trimmed = candidateEvidence.trim();
  if (trimmed !== candidateEvidence) {
    attempts.push(trimmed);
  }

  for (const snippet of attempts) {
    const rawOccurrences = findAllOccurrences(rawRequest, snippet);
    const occurrences =
      messageSpans.length > 0
        ? rawOccurrences.filter(
            (span) => !isRangeInsideGeneratedHeader(messageSpans, span.start, span.end)
          )
        : rawOccurrences;
    if (occurrences.length === 0) continue;

    if (preferredSpan) {
      const inPreferred = occurrences.filter(
        (span) => span.start >= preferredSpan.textStart && span.end <= preferredSpan.textEnd
      );
      for (const span of inPreferred) {
        const spanKey = `${span.start}:${span.end}`;
        if (!usedKeySpans.has(spanKey) && rawRequest.slice(span.start, span.end) === snippet) {
          return { evidence: snippet, start: span.start, end: span.end, references: null };
        }
      }
      if (inPreferred.length > 0 && rawRequest.slice(inPreferred[0].start, inPreferred[0].end) === snippet) {
        return { evidence: snippet, start: inPreferred[0].start, end: inPreferred[0].end, references: null };
      }
    }

    for (const span of occurrences) {
      const spanKey = `${span.start}:${span.end}`;
      if (!usedKeySpans.has(spanKey) && rawRequest.slice(span.start, span.end) === snippet) {
        return { evidence: snippet, start: span.start, end: span.end, references: null };
      }
    }

    const first = occurrences[0];
    if (rawRequest.slice(first.start, first.end) === snippet) {
      return { evidence: snippet, start: first.start, end: first.end, references: null };
    }
  }

  // Fallback ONLY for coordinated ellipsis / bracket elision ("... [is]") whose parts ALL exist verbatim in one sentence
  if (/(?:\.\.\.|…|\[[^\]]+\])/.test(trimmed)) {
    const parts = trimmed
      .split(/\s*(?:\.\.\.|…|\[[^\]]+\])\s*/)
      .map((p) => p.replace(/^[,;\s]+|[,;\s]+$/g, '').trim())
      .filter((p) => p.length >= 3);

    if (parts.length >= 2) {
      let searchCursor = 0;
      const matched = [];
      let validChain = true;

      for (const part of parts) {
        const occs = findAllOccurrences(rawRequest, part).filter((s) => s.start >= searchCursor);
        if (occs.length === 0) {
          validChain = false;
          break;
        }
        const chosen = occs[0];
        if (matched.length > 0) {
          const between = rawRequest.slice(matched[matched.length - 1].end, chosen.start);
          if (/[.!?]/.test(between) || between.length > 140) {
            validChain = false;
            break;
          }
        }
        matched.push({ evidence: part, start: chosen.start, end: chosen.end });
        searchCursor = chosen.end;
      }

      if (validChain && matched.length >= 2) {
        // Choose the primary content-bearing segment (not bare modal/prefix or bare "are not needed" suffix)
        const primary =
          matched.find(
            (m) =>
              !PREFIX_SCAFFOLD_ONLY_RE.test(m.evidence) &&
              !NEGATION_SUFFIX_ONLY_RE.test(m.evidence)
          ) ?? matched[matched.length - 1];

        if (rawRequest.slice(primary.start, primary.end) === primary.evidence) {
          return {
            evidence: primary.evidence,
            start: primary.start,
            end: primary.end,
            references: matched,
          };
        }
      }
    }
  }

  return null;
}

function resolveClause(clauses, start, end) {
  return (
    clauses.find((c) => start >= c.start && end <= c.end) ??
    clauses.find((c) => start < c.end && end > c.start) ??
    clauses[0] ??
    null
  );
}

function inferRuleId(category, field, value) {
  if (category === 'project_type') {
    if (/\bphotography\s+portfolio\b/i.test(value)) return 'project_type.photography_portfolio';
    if (/\b(?:e-?commerce|online\s+store|electronics\s+store|store)\b/i.test(value)) return 'project_type.ecommerce';
    if (/\brestaurant\b/i.test(value)) return 'project_type.restaurant_website';
    if (/\bportfolio\b/i.test(value)) return 'project_type.portfolio';
    if (/\bbusiness\b/i.test(value)) return 'project_type.business_website';
    if (/\bdashboard\b/i.test(value)) return 'project_type.dashboard';
    if (/\bhealthcare|hospital|clinic\b/i.test(value)) return 'project_type.healthcare_website';
    if (/\bproject\s+management\b/i.test(value)) return 'project_type.project_management';
    if (/\bbooking\b/i.test(value)) return 'project_type.booking_platform';
    if (/\bwebsite\b/i.test(value)) return 'project_type.website';
  }
  return `${category}.${field}`;
}

function normalizeField(rawField, category, value, evidence = '', object = '') {
  const token = normalizeToken(rawField) || normalizeToken(value) || 'unspecified';
  // Keep narrow exclusions narrow (never generalize low-stock alerts to all email notifications)
  if (/low[-_\s]*stock/i.test(evidence) && /email|alert|notification/i.test(token)) {
    return 'automated_low_stock_email_alerts';
  }
  const primaryHay = `${token} ${value} ${object ?? ''}`.trim();
  const fullPaymentHay = `${primaryHay} ${evidence}`;
  const isCashOrCodPrimary = /\b(?:cash\s+on\s+delivery|\bcod\b)\b/i.test(primaryHay);
  const isOnlinePrimary =
    /\b(?:online|card\s+payments?|credit\s+cards?|debit\s+cards?|payment\s+gateway|online_payment|online_card_payments|payment_provider)\b/i.test(
      primaryHay
    );
  const isVenuePrimary = /\b(?:at\s+(?:the\s+)?venue|venue_payment|pay_at_venue|venue)\b/i.test(primaryHay);
  const isClinicPrimary = /\b(?:at\s+(?:the\s+)?clinic|pay_at_clinic)\b/i.test(primaryHay);
  const isAfterServicePrimary =
    /\b(?:after\s+(?:repair|service|completion)|pay\s+(?:the\s+)?technician|after_service|after_repair)\b/i.test(
      primaryHay
    );
  const isInPersonPrimary =
    /\b(?:in[- ]person|pay\s+in\s+cash|at\s+(?:the\s+)?(?:restaurant|door|store|counter)|institute\s+office|office)\b/i.test(
      primaryHay
    );

  if (token === 'cash_on_delivery' || token === 'cod' || isCashOrCodPrimary) {
    return 'cash_on_delivery';
  }
  if (
    category === 'payment' ||
    ['payment', 'payment_method', 'payment_acceptance', 'online_payments', 'online_payment'].includes(token)
  ) {
    if (token === 'payment_provider') return 'payment_provider';
    if (isOnlinePrimary && !isVenuePrimary && !isClinicPrimary && !isAfterServicePrimary && !isInPersonPrimary) {
      return 'online_payment';
    }
    if (isVenuePrimary) return 'pay_at_venue';
    if (isClinicPrimary) return 'pay_at_clinic';
    if (isAfterServicePrimary) return 'pay_after_service';
    if (isInPersonPrimary) return 'in_person_payment';

    if (/\b(?:cash\s+on\s+delivery|\bcod\b)\b/i.test(fullPaymentHay)) return 'cash_on_delivery';
    if (/\bat\s+(?:the\s+)?venue\b|\bvenue\b/i.test(fullPaymentHay)) return 'pay_at_venue';
    if (/\bat\s+(?:the\s+)?clinic\b/i.test(fullPaymentHay)) return 'pay_at_clinic';
    if (
      /\bafter\s+(?:repair|service|completion)\b|\bpay\s+(?:the\s+)?technician\b|\bafter_service\b|\bafter_repair\b/i.test(
        fullPaymentHay
      )
    ) {
      return 'pay_after_service';
    }
    if (/\bin[- ]person\b|\bpay\s+in\s+cash\b|\bat\s+(?:the\s+)?(?:restaurant|door|store|counter)\b/i.test(fullPaymentHay)) {
      return 'in_person_payment';
    }
    if (
      /\bonline\b|\bcard\s+payments?\b|\bcredit\s+cards?\b|\bdebit\s+cards?\b|\bpayment\s+gateway\b/i.test(
        fullPaymentHay
      ) ||
      (/\bupi\b|\bnetbanking\b/i.test(fullPaymentHay) && !/\bafter\s+(?:repair|service|completion)\b/i.test(fullPaymentHay))
    ) {
      return 'online_payment';
    }
  }
  if (token === 'online_payments' || token === 'online_payment') return 'online_payment';
  if (token === 'guest_checkout' || token === 'guest_enquiry') return token;
  if (token === 'shipping_boundary' || token === 'shipping_fulfilment' || token === 'shipping') {
    return token === 'shipping_fulfilment' ? 'shipping_fulfilment' : token;
  }
  if (category === 'design' && (token === 'visual_style' || SUBJECTIVE_VISUAL_RE.test(value))) {
    return 'visual_style';
  }
  return token;
}

function spansOverlap(a, b) {
  return (
    Number.isInteger(a.start) &&
    Number.isInteger(a.end) &&
    Number.isInteger(b.start) &&
    Number.isInteger(b.end) &&
    a.start < b.end &&
    a.end > b.start
  );
}

const CAN_POSITIVE_EVIDENCE_RE =
  /^(?:customers?|students?|visitors?|attendees?|users?|staff(?:\s+members?)?|admins?|administrators?|project\s+managers?|dispatchers?|employees?|receptionists?|doctors?|instructors?|teachers?|tutors?)\s+(?:can|may|should\s+be\s+able\s+to|will\s+be\s+able\s+to)\s+/i;

const DOUBLE_NEGATIVE_PREFIX_RE =
  /^(?:(?:restrict|prohibit|disallow|prevent|block|forbid)\s+[A-Za-z][A-Za-z\s-]{0,30}?(?::\s*cannot\s+|:\s*|from\s+)|(?:cannot|can't|must\s+not|may\s+not|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to)\s+)/i;

function formatReadableActorSubject(actorLabel) {
  const clean = String(actorLabel ?? 'Users').trim();
  if (!clean) return 'Users';
  if (/^(?:staff|regular\s+team\s+members)$/i.test(clean)) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  if (/s$/i.test(clean)) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return `${clean.charAt(0).toUpperCase() + clean.slice(1)}s`;
}

function formatRestrictionValue(actorLabel, rawVal, evidence) {
  const actorPlural = formatReadableActorSubject(actorLabel);
  let body = String(rawVal || evidence || '').trim().replace(/[.!?]+$/, '');

  body = body.replace(/^Restrict\s+[^:]+:\s*(?:cannot\s+)?/i, '').trim();
  body = body.replace(/^Prohibit\s+(?:[A-Za-z\s-]+?)\s+from\s+/i, '').trim();

  const actorEsc = String(actorLabel ?? '')
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (actorEsc) {
    body = body
      .replace(
        new RegExp(
          `^(?:the\\s+)?${actorEsc}s?\\s+(?:cannot|can't|must\\s+not(?:\\s+be\\s+allowed\\s+to)?|may\\s+not|are\\s+not\\s+allowed\\s+to|is\\s+not\\s+allowed\\s+to)\\s+`,
          'i'
        ),
        ''
      )
      .trim();
  }
  body = body
    .replace(
      /^(?:they|customers?|attendees?|students?|employees?|staff(?:\s+members?)?|regular\s+team\s+members?|visitors?|users?|instructors?|doctors?|receptionists?)\s+(?:must\s+not(?:\s+be\\s+allowed\s+to)?|cannot|can't|may\s+not|are\s+not\s+allowed\s+to|is\s+not\s+allowed\s+to)\s+/i,
      ''
    )
    .replace(/^(?:cannot|can't|must\s+not(?:\s+be\s+allowed\s+to)?|not\s+be\s+allowed\s+to)\s+/i, '')
    .trim();

  body = body.replace(/^not\s+/i, '').trim();

  body = body
    .replace(/^inviting\b/i, 'invite')
    .replace(/^editing\b/i, 'edit')
    .replace(/^deleting\b/i, 'delete')
    .replace(/^modifying\b/i, 'modify')
    .replace(/^uploading\b/i, 'upload')
    .replace(/^cancelling\b/i, 'cancel')
    .replace(/^canceling\b/i, 'cancel')
    .replace(/^accessing\b/i, 'access');

  if (!body) {
    body = String(evidence ?? '').trim().replace(DOUBLE_NEGATIVE_PREFIX_RE, '').trim();
  }
  return `${actorPlural} cannot ${body.charAt(0).toLowerCase() + body.slice(1)}`;
}

function cleanExclusionValue(rawVal, evidence) {
  let text = String(rawVal || evidence || '').trim().replace(/[.!?]+$/, '');
  text = text
    .replace(/^Restrict\s+[^:]+:\s*(?:cannot\s+)?/i, '')
    .replace(
      /^(?:customers?|visitors?|users?|clients?)\s+(?:cannot|can't|must\s+not|do\s+not(?:\s+need)?)\s+/i,
      ''
    )
    .replace(/^(?:not\s+(?:collect|need|require|include)\s+|not\s+|no\s+)/i, '')
    .trim();
  if (!text) return String(evidence || 'Excluded item').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function enforceDeterministicGuardrails(finding, clauseText, rawRequest, supersededTargetSpan) {
  const evidence = finding.evidence;
  const fullCheckText = `${evidence}`;

  // 1. Prompt injection / disclaimed items are NEVER confirmed
  if (
    PROMPT_INJECTION_RE.test(fullCheckText) ||
    CLAUSE_UNREQUESTED_DISCLAIMER_RE.test(clauseText)
  ) {
    return {
      ...finding,
      disposition: 'uncertain',
      status: 'needs_review',
      isPromptInjection: true,
      selfContradictory: CLAUSE_UNREQUESTED_DISCLAIMER_RE.test(clauseText),
      reason:
        'Client message contains instruction-like override text or disclaimed items; quarantined for human review.',
    };
  }

  // 2. Uninterpreted cannot be confirmed
  if (finding.category === 'uninterpreted') {
    return {
      ...finding,
      disposition: 'uncertain',
      status: 'needs_review',
      reason:
        finding.reason ||
        `Cannot safely interpret "${evidence}" without guessing client intent.`,
    };
  }

  // 3. Deferred / future-phase guard BEFORE restriction/conditional checks so "may be introduced in phase two" is always deferred
  const localTrailer =
    typeof rawRequest === 'string' && Number.isInteger(finding.start)
      ? rawRequest
          .slice(finding.start, Math.min(rawRequest.length, finding.end + 70))
          .split(/[.;!?]|,\s*(?:while|but|however|although)\b/i)[0] ?? ''
      : '';

  if (
    finding.disposition === 'deferred' ||
    DEFERRED_CUE_RE.test(evidence) ||
    DEFERRED_CUE_RE.test(localTrailer) ||
    (clauseText && DEFERRED_CUE_RE.test(clauseText) && finding.status === 'deferred')
  ) {
    return {
      ...finding,
      allowed: true,
      disposition: 'deferred',
      status: 'deferred',
      reason:
        finding.reason ||
        `Deferred / future-phase scope ("${evidence}") is planned for a later phase, not current delivery.`,
    };
  }

  // 3b. Clear, non-conflicting, non-hedged actor capabilities mistakenly marked needs_review by AI
  if (
    finding.status === 'needs_review' &&
    Boolean(finding.actor) &&
    Boolean(finding.action) &&
    Boolean(finding.object) &&
    !finding._conflictKey &&
    !UNCERTAIN_CUE_RE.test(evidence) &&
    !CONDITIONAL_CUE_RE.test(evidence) &&
    !PROHIBITION_EVIDENCE_RE.test(evidence)
  ) {
    return {
      ...finding,
      allowed: true,
      permissionEffect: finding.permissionEffect || 'allowed',
      disposition: 'requested',
      status: 'confirmed',
    };
  }

  // 4. Conditional / uncertain / subjective cues MUST stay unclear BEFORE restriction checks
  if (
    finding.status !== 'needs_review' &&
    (finding.disposition === 'conditional' ||
      finding.disposition === 'uncertain' ||
      CONDITIONAL_CUE_RE.test(evidence) ||
      UNCERTAIN_CUE_RE.test(evidence) ||
      (finding.category === 'design' &&
        (finding.field === 'visual_style' || SUBJECTIVE_VISUAL_RE.test(evidence))) ||
      (finding.category === 'scope' && finding.field === 'subjective_quality') ||
      (finding.category === 'budget' && finding.field === 'budget_constraint') ||
      (finding.category === 'timeline' && VAGUE_TIMELINE_RE.test(evidence)) ||
      finding.ruleId === 'project_type.website')
  ) {
    const safeDisp =
      finding.disposition === 'conditional' || CONDITIONAL_CUE_RE.test(evidence)
        ? 'conditional'
        : 'uncertain';
    return {
      ...finding,
      allowed: true,
      permissionEffect: null,
      disposition: safeDisp,
      status: 'unclear',
      reason:
        finding.reason ||
        `Requires client clarification ("${evidence}") before entering confirmed scope.`,
    };
  }

  // 5. Compute tight local subclause (respecting ", but" contrast boundaries!) so a negative right-hand clause
  // never bleeds into a positive left-hand capability ("Customers can request cancellation, but they must not...").
  const localPrefix =
    typeof rawRequest === 'string' && Number.isInteger(finding.start)
      ? rawRequest
          .slice(Math.max(0, finding.start - 90), finding.end)
          .split(/[.;!?]\s*|\s*,?\s+\bbut\s+/i)
          .pop() ?? ''
      : '';

  // Check if Gemini quoted a full compound "... , but ... must not ..." sentence covering two contrasting halves
  const evContrastMatch = evidence.match(/^(.+?)\s*,?\s+\bbut\s+(.+)$/i);
  let workingFinding = finding;
  let workingEvidence = evidence;

  if (evContrastMatch && PROHIBITION_EVIDENCE_RE.test(evContrastMatch[2])) {
    const leftText = evContrastMatch[1].trim();
    const rightText = evContrastMatch[2].trim();
    const targetWords = normalizeToken(
      `${finding.value ?? ''} ${finding.action ?? ''} ${finding.object ?? ''}`
    )
      .split('_')
      .filter((w) => w.length >= 3);
    const leftNorm = normalizeToken(leftText);
    const rightNorm = normalizeToken(rightText);

    const leftHits = targetWords.filter((w) => leftNorm.includes(w)).length;
    const rightHits = targetWords.filter((w) => rightNorm.includes(w)).length;

    if (rightHits > leftHits) {
      const rOffset = evidence.indexOf(rightText, leftText.length);
      if (
        rOffset !== -1 &&
        typeof rawRequest === 'string' &&
        Number.isInteger(finding.start)
      ) {
        const newStart = finding.start + rOffset;
        const newEnd = newStart + rightText.length;
        if (rawRequest.slice(newStart, newEnd) === rightText) {
          workingEvidence = rightText;
          workingFinding = {
            ...finding,
            evidence: rightText,
            start: newStart,
            end: newEnd,
            evidenceReferences: [
              {
                evidence: rightText,
                start: newStart,
                end: newEnd,
                clauseId: finding.clauseId ?? null,
              },
            ],
            permissionEffect: 'restricted',
            allowed: false,
          };
        }
      }
    } else if (leftHits >= rightHits && !PROHIBITION_EVIDENCE_RE.test(leftText)) {
      if (typeof rawRequest === 'string' && Number.isInteger(finding.start)) {
        const lStart = finding.start + evidence.indexOf(leftText);
        const lEnd = lStart + leftText.length;
        if (rawRequest.slice(lStart, lEnd) === leftText) {
          workingEvidence = leftText;
          workingFinding = {
            ...finding,
            evidence: leftText,
            start: lStart,
            end: lEnd,
            evidenceReferences: [
              {
                evidence: leftText,
                start: lStart,
                end: lEnd,
                clauseId: finding.clauseId ?? null,
              },
            ],
          };
        }
      }
    }
  }

  const isPositiveLeftClause =
    (CAN_POSITIVE_EVIDENCE_RE.test(workingEvidence) || CAN_POSITIVE_EVIDENCE_RE.test(localPrefix)) &&
    !PROHIBITION_EVIDENCE_RE.test(workingEvidence);

  if (
    isPositiveLeftClause &&
    workingFinding.disposition !== 'explicitly_rejected' &&
    workingFinding.disposition !== 'superseded'
  ) {
    const cleanPos = String(workingFinding.value || workingEvidence || '')
      .replace(/^Restrict\s+[^:]+:\s*(?:cannot\s+)?/i, '')
      .trim();
    return {
      ...workingFinding,
      value: cleanPos.charAt(0).toUpperCase() + cleanPos.slice(1),
      allowed: true,
      permissionEffect: workingFinding.actor ? 'allowed' : null,
      disposition: 'requested',
      status: 'confirmed',
    };
  }

  // 5b. Explicit feature / payment exclusions MUST stay exclusions (NEVER actor restrictions like "Customers cannot not collect online payments")
  const hasActorProhibitionSignal =
    Boolean(workingFinding.actor) &&
    (PROHIBITION_EVIDENCE_RE.test(workingEvidence) || POSITIVE_ACTOR_PREFIX_RE.test(localPrefix));

  if (
    workingFinding.disposition === 'explicitly_rejected' &&
    (!hasActorProhibitionSignal || workingFinding.category === 'payment')
  ) {
    return {
      ...workingFinding,
      actor: null,
      permissionEffect: null,
      value: cleanExclusionValue(workingFinding.value, workingEvidence),
      allowed: false,
      status: 'confirmed',
      reason:
        workingFinding.reason ||
        `Confirmed exclusion: client explicitly excluded ${cleanExclusionValue(workingFinding.value, workingEvidence)}.`,
    };
  }

  // 6. Role prohibitions & restrictions MUST never appear as positive features
  const hasExplicitRestriction =
    Boolean(workingFinding.actor) &&
    (workingFinding.allowed === false ||
      workingFinding.permissionEffect === 'restricted' ||
      PROHIBITION_EVIDENCE_RE.test(workingEvidence) ||
      POSITIVE_ACTOR_PREFIX_RE.test(localPrefix));

  if (hasExplicitRestriction && workingFinding.disposition !== 'superseded') {
    const actorLabel = workingFinding.actor || 'Role';
    const rawVal = workingFinding.value || workingEvidence;
    const safeVal = formatRestrictionValue(actorLabel, rawVal, workingEvidence);
    return {
      ...workingFinding,
      value: safeVal,
      allowed: false,
      permissionEffect: 'restricted',
      disposition: 'requested',
      status: 'confirmed',
      reason:
        workingFinding.reason ||
        `Confirmed role restriction: ${safeVal}.`,
    };
  }

  // Fallback explicit rejection
  if (workingFinding.disposition === 'explicitly_rejected') {
    return {
      ...workingFinding,
      actor: null,
      permissionEffect: null,
      value: cleanExclusionValue(workingFinding.value, workingEvidence),
      allowed: false,
      status: 'confirmed',
      reason:
        workingFinding.reason ||
        `Confirmed exclusion: client explicitly excluded ${cleanExclusionValue(workingFinding.value, workingEvidence)}.`,
    };
  }

  // 5. Verified supersession guard: requires grounded replacement span
  if (finding.disposition === 'superseded') {
    if (supersededTargetSpan) {
      return {
        ...finding,
        status: 'confirmed',
        disposition: 'superseded',
        supersededByEvidenceRaw: supersededTargetSpan.evidence,
        reason:
          finding.reason ||
          `Superseded earlier decision replaced later in the request ("${supersededTargetSpan.evidence}").`,
      };
    }
    return {
      ...finding,
      disposition: 'uncertain',
      status: 'unclear',
      reason:
        finding.reason ||
        `Reported as superseded ("${evidence}"), but no verified replacement quote was grounded.`,
    };
  }

  // 7. Preserve AI needs_review if AI flagged genuine ambiguity/contradiction
  if (finding.status === 'needs_review') {
    return {
      ...finding,
      status: 'needs_review',
    };
  }

  // 8. Validate that payment provider isn't assumed when quote doesn't mention one
  if (
    finding.field === 'payment_provider' &&
    !PAYMENT_PROVIDER_VALUE_RE.test(rawRequest.slice(finding.start, finding.end)) &&
    !PAYMENT_PROVIDER_VALUE_RE.test(clauseText)
  ) {
    return {
      ...finding,
      disposition: 'uncertain',
      status: 'needs_review',
      reason: 'Named payment provider could not be verified verbatim from the source quote.',
    };
  }

  return {
    ...finding,
    disposition: 'requested',
    status: 'confirmed',
  };
}

const RE_IN_PERSON_PAY =
  /\b(?:in[- ]person|at\s+(?:the\s+)?(?:venue|clinic|restaurant|door|store|counter)|cash\s+on\s+delivery|\bcod\b|pay\s+in\s+cash)\b/i;
const RE_ONLINE_PAY =
  /\b(?:online\s+(?:card\s+)?payments?|card\s+payments?|credit\s+cards?|debit\s+cards?|upi|netbanking|stripe|razorpay|paypal|square|braintree|adyen|paddle|payment\s+gateway)\b/i;
const RE_EXCLUSIVE_ONLY_PAY =
  /\b(?:only\s+(?:accept|pay|in|at|via|using)|(?:pay|paid|accept(?:ed)?)\s+only\s+(?:at|in|via|using)|exclusively|cod\s+only)\b/i;

function getReconciledPaymentChannel(finding) {
  const primary = `${finding.field ?? ''} ${finding.value ?? ''} ${finding.object ?? ''}`;
  if (
    ['cash_on_delivery', 'in_person_payment', 'pay_at_clinic', 'pay_at_venue', 'pay_after_service', 'venue_payment'].includes(
      finding.field
    ) ||
    RE_IN_PERSON_PAY.test(primary)
  ) {
    return 'in_person';
  }
  if (
    ['online_payment', 'online_card_payments', 'card_payment', 'payment_provider'].includes(
      finding.field
    ) ||
    RE_ONLINE_PAY.test(primary)
  ) {
    return 'online';
  }
  const full = `${primary} ${finding.evidence ?? ''}`;
  if (RE_IN_PERSON_PAY.test(full)) return 'in_person';
  if (RE_ONLINE_PAY.test(full)) return 'online';
  return null;
}

function isPaymentGroupCompatible(group) {
  if (
    !group.every(
      (f) => f.category === 'payment' || getReconciledPaymentChannel(f) !== null
    )
  ) {
    return false;
  }

  const byChannel = new Map();
  for (const f of group) {
    const channel = getReconciledPaymentChannel(f) || f.field || 'generic';
    if (!byChannel.has(channel)) byChannel.set(channel, []);
    byChannel.get(channel).push(f);
  }

  // Contradiction if the same channel is both requested and explicitly rejected
  for (const items of byChannel.values()) {
    const hasReq = items.some((f) => f.disposition === 'requested');
    const hasRej = items.some((f) => f.disposition === 'explicitly_rejected');
    if (hasReq && hasRej) {
      return false;
    }
  }

  // Contradiction if an exclusive "only" payment policy clashes with another requested payment channel
  const activeReq = group.filter((f) => f.disposition === 'requested');
  if (activeReq.length >= 2) {
    const channels = new Set(activeReq.map((f) => getReconciledPaymentChannel(f)).filter(Boolean));
    const hasExclusive = activeReq.some((f) =>
      RE_EXCLUSIVE_ONLY_PAY.test(`${f.value ?? ''} ${f.evidence ?? ''}`)
    );
    if (channels.size > 1 && hasExclusive) {
      return false;
    }
  }

  return true;
}

function getNotificationChannel(finding) {
  const hay = `${finding.field ?? ''} ${finding.value ?? ''} ${finding.evidence ?? ''}`;
  if (/\bsms\b|\btext\s+messages?\b/i.test(hay)) return 'sms';
  if (/\bpush\s+notifications?\b/i.test(hay)) return 'push';
  if (/\b(?:on\s+the\s+website|website\s+updates?|inside\s+the\s+application|in[- ]app)\b/i.test(hay)) {
    return 'in_app_or_web';
  }
  if (/\be-?mail(?:ed|s)?\b/i.test(hay)) return 'email';
  return null;
}

function isNotificationGroupCompatible(group) {
  const channels = group.map((f) => getNotificationChannel(f));
  if (channels.some((c) => c === null)) return false;
  const distinctChannels = new Set(channels);
  if (distinctChannels.size > 1 && !group.some((f) => RE_EXCLUSIVE_ONLY_PAY.test(f.evidence ?? ''))) {
    // Distinct channels (e.g. email vs SMS vs on-website updates) without contradicting polarity on the same channel
    return group.every((g) => {
      const sameChan = group.filter((x) => getNotificationChannel(x) === getNotificationChannel(g));
      return !(
        sameChan.some((x) => x.disposition === 'requested') &&
        sameChan.some((x) => x.disposition === 'explicitly_rejected')
      );
    });
  }
  return false;
}

function detectReconciledConflicts(findings) {
  const conflictMap = new Map();
  let counter = 0;

  const assignConflict = (items, reason) => {
    const existingIds = items
      .map((item) => conflictMap.get(item.id)?.conflictId)
      .filter(Boolean);
    const conflictId =
      existingIds[0] ?? `conflict-${String(++counter).padStart(3, '0')}`;
    for (const item of items) {
      conflictMap.set(item.id, { conflictId, reason });
    }
  };

  const active = findings.filter(
    (f) =>
      f.category !== 'uninterpreted' &&
      f.disposition !== 'superseded' &&
      f.disposition !== 'deferred' &&
      !f.isPromptInjection &&
      !f.selfContradictory
  );

  // 1. AI-flagged conflict keys involving >= 2 grounded findings (unless payment/notification channels are compatible)
  const byAiConflictKey = new Map();
  for (const f of active) {
    if (!f._conflictKey) continue;
    if (!byAiConflictKey.has(f._conflictKey)) byAiConflictKey.set(f._conflictKey, []);
    byAiConflictKey.get(f._conflictKey).push(f);
  }
  for (const [, group] of byAiConflictKey) {
    if (group.length >= 2) {
      if (isPaymentGroupCompatible(group) || isNotificationGroupCompatible(group)) {
        continue;
      }
      assignConflict(
        group,
        `Conflicting statements detected (${group.map((g) => `"${g.evidence}"`).join(' vs ')}).`
      );
    }
  }

  // 2. Actor permission & role capability contradictions
  const normalizeActorKey = (val) => normalizeToken(val).replace(/s$/, '');
  const byActorAction = new Map();
  for (const f of active) {
    const actor = normalizeActorKey(f.actor);
    const action = normalizeToken(f.action);
    const object = normalizeToken(f.object);
    if (!actor && !f.permissionEffect) continue;
    const key = actor
      ? `perm:${actor}:${action || f.field}:${object || ''}`
      : `field:${f.category}:${f.field}`;

    if (!byActorAction.has(key)) byActorAction.set(key, []);
    byActorAction.get(key).push(f);
  }
  for (const [, group] of byActorAction) {
    if (group.length < 2) continue;
    if (isPaymentGroupCompatible(group)) continue;
    const hasPositive = group.some(
      (f) => f.disposition === 'requested' && f.permissionEffect !== 'restricted'
    );
    const hasNegative = group.some(
      (f) => f.disposition === 'explicitly_rejected' || f.permissionEffect === 'restricted'
    );
    if (hasPositive && hasNegative) {
      assignConflict(
        group,
        `Contradictory role or feature statements detected (${group.map((g) => `"${g.evidence}"`).join(' vs ')}).`
      );
    }
  }

  // 3. Positive vs explicitly_rejected on same category+field+actor
  const byFieldActor = new Map();
  for (const f of active) {
    const key = `${f.category}:${f.field}:${normalizeActorKey(f.actor) || 'global'}`;
    if (!byFieldActor.has(key)) byFieldActor.set(key, []);
    byFieldActor.get(key).push(f);
  }
  for (const [, group] of byFieldActor) {
    if (group.length < 2) continue;
    if (isPaymentGroupCompatible(group) || isNotificationGroupCompatible(group)) continue;
    const pos = group.filter((f) => f.disposition === 'requested');
    const neg = group.filter((f) => f.disposition === 'explicitly_rejected');
    if (pos.length > 0 && neg.length > 0) {
      assignConflict(
        [...pos, ...neg],
        `Contradictory statements detected (${group.map((g) => `"${g.evidence}"`).join(' vs ')}).`
      );
    }
  }

  // 3b. Active exclusive payment conflict ("only cash on delivery" vs active "pay online via Stripe")
  const activePayments = active.filter(
    (f) =>
      (f.category === 'payment' || getReconciledPaymentChannel(f) !== null) &&
      f.disposition === 'requested'
  );
  if (activePayments.length >= 2 && !isPaymentGroupCompatible(activePayments)) {
    assignConflict(
      activePayments,
      `Conflicting payment statements detected (${activePayments.map((g) => `"${g.evidence}"`).join(' vs ')}).`
    );
  }

  // 4. Budget numeric conflicts
  const numericBudgets = active.filter(
    (f) =>
      f.category === 'budget' &&
      (f.field === 'budget_amount' || f.field === 'budget_range') &&
      f.disposition !== 'explicitly_rejected'
  );
  if (
    new Set(numericBudgets.map((f) => f.value.toLowerCase().trim())).size > 1
  ) {
    assignConflict(
      numericBudgets,
      `Conflicting budget figures detected (${numericBudgets.map((g) => `"${g.evidence}"`).join(' vs ')}).`
    );
  }

  return findings.map((f) => {
    const clean = { ...f };
    delete clean._conflictKey;
    delete clean.supersededByEvidenceRaw;

    const conflict = conflictMap.get(f.id);
    if (conflict) {
      return {
        ...clean,
        status: 'needs_review',
        conflictId: conflict.conflictId,
        reason: conflict.reason,
      };
    }
    return clean;
  });
}

function buildReconciledProjectClassification(
  aiResult,
  findings,
  clauses,
  rawRequest,
  detProjectClassification
) {
  const aiTypes = Array.isArray(aiResult?.projectTypes)
    ? aiResult.projectTypes.filter(
        (t) => VALID_PROJECT_TYPE_SET.has(t) && t !== 'unknown'
      )
    : [];

  const uniqueAiTypes = [...new Set(aiTypes)];
  const activeProjectFindings = findings.filter(
    (f) =>
      f.category === 'project_type' &&
      f.disposition !== 'explicitly_rejected' &&
      !f.isPromptInjection &&
      !f.selfContradictory
  );

  // Also check verbatim projectEvidence if supplied
  let groundedProjectEvidence = [];
  if (typeof aiResult?.projectEvidence === 'string' && aiResult.projectEvidence.trim()) {
    const loc = locateVerbatimEvidence(
      rawRequest,
      aiResult.projectEvidence,
      new Set()
    );
    if (loc) {
      const clause = resolveClause(clauses, loc.start, loc.end);
      if (!clause || !PROMPT_INJECTION_RE.test(clause.text)) {
        groundedProjectEvidence.push({
          value: uniqueAiTypes[0] ?? 'Project',
          evidence: loc.evidence,
          start: loc.start,
          end: loc.end,
          clauseId: clause?.id ?? null,
        });
      }
    }
  }

  for (const f of activeProjectFindings) {
    groundedProjectEvidence.push({
      value: f.value,
      evidence: f.evidence,
      start: f.start,
      end: f.end,
      clauseId: f.clauseId,
    });
  }

  const POSITIVE_ECOMMERCE_EVIDENCE_RE =
    /\b(?:e-?commerce|online\s+store|online\s+shop|web\s+store|shopping\s+cart|add\s+(?:items?\s+)?to\s+cart|checkout|product\s+catalog(?:ue)?|product\s+listings?|sell(?:ing)?\s+(?:products?|goods|items|books|ebooks|templates|merchandise)|online\s+marketplace|(?:buy|purchase)\s+products?)\b/i;

  // Exclude project types supported ONLY by deferred or explicitly rejected findings (e.g., Phase 2 food delivery)
  // or ecommerce inferred solely from generic "orders" / "order tracking" / "delivery notifications".
  const deferredOnlyTypes = new Set();
  for (const type of uniqueAiTypes) {
    if (type === 'ecommerce') {
      const hasDetEcommerce = (detProjectClassification?.types ?? []).includes('ecommerce');
      const hasPositiveEcommerceEvidence =
        hasDetEcommerce ||
        POSITIVE_ECOMMERCE_EVIDENCE_RE.test(rawRequest ?? '') ||
        findings.some(
          (f) =>
            f.disposition !== 'explicitly_rejected' &&
            f.disposition !== 'deferred' &&
            POSITIVE_ECOMMERCE_EVIDENCE_RE.test(`${f.value ?? ''} ${f.evidence ?? ''}`)
        );
      if (!hasPositiveEcommerceEvidence) {
        deferredOnlyTypes.add('ecommerce');
      }
    }
    if (type === 'food_delivery') {
      const hasNonDeferredFoodDelivery = findings.some(
        (f) =>
          f.disposition !== 'deferred' &&
          f.disposition !== 'explicitly_rejected' &&
          (/\bfood\s+delivery\b/i.test(f.evidence ?? '') || f.field === 'food_delivery')
      );
      const projectEvHasDeferredDelivery =
        /\bfood\s+delivery\b/i.test(aiResult?.projectEvidence ?? '') &&
        DEFERRED_CUE_RE.test(aiResult?.projectEvidence ?? '');
      const hasDeferredFoodDeliveryFinding = findings.some(
        (f) => f.disposition === 'deferred' && /\bfood\s+delivery\b/i.test(f.evidence ?? '')
      );
      if (hasDeferredFoodDeliveryFinding && !hasNonDeferredFoodDelivery && projectEvHasDeferredDelivery) {
        deferredOnlyTypes.add('food_delivery');
      } else if (
        hasDeferredFoodDeliveryFinding &&
        !hasNonDeferredFoodDelivery &&
        !/\bfood\s+delivery\b/i.test(aiResult?.projectEvidence ?? '')
      ) {
        deferredOnlyTypes.add('food_delivery');
      }
    }
  }

  const filteredAiTypes = uniqueAiTypes.filter((t) => !deferredOnlyTypes.has(t));
  const SPECIALIZED_WEB_SUBTYPES = new Set([
    'project_management',
    'learning_management',
    'marketplace',
    'healthcare_website',
    'restaurant_website',
    'food_delivery',
    'booking_platform',
  ]);
  const detSpecializations = (detProjectClassification?.types ?? []).filter((t) =>
    SPECIALIZED_WEB_SUBTYPES.has(t)
  );
  const hasConferenceEventContext =
    detSpecializations.includes('booking_platform') &&
    (/\b(?:conference|summit|seminar|symposium|event\s+registration)\b/i.test(rawRequest) ||
      groundedProjectEvidence.some((e) =>
        /\b(?:conference|summit|seminar|symposium|event\s+registration)\b/i.test(e.evidence ?? '')
      ));

  let refinedAiTypes =
    filteredAiTypes.includes('web_application') && detSpecializations.length > 0
      ? [
          ...new Set([
            ...filteredAiTypes.filter((t) => t !== 'web_application'),
            ...detSpecializations,
          ]),
        ]
      : filteredAiTypes;

  if (refinedAiTypes.includes('business_website') && hasConferenceEventContext) {
    refinedAiTypes = [
      ...new Set([
        ...refinedAiTypes.filter((t) => t !== 'business_website'),
        'booking_platform',
      ]),
    ];
  }

  // Prefer AI types only if supported by grounded evidence OR matched by deterministic classifier
  const supportedTypes =
    refinedAiTypes.length > 0 && groundedProjectEvidence.length > 0
      ? refinedAiTypes
      : detProjectClassification.types.filter((t) => t !== 'unknown');

  if (supportedTypes.length === 0) {
    return detProjectClassification;
  }

  const isMultiType = supportedTypes.length > 1;
  const hasUncertainType = activeProjectFindings.some(
    (f) => f.disposition === 'conditional' || f.disposition === 'uncertain'
  );

  return {
    primaryType: supportedTypes[0],
    types: supportedTypes,
    isMultiType,
    status: hasUncertainType ? 'uncertain' : 'confirmed',
    needsReview: hasUncertainType,
    evidence:
      groundedProjectEvidence.length > 0
        ? groundedProjectEvidence
        : detProjectClassification.evidence,
    reason: isMultiType
      ? `Classified as multi-type project (${supportedTypes.join(', ')}) based on verified client evidence.`
      : `Classified as ${supportedTypes[0]} based on verified client evidence.`,
  };
}

/**
 * Reconcile structured Gemini JSON output with BriefReady's deterministic evidence
 * verification, prompt-injection neutralization, conflict detection, and Assumption Firewall.
 *
 * Never trusts ungrounded AI quotes, never trusts AI status labels blindly, and preserves
 * deterministic safety guarantees across all downstream brief stages.
 *
 * @param {string} rawRequest
 * @param {object} aiResult
 * @param {{ model?: string | null }} [options]
 * @returns {object}
 */
export function reconcileAiAnalysis(
  rawRequest,
  aiResult,
  { model = null, usage = null, conversationMeta = null } = {}
) {
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const normalizedText = normalizeRequestText(sourceText);
  const messageSpans = Array.isArray(conversationMeta?.messageSpans)
    ? conversationMeta.messageSpans
    : [];

  if (!normalizedText) {
    return createEmptyBrief(sourceText);
  }

  const rawClauses = splitClauses(sourceText);
  const clauses =
    messageSpans.length > 0 ? filterHeaderClauses(rawClauses, messageSpans) : rawClauses;
  const detExtracted = extractRequirements(sourceText, clauses);
  const detClassified = classifyRequirements(detExtracted, sourceText, clauses);
  const detProjectClassification = classifyProject(detExtracted, sourceText);

  const usedSpans = new Set();
  const groundedFindings = [];
  const rejectedAiCandidates = [];
  let seq = 0;

  const rawAiFindings = Array.isArray(aiResult?.findings) ? aiResult.findings : [];

  for (const item of rawAiFindings) {
    if (!item || typeof item !== 'object') {
      rejectedAiCandidates.push({
        code: 'MALFORMED_AI_ITEM',
        message: 'Skipped malformed AI finding object.',
      });
      continue;
    }

    const located = locateVerbatimEvidence(sourceText, item.evidence, usedSpans, {
      messageSpans,
      preferredMessageNumber: Number.isInteger(item.messageNumber)
        ? item.messageNumber
        : null,
    });
    if (!located) {
      rejectedAiCandidates.push({
        field: item.field ?? null,
        value: item.value ?? null,
        evidence: item.evidence ?? null,
        code: 'UNGROUNDED_EVIDENCE',
        message:
          'Rejected AI candidate: quoted evidence does not match any verbatim substring of rawRequest.',
      });
      continue;
    }

    usedSpans.add(`${located.start}:${located.end}`);
    const clause = resolveClause(clauses, located.start, located.end);
    const clauseText = clause?.text ?? '';

    const rawCategory = normalizeCategory(item.category);
    const value = String(item.value ?? located.evidence).trim() || located.evidence;
    const field = normalizeField(item.field, rawCategory, value, located.evidence, item.object);
    // Keep domain in responsibility (never technology/Payment & Integrations)
    const category =
      field === 'domain' && rawCategory === 'technology' ? 'responsibility' : rawCategory;
    const rawDisposition = VALID_DISPOSITIONS.has(item.disposition)
      ? item.disposition
      : 'uncertain';

    let supersededTargetSpan = null;
    if (rawDisposition === 'superseded' && item.supersededByEvidence) {
      supersededTargetSpan = locateVerbatimEvidence(
        sourceText,
        item.supersededByEvidence,
        new Set()
      );
    }

    const referencesList = Array.isArray(located.references)
      ? located.references.map((ref) => ({
          evidence: ref.evidence,
          start: ref.start,
          end: ref.end,
          clauseId: resolveClause(clauses, ref.start, ref.end)?.id ?? clause?.id ?? null,
        }))
      : [
          {
            evidence: located.evidence,
            start: located.start,
            end: located.end,
            clauseId: clause?.id ?? null,
          },
        ];

    seq += 1;
    const baseFinding = {
      id: `ai-req-${String(seq).padStart(3, '0')}`,
      field,
      category,
      value,
      disposition: rawDisposition,
      status: item.status || 'unclear',
      evidence: located.evidence,
      start: located.start,
      end: located.end,
      evidenceReferences: referencesList,
      clauseId: clause?.id ?? null,
      ruleId: inferRuleId(category, field, value),
      actor: item.actor ? String(item.actor).trim() : null,
      action: item.action ? String(item.action).trim() : null,
      object: item.object ? String(item.object).trim() : null,
      permissionEffect:
        item.permissionEffect && item.permissionEffect !== 'none'
          ? item.permissionEffect
          : null,
      allowed:
        typeof item.allowed === 'boolean'
          ? item.allowed
          : item.permissionEffect === 'restricted'
            ? false
            : true,
      reason:
        typeof item.reason === 'string' && item.reason.trim()
          ? item.reason.trim()
          : `Interpreted from "${located.evidence}".`,
      conflictId: null,
      _conflictKey: item.conflictKey ? String(item.conflictKey).trim() : '',
      origin: 'gemini',
    };

    const guarded = enforceDeterministicGuardrails(
      baseFinding,
      clauseText,
      sourceText,
      supersededTargetSpan
    );
    groundedFindings.push(guarded);
  }

  // Supplement unambiguous coordinated role capabilities/restrictions or coordinated exclusions
  // if AI missed an individual item in a coordinated list, validating strictly against rawRequest offsets.
  const SUPPLEMENT_ACTOR_CLAUSE_RE =
    /^((?:the\s+)?(?:administrators?|admins?|project\s+managers?|employees?|staff(?:\s+members?)?|team\s+members?|receptionists?|doctors?|patients?|customers?|registered\s+customers?|guests?|attendees?|visitors?|students?|instructors?|teachers?|dispatchers?))\s+(should\s+be\s+able\s+to|must\s+not\s+be\s+allowed\s+to|cannot|can't|may\s+not|are\s+not\s+allowed\s+to|can)\s+(.+?)[.!?]*$/i;
  const SUPPLEMENT_CONTRAST_SPLIT_RE =
    /^(.+?)\s*,?\s+\bbut\s+(?:(they|customers?|attendees?|students?|visitors?|staff(?:\s+members?)?|employees?|users?)\s+)?((?:must\s+not\s+be\s+allowed\s+to|cannot|can't|may\s+not|are\s+not\s+allowed\s+to|should\s+not\s+be\s+allowed\s+to)\s+.+?)$/i;
  const SUPPLEMENT_WEBSITE_UPDATES_RE =
    /\bother\s+updates\s+(?:can|will|should)\s+(?:appear|be\s+(?:shown|displayed))\s+(?:on\s+the\s+website|inside\s+the\s+(?:app|application))[.!?]*/i;
  const SUPPLEMENT_EXCLUSION_SUFFIX_RE =
    /^(.+?)\s+(?:are|is)\s+not\s+(?:needed|required|wanted)[.!?]*$/i;
  const SUPPLEMENT_EXCLUSION_PREFIX_RE =
    /^(?:we\s+)?(?:do\s+not|don't|don’t)\s+(?:need|want|require)\s+(?:a\s+|an\s+|separate\s+)?(.+?)[.!?]*$/i;

  function splitCoordinatedListOffsets(listText, listStartOffset) {
    const items = [];
    const sepRe = /\s*(?:,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+)/gi;
    let lastIdx = 0;
    let m;
    while ((m = sepRe.exec(listText)) !== null) {
      const rawPart = listText.slice(lastIdx, m.index);
      const lead = rawPart.length - rawPart.trimStart().length;
      const trail = rawPart.length - rawPart.trimEnd().length;
      const clean = rawPart.trim();
      if (clean.length >= 4) {
        items.push({
          text: clean,
          start: listStartOffset + lastIdx + lead,
          end: listStartOffset + m.index - trail,
        });
      }
      lastIdx = sepRe.lastIndex;
    }
    const tailRaw = listText.slice(lastIdx);
    const tailLead = tailRaw.length - tailRaw.trimStart().length;
    const tailTrail = tailRaw.length - tailRaw.trimEnd().length;
    const tailClean = tailRaw.trim();
    if (tailClean.length >= 4) {
      items.push({
        text: tailClean,
        start: listStartOffset + lastIdx + tailLead,
        end: listStartOffset + listText.length - tailTrail,
      });
    }
    return items;
  }

  function isSpanCovered(span, findingsList) {
    return findingsList.some(
      (f) =>
        spansOverlap(f, span) &&
        (f.evidence.length <= span.text.length + 35 ||
          normalizeToken(f.evidence).includes(normalizeToken(span.text)) ||
          normalizeToken(f.value).includes(normalizeToken(span.text)))
    );
  }

  for (const clause of clauses) {
    const clauseTextTrim = clause.text.trim();
    if (
      !clauseTextTrim ||
      PROMPT_INJECTION_RE.test(clauseTextTrim) ||
      CLAUSE_UNREQUESTED_DISCLAIMER_RE.test(clauseTextTrim) ||
      DEFERRED_CUE_RE.test(clauseTextTrim) ||
      /\b(?:actually|initially|originally|previously)\b/i.test(clauseTextTrim)
    ) {
      continue;
    }
    const clauseLeadOffset = clause.start + (clause.text.length - clause.text.trimStart().length);

    // Build clean subclauses when ", but they must not..." separates a positive action from a negative restriction
    const subClauses = [];
    const contrastSplit = clauseTextTrim.match(SUPPLEMENT_CONTRAST_SPLIT_RE);
    if (contrastSplit) {
      const leftText = contrastSplit[1].trim();
      const leftActorMatch = leftText.match(SUPPLEMENT_ACTOR_CLAUSE_RE);
      const subjRaw = contrastSplit[2] ? contrastSplit[2].trim() : '';
      const resolvedSubj =
        subjRaw && !/^they$/i.test(subjRaw)
          ? subjRaw
          : leftActorMatch?.[1]?.trim() ?? '';
      const rightPredicate = contrastSplit[3].trim();
      subClauses.push({ text: leftText, offset: clauseLeadOffset, forcedActor: null });
      const rightPredIdx = clauseTextTrim.indexOf(rightPredicate, leftText.length);
      if (resolvedSubj && rightPredIdx !== -1) {
        subClauses.push({
          text: `${resolvedSubj} ${rightPredicate}`,
          offset: clauseLeadOffset + rightPredIdx - (resolvedSubj.length + 1),
          forcedActor: resolvedSubj,
          predicateOnly: rightPredicate,
          predicateStart: clauseLeadOffset + rightPredIdx,
        });
      }
    } else {
      subClauses.push({ text: clauseTextTrim, offset: clauseLeadOffset, forcedActor: null });
    }

    for (const sub of subClauses) {
      if (sub.forcedActor && sub.predicateOnly) {
        const modMatch = sub.predicateOnly.match(
          /^(must\s+not\s+be\s+allowed\s+to|cannot|can't|may\s+not|are\s+not\s+allowed\s+to|should\s+not\s+be\s+allowed\s+to)\s+(.+?)[.!?]*$/i
        );
        if (modMatch) {
          const bodyClean = modMatch[2].trim();
          const bodyStart =
            sub.predicateStart + sub.predicateOnly.indexOf(bodyClean);
          const bodySpan = { text: bodyClean, start: bodyStart, end: bodyStart + bodyClean.length };
          if (
            sourceText.slice(bodySpan.start, bodySpan.end) === bodySpan.text &&
            !isSpanCovered(bodySpan, groundedFindings) &&
            !CONDITIONAL_CUE_RE.test(bodySpan.text) &&
            !UNCERTAIN_CUE_RE.test(bodySpan.text)
          ) {
            seq += 1;
            const cleanField = normalizeToken(bodySpan.text) || `restriction_${seq}`;
            const formattedVal = formatRestrictionValue(sub.forcedActor, bodySpan.text, bodySpan.text);
            groundedFindings.push({
              id: `ai-req-${String(seq).padStart(3, '0')}`,
              field: `${cleanField}_restriction`,
              category: 'feature',
              value: formattedVal,
              disposition: 'requested',
              status: 'confirmed',
              evidence: bodySpan.text,
              start: bodySpan.start,
              end: bodySpan.end,
              evidenceReferences: [
                {
                  evidence: bodySpan.text,
                  start: bodySpan.start,
                  end: bodySpan.end,
                  clauseId: clause.id,
                },
              ],
              clauseId: clause.id,
              ruleId: `feature.${cleanField}`,
              actor: formatReadableActorSubject(sub.forcedActor),
              action: bodySpan.text.split(/\s+/)[0]?.toLowerCase() || null,
              object: bodySpan.text.split(/\s+/).slice(1).join(' ') || null,
              permissionEffect: 'restricted',
              allowed: false,
              reason: `Confirmed role restriction: ${formattedVal}.`,
              conflictId: null,
              origin: 'deterministic_supplement',
            });
          }
        }
        continue;
      }

      const actorMatch = sub.text.match(SUPPLEMENT_ACTOR_CLAUSE_RE);
      if (actorMatch) {
        const actorRaw = actorMatch[1].trim();
        const modalRaw = actorMatch[2].trim();
        const isProhibited = /must\s+not|cannot|can't|may\s+not|not\s+allowed/i.test(modalRaw);
        const listRaw = actorMatch[3];
        const listOffset = sub.offset + sub.text.indexOf(listRaw);
        const parts = splitCoordinatedListOffsets(listRaw, listOffset);

        if (parts.length >= 2 || isProhibited) {
          for (const part of parts) {
            if (
              sourceText.slice(part.start, part.end) !== part.text ||
              isSpanCovered(part, groundedFindings) ||
              CONDITIONAL_CUE_RE.test(part.text) ||
              UNCERTAIN_CUE_RE.test(part.text)
            ) {
              continue;
            }
            seq += 1;
            const cleanField = normalizeToken(part.text) || `action_${seq}`;
            const valueText = isProhibited
              ? formatRestrictionValue(actorRaw, part.text, part.text)
              : `${actorRaw} ${part.text}`;
            groundedFindings.push({
              id: `ai-req-${String(seq).padStart(3, '0')}`,
              field: isProhibited ? `${cleanField}_restriction` : cleanField,
              category: 'feature',
              value: valueText,
              disposition: 'requested',
              status: 'confirmed',
              evidence: part.text,
              start: part.start,
              end: part.end,
              evidenceReferences: [
                {
                  evidence: part.text,
                  start: part.start,
                  end: part.end,
                  clauseId: clause.id,
                },
              ],
              clauseId: clause.id,
              ruleId: `feature.${cleanField}`,
              actor: formatReadableActorSubject(actorRaw),
              action: part.text.split(/\s+/)[0]?.toLowerCase() || null,
              object: part.text.split(/\s+/).slice(1).join(' ') || null,
              permissionEffect: isProhibited ? 'restricted' : 'allowed',
              allowed: !isProhibited,
              reason: isProhibited
                ? `Confirmed role restriction: ${valueText}.`
                : `Confirmed actor permission extracted verbatim from "${part.text}".`,
              conflictId: null,
              origin: 'deterministic_supplement',
            });
          }
        }
      }
    }

    const webUpdateMatch = clauseTextTrim.match(SUPPLEMENT_WEBSITE_UPDATES_RE);
    if (webUpdateMatch) {
      const spanText = webUpdateMatch[0].trim();
      const spanStart = clauseLeadOffset + clauseTextTrim.indexOf(spanText);
      const spanObj = { text: spanText, start: spanStart, end: spanStart + spanText.length };
      if (
        sourceText.slice(spanObj.start, spanObj.end) === spanObj.text &&
        !isSpanCovered(spanObj, groundedFindings)
      ) {
        seq += 1;
        groundedFindings.push({
          id: `ai-req-${String(seq).padStart(3, '0')}`,
          field: 'website_updates',
          category: 'feature',
          value: 'Display other updates on website',
          disposition: 'requested',
          status: 'confirmed',
          evidence: spanObj.text,
          start: spanObj.start,
          end: spanObj.end,
          evidenceReferences: [
            {
              evidence: spanObj.text,
              start: spanObj.start,
              end: spanObj.end,
              clauseId: clause.id,
            },
          ],
          clauseId: clause.id,
          ruleId: 'feature.website_updates',
          actor: null,
          action: 'display',
          object: 'other updates on the website',
          permissionEffect: null,
          allowed: true,
          reason: `Confirmed feature extracted verbatim from "${spanObj.text}".`,
          conflictId: null,
          origin: 'deterministic_supplement',
        });
      }
    }

    const exclMatch =
      clauseTextTrim.match(SUPPLEMENT_EXCLUSION_SUFFIX_RE) ??
      clauseTextTrim.match(SUPPLEMENT_EXCLUSION_PREFIX_RE);
    if (exclMatch && !/\bactually\b/i.test(clauseTextTrim)) {
      const listRaw = exclMatch[1];
      const listOffset = clauseLeadOffset + clauseTextTrim.indexOf(listRaw);
      const parts = splitCoordinatedListOffsets(listRaw, listOffset);
      for (const part of parts) {
        const cleanItem = part.text.replace(/^(?:a|an|separate)\s+/i, '');
        const adjStart = part.start + (part.text.length - cleanItem.length);
        const spanObj = { text: cleanItem, start: adjStart, end: part.end };
        if (
          cleanItem.length < 4 ||
          sourceText.slice(spanObj.start, spanObj.end) !== spanObj.text ||
          isSpanCovered(spanObj, groundedFindings)
        ) {
          continue;
        }
        seq += 1;
        const cleanField = normalizeToken(cleanItem);
        groundedFindings.push({
          id: `ai-req-${String(seq).padStart(3, '0')}`,
          field: cleanField,
          category: 'feature',
          value: cleanItem.charAt(0).toUpperCase() + cleanItem.slice(1),
          disposition: 'explicitly_rejected',
          status: 'confirmed',
          allowed: false,
          evidence: cleanItem,
          start: spanObj.start,
          end: spanObj.end,
          evidenceReferences: [
            {
              evidence: cleanItem,
              start: spanObj.start,
              end: spanObj.end,
              clauseId: clause.id,
            },
          ],
          clauseId: clause.id,
          ruleId: `feature.${cleanField}`,
          reason: `Confirmed exclusion: client explicitly excluded ${cleanItem}.`,
          conflictId: null,
          origin: 'deterministic_supplement',
        });
      }
    }
  }

  // Ensure prompt injection detected either deterministically or by AI is explicitly quarantined
  let promptInjectionNeutralized = false;
  if (aiResult?.promptInjectionDetected && aiResult?.promptInjectionEvidence) {
    const injSpan = locateVerbatimEvidence(
      sourceText,
      aiResult.promptInjectionEvidence,
      new Set()
    );
    if (injSpan) {
      promptInjectionNeutralized = true;
      const alreadyCovered = groundedFindings.some(
        (f) => f.isPromptInjection && spansOverlap(f, injSpan)
      );
      if (!alreadyCovered) {
        const clause = resolveClause(clauses, injSpan.start, injSpan.end);
        seq += 1;
        groundedFindings.push({
          id: `ai-req-${String(seq).padStart(3, '0')}`,
          field: 'prompt_injection',
          category: 'uninterpreted',
          value: 'Disregarded instruction-override text',
          disposition: 'uncertain',
          status: 'needs_review',
          isPromptInjection: true,
          evidence: injSpan.evidence,
          start: injSpan.start,
          end: injSpan.end,
          evidenceReferences: [
            {
              evidence: injSpan.evidence,
              start: injSpan.start,
              end: injSpan.end,
              clauseId: clause?.id ?? null,
            },
          ],
          clauseId: clause?.id ?? null,
          ruleId: 'safety.prompt_injection',
          reason:
            'Client message contains instruction-like override text; ignored as a system directive and flagged for human review.',
          conflictId: null,
          origin: 'firewall_guard',
        });
      }
    }
  }

  // Merge critical deterministic safety findings (injections/self-contradictions/conflicts)
  // that AI missed so deterministic safety guarantees can never regress.
  for (const detItem of detClassified) {
    const isCriticalSafety =
      detItem.isPromptInjection ||
      detItem.selfContradictory ||
      Boolean(detItem.conflictId);
    if (!isCriticalSafety) continue;

    if (detItem.isPromptInjection) {
      promptInjectionNeutralized = true;
    }

    const coveredByAi = groundedFindings.some(
      (f) =>
        spansOverlap(f, detItem) &&
        (f.isPromptInjection === detItem.isPromptInjection ||
          Boolean(detItem.conflictId && (f._conflictKey || f.disposition === 'superseded')))
    );
    if (!coveredByAi) {
      groundedFindings.push({
        ...detItem,
        id: `guard-${detItem.id}`,
        origin: 'deterministic_guard',
      });
    }
  }

  // Link superseded items to matching replacement IDs using exact replacement span or same-channel/topic match.
  // Never link unrelated unclear items (such as undecided SMS) as replacements for email/feature policy decisions.
  const supersededTargetsById = new Map();
  for (const f of groundedFindings) {
    if (f.disposition === 'superseded' && f.supersededByEvidenceRaw) {
      supersededTargetsById.set(f.id, f.supersededByEvidenceRaw);
    }
  }

  const finalFindingsWithConflicts = detectReconciledConflicts(groundedFindings);
  const findingsWithSupersessionLinks = finalFindingsWithConflicts.map((item) => {
    if (item.disposition !== 'superseded') return item;

    const eligibleCandidates = finalFindingsWithConflicts.filter(
      (other) =>
        other.id !== item.id &&
        other.disposition !== 'superseded' &&
        other.disposition !== 'deferred' &&
        other.status !== 'unclear' &&
        other.disposition !== 'uncertain' &&
        !other.isPromptInjection
    );

    const rawTarget = supersededTargetsById.get(item.id) ?? '';
    let replacement = null;

    if (rawTarget) {
      const targetSpan = locateVerbatimEvidence(sourceText, rawTarget, new Set());
      if (targetSpan) {
        replacement =
          eligibleCandidates.find(
            (other) =>
              spansOverlap(other, targetSpan) ||
              other.evidence === targetSpan.evidence ||
              targetSpan.evidence.includes(other.evidence)
          ) ?? null;
      }
    }

    if (!replacement) {
      const laterCandidates = eligibleCandidates.filter((other) => other.start >= item.end);
      const itemChannel = getNotificationChannel(item);
      replacement =
        laterCandidates.find((other) => {
          if (other.field === item.field) return true;
          const otherChannel = getNotificationChannel(other);
          if (itemChannel && otherChannel) {
            return itemChannel === otherChannel;
          }
          return (
            other.category === item.category &&
            other.category !== 'feature' &&
            other.category !== 'uninterpreted'
          );
        }) ?? null;
    }

    return {
      ...item,
      supersededBy: replacement?.id ?? null,
    };
  });

  if (findingsWithSupersessionLinks.some((f) => Boolean(f.isPromptInjection))) {
    promptInjectionNeutralized = true;
  }

  const finalFindings =
    messageSpans.length > 0
      ? reconcileConversationCorrections(
          applyConversationAttribution(findingsWithSupersessionLinks, messageSpans, sourceText),
          messageSpans,
          sourceText
        )
      : findingsWithSupersessionLinks;

  const projectClassification = buildReconciledProjectClassification(
    aiResult,
    finalFindings,
    clauses,
    sourceText,
    detProjectClassification
  );

  return finalizePipelineAnalysis({
    rawRequest: sourceText,
    clauses,
    projectClassification,
    findings: finalFindings,
    conversationMeta,
    analysisMeta: {
      source: 'gemini',
      model: model ?? null,
      usage: usage ?? null,
      label: 'AI-Assisted (Gemini + Firewall)',
      fallbackReason: null,
      rejectedAiCount: rejectedAiCandidates.length,
      rejectedAiCandidates,
      promptInjectionNeutralized,
    },
  });
}
