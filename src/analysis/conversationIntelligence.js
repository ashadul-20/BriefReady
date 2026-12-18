import {
  isRangeInsideGeneratedHeader,
  resolveEvidenceMessageAttribution,
} from './conversationThread.js';

const CLIENT_ACCEPTANCE_RE =
  /\b(?:yes|agreed|approve[d]?|confirmed|sounds\s+good|go\s+ahead|let'?s\s+(?:do|use|include|add)|we\s+want\s+that|works\s+for\s+us|please\s+(?:add|include)\s+(?:that|it))\b/i;

const EXPLICIT_CORRECTION_CUE_RE =
  /\b(?:correction\s*:|ignore\s+(?:my\s+|our\s+)?earlier|instead(?:\s+of)?|actually|switch(?:ing)?\s+(?:from\s+\S+\s+)?to|change[d]?\s+(?:the\s+)?(?:\S+\s+){0,4}(?:to|from)|replace[d]?\s+(?:[\w\s]{1,40}?\s+)?(?:with|by)|no\s+longer\s+(?:want|need|require)|cancel\s+(?:the\s+)?(?:earlier|previous)?|drop\s+(?:the\s+)?(?:earlier|previous)?|forget\s+(?:the\s+)?earlier|rather\s+than|update:|not\s+(?:sms|email|two\s+weeks)|not\s+(?:only\s+)?(?:[a-z0-9-]+\s+){1,3}alone)\b/i;

const AMBIGUOUS_CORRECTION_RE =
  /\b(?:maybe|might|possibly|perhaps|not\s+sure|unsure|considering|could\s+(?:we|you)?|i\s+think|more\s+realistic|probably)\b/i;

const PLATFORM_DOMAIN_RE =
  /\b(?:android|ios|mobile\s+platforms?|target_platforms|launch_platform|release_platform|android_only|ios_only|cross[- ]platform)\b/i;

const TIMELINE_DOMAIN_RE =
  /\b(?:timeline|deadline|duration|launch|deliver|delivery|week|weeks|day|days|month|months|schedule)\b/i;

const NOTIFICATION_DOMAIN_RE =
  /\b(?:sms|text\s+message|email|e-mail|mail|notification|notifications|confirmation|confirmations|reminder|reminders|alert|alerts)\b/i;

const PAYMENT_DOMAIN_RE =
  /\b(?:payment|payments|pay|cod|cash|stripe|razorpay|paypal|card|venue)\b/i;

const TOPIC_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'need', 'want', 'should', 'must', 'will',
  'website', 'site', 'app', 'application', 'feature', 'use', 'add', 'include',
  'dont', 'don', 'not', 'anymore', 'longer', 'needed', 'required', 'exclusion',
  'excluded', 'confirmed', 'appointment', 'appointments',
]);

/**
 * Remove any clause whose span overlaps a generated conversation message header
 * (`[Message N | Speaker ...]`) so metadata is never extracted as client evidence.
 *
 * @param {Array<object>} clauses
 * @param {Array<object>} [messageSpans=[]]
 * @returns {Array<object>}
 */
export function filterHeaderClauses(clauses = [], messageSpans = []) {
  if (!Array.isArray(clauses) || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return Array.isArray(clauses) ? clauses : [];
  }

  return clauses.filter(
    (clause) =>
      clause &&
      !isRangeInsideGeneratedHeader(messageSpans, clause.start, clause.end)
  );
}

function getAttributeDomain(finding) {
  if (!finding || typeof finding !== 'object') return null;
  const combined = `${finding.field ?? ''} ${finding.value ?? ''} ${finding.evidence ?? ''}`;
  if (PLATFORM_DOMAIN_RE.test(combined)) return 'platform';
  if (finding.category === 'timeline') return 'timeline';
  if (finding.category === 'payment') return 'payment';
  if (TIMELINE_DOMAIN_RE.test(combined)) return 'timeline';
  if (NOTIFICATION_DOMAIN_RE.test(combined)) return 'notification';
  if (PAYMENT_DOMAIN_RE.test(combined)) return 'payment';
  return null;
}

/**
 * Distinguish distinct project milestones (e.g. beta launch vs public launch)
 * while grouping equivalent general launch/delivery phrases together.
 */
export function getTimelineMilestoneKey(finding, contextText = '') {
  const combined = `${finding?.field ?? ''} ${finding?.value ?? ''} ${finding?.evidence ?? ''} ${contextText}`;
  if (/\bbeta\b/i.test(combined)) return 'beta_launch';
  if (/\bpublic\b/i.test(combined)) return 'public_launch';
  if (/\bmvp\b/i.test(combined)) return 'mvp_launch';
  if (/\bphase\s*(?:2|two|3|three)\b/i.test(combined)) return 'later_phase';
  return 'primary_launch';
}

function extractContentTokens(finding) {
  const combined = `${finding?.field ?? ''} ${finding?.value ?? ''} ${finding?.evidence ?? ''}`;
  const rawTokens = combined.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  return [...new Set(rawTokens.filter((t) => !TOPIC_STOPWORDS.has(t)))];
}

function getEnclosingSentenceInMessage(rawRequest, messageSpan, start, end) {
  if (typeof rawRequest !== 'string' || !messageSpan) return '';
  const msgText = rawRequest.slice(messageSpan.textStart, messageSpan.textEnd);
  const localStart = Math.max(0, start - messageSpan.textStart);
  const localEnd = Math.min(msgText.length, end - messageSpan.textStart);

  let sentStart = 0;
  for (let i = localStart - 1; i >= 0; i -= 1) {
    if (msgText[i] === '\n' || msgText[i] === '.' || msgText[i] === '!' || msgText[i] === '?') {
      sentStart = i + 1;
      break;
    }
  }

  let sentEnd = msgText.length;
  for (let i = localEnd; i < msgText.length; i += 1) {
    if (msgText[i] === '\n' || msgText[i] === '.' || msgText[i] === '!' || msgText[i] === '?') {
      sentEnd = i + 1;
      break;
    }
  }

  return msgText.slice(sentStart, sentEnd).trim();
}

export function clauseExplicitlyReplacesFinding(clauseText, earlierFinding, laterFinding = null) {
  if (typeof clauseText !== 'string' || !clauseText.trim()) {
    return false;
  }
  if (!EXPLICIT_CORRECTION_CUE_RE.test(clauseText)) {
    return false;
  }
  if (AMBIGUOUS_CORRECTION_RE.test(clauseText)) {
    return false;
  }

  const earlierDomain = getAttributeDomain(earlierFinding);
  const laterDomain = laterFinding ? getAttributeDomain(laterFinding) : earlierDomain;

  if (earlierDomain && laterDomain && earlierDomain !== laterDomain) {
    return false;
  }

  if (earlierDomain === 'timeline') {
    if (!TIMELINE_DOMAIN_RE.test(clauseText)) {
      return false;
    }
    if (laterFinding) {
      const m1 = getTimelineMilestoneKey(earlierFinding);
      const m2 = getTimelineMilestoneKey(laterFinding, clauseText);
      if (m1 !== m2) {
        return false;
      }
    }
    return true;
  }
  if (earlierDomain === 'platform') {
    return PLATFORM_DOMAIN_RE.test(clauseText);
  }
  if (earlierDomain === 'notification') {
    return NOTIFICATION_DOMAIN_RE.test(clauseText);
  }
  if (earlierDomain === 'payment') {
    return PAYMENT_DOMAIN_RE.test(clauseText);
  }

  if (laterFinding && earlierFinding?.category && laterFinding.category !== earlierFinding.category) {
    return false;
  }

  const lowerClause = clauseText.toLowerCase();
  const earlierTokens = extractContentTokens(earlierFinding);
  return earlierTokens.some((tok) => lowerClause.includes(tok));
}

function isSuggestionAcceptedByLaterClientMessage(finding, allFindings, messageSpans, rawRequest) {
  if (!finding || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return false;
  }

  const hasLaterConfirmedClientMatch = allFindings.some((other) => {
    if (!other || other.id === finding.id) return false;
    if (other.field !== finding.field) return false;
    if (other.status !== 'confirmed' || other.disposition !== 'requested') return false;
    const otherAttr = resolveEvidenceMessageAttribution(messageSpans, other.start, other.end);
    return Boolean(otherAttr && otherAttr.speaker === 'client' && other.start > finding.end);
  });

  if (hasLaterConfirmedClientMatch) {
    return true;
  }

  const fieldWords = String(finding.field ?? '')
    .split('_')
    .filter((w) => w.length >= 3);

  return messageSpans.some((span) => {
    if (span.speaker !== 'client' || span.textStart <= finding.end) {
      return false;
    }
    const msgText =
      typeof rawRequest === 'string'
        ? rawRequest.slice(span.textStart, span.textEnd)
        : '';
    if (!CLIENT_ACCEPTANCE_RE.test(msgText)) {
      return false;
    }
    if (fieldWords.length === 0) {
      return false;
    }
    const lower = msgText.toLowerCase();
    return fieldWords.some((word) => lower.includes(word.toLowerCase()));
  });
}

/**
 * Attach exact message attribution (`messageId`, `messageNumber`, `speaker`,
 * `timestamp`, `localStart`, `localEnd`) to findings and enforce that
 * Developer/Team suggestions cannot become confirmed scope unless explicitly
 * accepted by a Client message.
 */
export function applyConversationAttribution(findings = [], messageSpans = [], rawRequest = '') {
  if (!Array.isArray(findings) || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return Array.isArray(findings) ? findings : [];
  }

  const mapped = [];

  for (const finding of findings) {
    if (!finding || typeof finding !== 'object') {
      continue;
    }

    if (isRangeInsideGeneratedHeader(messageSpans, finding.start, finding.end)) {
      if (finding.category === 'uninterpreted') {
        continue;
      }
      mapped.push({
        ...finding,
        status: 'needs_review',
        reason: 'Evidence span overlapped generated message header and was blocked.',
      });
      continue;
    }

    const attribution = resolveEvidenceMessageAttribution(
      messageSpans,
      finding.start,
      finding.end
    );

    const evidenceReferences = Array.isArray(finding.evidenceReferences)
      ? finding.evidenceReferences.map((ref) => {
          const refAttr = resolveEvidenceMessageAttribution(
            messageSpans,
            ref?.start,
            ref?.end
          );
          return refAttr ? { ...ref, messageAttribution: refAttr } : ref;
        })
      : finding.evidenceReferences;

    if (
      attribution &&
      attribution.speaker === 'developer' &&
      finding.status === 'confirmed' &&
      finding.disposition === 'requested'
    ) {
      const accepted = isSuggestionAcceptedByLaterClientMessage(
        finding,
        findings,
        messageSpans,
        rawRequest
      );

      if (!accepted) {
        mapped.push({
          ...finding,
          status: 'unclear',
          disposition: 'conditional',
          clientAccepted: false,
          messageAttribution: attribution,
          evidenceReferences,
          reason: `Suggested by Developer/Team in Message #${attribution.messageNumber}; awaiting explicit client confirmation.`,
        });
        continue;
      }

      mapped.push({
        ...finding,
        clientAccepted: true,
        messageAttribution: attribution,
        evidenceReferences,
      });
      continue;
    }

    mapped.push({
      ...finding,
      ...(attribution ? { messageAttribution: attribution } : {}),
      evidenceReferences,
    });
  }

  return mapped;
}

/**
 * Determine whether an `explicitly_rejected` finding (`rej`) is simply reinforcing
 * cancellation of an already-superseded capability (`sup`) in the same message
 * (e.g., "replace SMS appointment confirmations with email confirmations. We don't need SMS anymore."),
 * rather than cancelling a distinct capability (e.g., "SMS marketing notifications").
 */
function isRedundantCancellationForSuperseded(superseded, rejected, getAttr) {
  if (!superseded || !rejected) return false;
  if (rejected.disposition !== 'explicitly_rejected') return false;

  const supDomain = getAttributeDomain(superseded);
  const rejDomain = getAttributeDomain(rejected);
  if (supDomain && rejDomain && supDomain !== rejDomain) {
    return false;
  }

  const supTokens = extractContentTokens(superseded);
  const rejTokens = extractContentTokens(rejected);
  if (rejTokens.length === 0 || supTokens.length === 0) return false;

  const supSet = new Set(supTokens);
  // Every non-stopword capability token in the redundant cancellation must already
  // be covered by the superseded finding (e.g. ['sms'] ⊆ ['sms', 'confirmations']),
  // preventing blind merging of distinct capabilities like "SMS marketing notifications".
  const allRejTokensCovered = rejTokens.every((t) => supSet.has(t));
  if (!allRejTokensCovered) {
    return false;
  }

  const supAttr = getAttr(superseded);
  const rejAttr = getAttr(rejected);
  return Boolean(supAttr && rejAttr && rejAttr.messageNumber > supAttr.messageNumber);
}

/**
 * Attribute-level conversation correction, contradiction, and duplicate-cancellation
 * reconciler. Runs on BOTH Gemini-reconciled and deterministic multi-message findings.
 */
export function reconcileConversationCorrections(findings = [], messageSpans = [], rawRequest = '') {
  if (!Array.isArray(findings) || !Array.isArray(messageSpans) || messageSpans.length < 2) {
    return Array.isArray(findings) ? findings : [];
  }

  const working = findings.map((f) => ({ ...f }));
  let conflictCounter = working.reduce((max, f) => {
    const match = String(f?.conflictId ?? '').match(/(\d+)$/);
    return match ? Math.max(max, Number.parseInt(match[1], 10)) : max;
  }, 0);

  const nextConflictId = () => {
    conflictCounter += 1;
    return `conflict-${String(conflictCounter).padStart(3, '0')}`;
  };

  const getAttr = (f) =>
    f.messageAttribution ?? resolveEvidenceMessageAttribution(messageSpans, f.start, f.end);

  // 1. Validate existing `superseded` findings (reject unsupported Gemini supersessions)
  for (let i = 0; i < working.length; i += 1) {
    const earlier = working[i];
    if (earlier.disposition !== 'superseded') continue;

    const earlierAttr = getAttr(earlier);
    if (!earlierAttr) continue;

    let replacement = earlier.supersededBy
      ? working.find((f) => f.id === earlier.supersededBy)
      : null;

    if (!replacement) {
      const earlierDomain = getAttributeDomain(earlier);
      replacement =
        working.find((other) => {
          if (other.id === earlier.id || other.disposition === 'superseded') return false;
          const otherAttr = getAttr(other);
          if (!otherAttr || otherAttr.messageNumber <= earlierAttr.messageNumber) return false;
          if (earlierDomain && getAttributeDomain(other) === earlierDomain) return true;
          return other.field === earlier.field;
        }) ?? null;
    }

    if (!replacement) {
      // Unlinked superseded finding with no verified replacement cannot stay superseded
      working[i] = {
        ...earlier,
        status: 'needs_review',
        disposition: 'uncertain',
        supersededBy: null,
        reason: 'Superseded claim lacked a verifiable replacement requirement.',
      };
      continue;
    }

    const laterAttr = getAttr(replacement);
    if (!laterAttr || laterAttr.messageNumber <= earlierAttr.messageNumber) continue;

    const laterSpan = messageSpans.find((s) => s.messageNumber === laterAttr.messageNumber);
    const laterSentence = getEnclosingSentenceInMessage(
      rawRequest,
      laterSpan,
      replacement.start,
      replacement.end
    );

    if (!clauseExplicitlyReplacesFinding(laterSentence, earlier, replacement)) {
      const cid = earlier.conflictId || replacement.conflictId || nextConflictId();
      working[i] = {
        ...earlier,
        status: 'needs_review',
        disposition: 'uncertain',
        supersededBy: null,
        conflictId: cid,
        reason: `Conflicting requirement with Message #${laterAttr.messageNumber} without explicit replacement wording.`,
      };
      const repIdx = working.findIndex((f) => f.id === replacement.id);
      if (repIdx !== -1) {
        working[repIdx] = {
          ...working[repIdx],
          status: 'needs_review',
          disposition: 'uncertain',
          conflictId: cid,
          reason: `Conflicts with Message #${earlierAttr.messageNumber} without explicit replacement wording.`,
        };
      }
    }
  }

  // 2. Promote explicit replacements that Gemini or deterministic extraction missed
  for (let j = 0; j < working.length; j += 1) {
    const later = working[j];
    if (later.disposition === 'superseded' || later.disposition === 'deferred') continue;
    if (later.status === 'needs_review' && !later.conflictId) continue;

    const laterAttr = getAttr(later);
    if (!laterAttr || laterAttr.speaker !== 'client') continue;

    const laterSpan = messageSpans.find((s) => s.messageNumber === laterAttr.messageNumber);
    const laterSentence = getEnclosingSentenceInMessage(
      rawRequest,
      laterSpan,
      later.start,
      later.end
    );

    if (!EXPLICIT_CORRECTION_CUE_RE.test(laterSentence) || AMBIGUOUS_CORRECTION_RE.test(laterSentence)) {
      continue;
    }

    const laterDomain = getAttributeDomain(later);

    for (let i = 0; i < working.length; i += 1) {
      if (i === j) continue;
      const earlier = working[i];
      const earlierDomain = getAttributeDomain(earlier);
      if (
        earlier.disposition === 'superseded' ||
        earlier.disposition === 'deferred' ||
        (earlier.disposition === 'explicitly_rejected' && earlierDomain !== 'platform')
      ) {
        continue;
      }

      const earlierAttr = getAttr(earlier);
      if (!earlierAttr || earlierAttr.speaker !== 'client') continue;
      if (earlierAttr.messageNumber >= laterAttr.messageNumber) continue;
      const sameTarget =
        (laterDomain && earlierDomain && laterDomain === earlierDomain) ||
        earlier.field === later.field;
      if (!sameTarget) continue;

      if (
        String(earlier.evidence ?? '').trim().toLowerCase() ===
          String(later.evidence ?? '').trim().toLowerCase() &&
        earlier.field === later.field
      ) {
        continue;
      }

      if (!clauseExplicitlyReplacesFinding(laterSentence, earlier, later)) {
        continue;
      }

      working[i] = {
        ...earlier,
        status: 'confirmed',
        disposition: 'superseded',
        conflictId: null,
        supersededBy: later.id,
        ...(earlierDomain === 'platform' ? { allowed: true, permissionEffect: 'none' } : {}),
        reason: `Superseded by Message #${laterAttr.messageNumber} (${later.evidence}).`,
      };

      const laterNegated =
        laterDomain !== 'platform' &&
        (later.ruleId?.endsWith('.negated') ||
          /\b(?:don't|do\s+not|no\s+longer|without|exclude)\b/i.test(later.evidence ?? ''));

      working[j] = {
        ...working[j],
        status: 'confirmed',
        disposition: laterNegated ? 'explicitly_rejected' : 'requested',
        conflictId: null,
        ...(laterDomain === 'platform' ? { allowed: true, permissionEffect: 'none' } : {}),
        reason: `Confirmed client correction from Message #${laterAttr.messageNumber}.`,
      };
    }
  }

  // 3. Catch unresolved cross-message timeline contradictions per milestone
  const confirmedTimelines = working
    .map((f, idx) => ({ f, idx, attr: getAttr(f) }))
    .filter(
      ({ f, attr }) =>
        attr &&
        attr.speaker === 'client' &&
        getAttributeDomain(f) === 'timeline' &&
        f.status === 'confirmed' &&
        f.disposition === 'requested'
    );

  if (confirmedTimelines.length >= 2) {
    const byMilestone = new Map();
    for (const entry of confirmedTimelines) {
      const span = messageSpans.find((s) => s.messageNumber === entry.attr.messageNumber);
      const sentence = getEnclosingSentenceInMessage(
        rawRequest,
        span,
        entry.f.start,
        entry.f.end
      );
      const milestone = getTimelineMilestoneKey(entry.f, sentence);
      const list = byMilestone.get(milestone) ?? [];
      list.push(entry);
      byMilestone.set(milestone, list);
    }

    for (const [, group] of byMilestone.entries()) {
      if (group.length < 2) continue;
      const distinctMessages = new Set(group.map((x) => x.attr.messageNumber));
      const distinctEvidence = new Set(
        group.map((x) => String(x.f.evidence ?? '').trim().toLowerCase())
      );
      if (distinctMessages.size >= 2 && distinctEvidence.size >= 2) {
        const cid = nextConflictId();
        for (const entry of group) {
          working[entry.idx] = {
            ...entry.f,
            status: 'needs_review',
            disposition: 'uncertain',
            conflictId: cid,
            reason: `Conflicting timeline statements across client messages require clarification.`,
          };
        }
      }
    }
  }

  // 4. Deduplicate redundant cancellation statements that reinforce an already-superseded capability
  //    (e.g., "We don't need SMS anymore." after "replace SMS appointment confirmations with email confirmations"),
  //    preserving the cancellation quote inside the superseded finding's `evidenceReferences`.
  const redundantIds = new Set();
  for (let i = 0; i < working.length; i += 1) {
    const sup = working[i];
    if (sup.disposition !== 'superseded') continue;

    for (let k = 0; k < working.length; k += 1) {
      if (k === i || redundantIds.has(working[k].id)) continue;
      const candidate = working[k];
      if (!isRedundantCancellationForSuperseded(sup, candidate, getAttr)) continue;

      redundantIds.add(candidate.id);
      const existingRefs = Array.isArray(sup.evidenceReferences) && sup.evidenceReferences.length > 0
        ? [...sup.evidenceReferences]
        : [
            {
              evidence: sup.evidence,
              start: sup.start,
              end: sup.end,
              clauseId: sup.clauseId ?? null,
              ...(getAttr(sup) ? { messageAttribution: getAttr(sup) } : {}),
            },
          ];

      const alreadyHasSpan = existingRefs.some(
        (ref) => ref.start === candidate.start && ref.end === candidate.end
      );
      if (!alreadyHasSpan) {
        existingRefs.push({
          evidence: candidate.evidence,
          start: candidate.start,
          end: candidate.end,
          clauseId: candidate.clauseId ?? null,
          ...(getAttr(candidate) ? { messageAttribution: getAttr(candidate) } : {}),
        });
      }

      const candAttr = getAttr(candidate);
      working[i] = {
        ...working[i],
        evidenceReferences: existingRefs,
        reason: `${sup.reason || 'Superseded by later client replacement.'} Cancellation reinforced in Message #${candAttr?.messageNumber ?? '?'}: "${candidate.evidence}".`,
      };
    }
  }

  return redundantIds.size > 0
    ? working.filter((f) => !redundantIds.has(f.id))
    : working;
}
