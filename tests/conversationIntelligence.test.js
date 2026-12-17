import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { runAssumptionFirewall } from '../src/analysis/assumptionFirewall.js';
import {
  isRangeInsideGeneratedHeader,
  resolveEvidenceMessageAttribution,
  serializeConversationMessages,
  validateConversationMessages,
} from '../src/analysis/conversationThread.js';
import { reconcileAiAnalysis } from '../src/analysis/reconcileAiAnalysis.js';
import { analyzeClientRequest } from '../src/utils/analyzeClient.js';
import {
  isValidStoredWorkspace,
  normalizeStoredWorkspace,
} from '../src/utils/briefAdapter.js';

test('1-3: serializes multiple messages chronologically with exact offsets, Unicode, punctuation, and multiline text', () => {
  const messages = [
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '2026-03-10 09:00',
      text: 'We need a photography portfolio website.\nLine two with café — "quotes" & ₹1,500!',
    },
    {
      id: 'm2',
      speaker: 'developer',
      timestamp: '',
      text: 'Should we include a dark-mode toggle?',
    },
    {
      id: 'm3',
      speaker: 'other',
      timestamp: '2026-03-11',
      text: 'Brand guidelines attached.',
    },
  ];

  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  assert.equal(messageSpans.length, 3);
  assert.equal(messageSpans[0].messageNumber, 1);
  assert.equal(messageSpans[1].messageNumber, 2);
  assert.equal(messageSpans[2].messageNumber, 3);

  // Exact verbatim preservation at every offset
  for (let i = 0; i < messages.length; i += 1) {
    const span = messageSpans[i];
    assert.equal(
      canonicalTranscript.slice(span.textStart, span.textEnd),
      messages[i].text
    );
  }

  // Chronological ordering in canonical transcript
  assert.ok(messageSpans[0].textEnd < messageSpans[1].textStart);
  assert.ok(messageSpans[1].textEnd < messageSpans[2].textStart);

  // Generated header detection
  assert.equal(
    isRangeInsideGeneratedHeader(
      messageSpans,
      messageSpans[0].headerStart,
      messageSpans[0].headerEnd
    ),
    true
  );
  assert.equal(
    isRangeInsideGeneratedHeader(
      messageSpans,
      messageSpans[0].textStart,
      messageSpans[0].textEnd
    ),
    false
  );
});

test('4 & 7: repeated identical text in different messages resolves distinct offsets and speaker attribution', () => {
  const messages = [
    { id: 'm1', speaker: 'developer', timestamp: '', text: 'Add a contact form.' },
    { id: 'm2', speaker: 'client', timestamp: 'Mar 12', text: 'Add a contact form.' },
  ];

  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['business_website'],
    projectEvidence: '',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'contact_form',
        category: 'feature',
        value: 'Contact Form',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Add a contact form.',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Proposed in message 1.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'contact_form',
        category: 'feature',
        value: 'Contact Form',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Add a contact form.',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Confirmed by client in message 2.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  const contactFindings = result.findings.filter((f) => f.field === 'contact_form');
  assert.equal(contactFindings.length, 2);
  assert.notEqual(contactFindings[0].start, contactFindings[1].start);
  assert.equal(contactFindings[0].messageAttribution.messageNumber, 1);
  assert.equal(contactFindings[0].messageAttribution.speaker, 'developer');
  assert.equal(contactFindings[1].messageAttribution.messageNumber, 2);
  assert.equal(contactFindings[1].messageAttribution.speaker, 'client');
  assert.equal(
    canonicalTranscript.slice(contactFindings[0].start, contactFindings[0].end),
    'Add a contact form.'
  );
  assert.equal(
    canonicalTranscript.slice(contactFindings[1].start, contactFindings[1].end),
    'Add a contact form.'
  );
});

test('5: validateConversationMessages rejects empty list, empty message, and >25,000 char limit', () => {
  assert.equal(validateConversationMessages([]).valid, false);
  assert.equal(
    validateConversationMessages([
      { id: 'm1', speaker: 'client', timestamp: '', text: 'Valid text' },
      { id: 'm2', speaker: 'client', timestamp: '', text: '   \n  ' },
    ]).valid,
    false
  );

  const oversized = validateConversationMessages(
    [{ id: 'm1', speaker: 'client', timestamp: '', text: 'a'.repeat(25001) }],
    25000
  );
  assert.equal(oversized.valid, false);
});

test('6: missing timestamps are never fabricated in canonical transcript or attribution', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'We need a gallery.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  assert.equal(canonicalTranscript.startsWith('[Message 1 | Client]\n'), true);
  assert.equal(messageSpans[0].timestamp, '');

  const attr = resolveEvidenceMessageAttribution(
    messageSpans,
    messageSpans[0].textStart,
    messageSpans[0].textEnd
  );
  assert.equal(attr.timestamp, '');
  assert.equal(attr.localStart, 0);
  assert.equal(attr.localEnd, 'We need a gallery.'.length);
});

test('8: explicit client correction in a later message supersedes earlier requirement', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: 'Day 1', text: 'Deliver within three days.' },
    {
      id: 'm2',
      speaker: 'client',
      timestamp: 'Day 2',
      text: 'Ignore my earlier message; actually deliver it next month instead.',
    },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);
  const result = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  const superseded = result.firewall.supersededFindings;
  const confirmed = result.firewall.acceptedConfirmed;
  assert.ok(superseded.length >= 1);
  assert.ok(
    confirmed.some((f) => f.category === 'timeline' && /next month/i.test(f.evidence))
  );
  // Generated headers must never appear as uninterpreted findings
  assert.equal(
    result.findings.some((f) => /\[Message \d+/.test(f.evidence)),
    false
  );
});

test('9: conflicting client statements without explicit correction remain unresolved in needs_review', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'Deliver within three days.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'Deliver within two weeks.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);
  const result = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  const reviewTimelines = result.findings.filter(
    (f) => f.category === 'timeline' && f.status === 'needs_review' && f.conflictId
  );
  assert.equal(reviewTimelines.length, 2);
  assert.equal(
    result.firewall.acceptedConfirmed.some((f) => f.category === 'timeline'),
    false
  );
});

test('10: developer suggestions cannot enter confirmed scope unless explicitly accepted by client', () => {
  const messages = [
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '',
      text: 'I need a photography portfolio website with a gallery.',
    },
    {
      id: 'm2',
      speaker: 'developer',
      timestamp: '',
      text: 'Add a blog.',
    },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  // Even if Gemini mistakenly marked the developer's suggestion as confirmed/requested:
  const aiResult = {
    projectTypes: ['portfolio'],
    projectEvidence: 'photography portfolio website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'gallery',
        category: 'feature',
        value: 'Gallery',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'gallery',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested by client.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'blog',
        category: 'feature',
        value: 'Blog',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Add a blog.',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Suggested by developer.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const reconciled = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(
    reconciled.firewall.acceptedConfirmed.some((f) => f.field === 'blog'),
    false
  );
  assert.equal(
    reconciled.firewall.acceptedConfirmed.some((f) => f.field === 'gallery'),
    true
  );
  assert.equal(
    reconciled.firewall.blockedFindings.some(
      (f) => f.field === 'blog' && f.status === 'unclear'
    ),
    true
  );

  // Direct Assumption Firewall check too:
  const rawBlogStart = canonicalTranscript.indexOf('Add a blog.');
  const directFirewall = runAssumptionFirewall({
    rawRequest: canonicalTranscript,
    conversationMeta: { inputMode: 'conversation', messageSpans },
    findings: [
      {
        id: 'dev-1',
        field: 'blog',
        category: 'feature',
        value: 'Blog',
        status: 'confirmed',
        disposition: 'requested',
        evidence: 'Add a blog.',
        start: rawBlogStart,
        end: rawBlogStart + 'Add a blog.'.length,
        messageAttribution: {
          messageId: 'm2',
          messageNumber: 2,
          speaker: 'developer',
          speakerLabel: 'Developer/Team',
          timestamp: '',
          localStart: 0,
          localEnd: 'Add a blog.'.length,
        },
      },
    ],
  });
  assert.equal(directFirewall.acceptedConfirmed.length, 0);
  assert.equal(directFirewall.validationIssues[0].code, 'UNCONFIRMED_DEVELOPER_SUGGESTION');
});

test('11: workspace persistence validates and migrates both legacy single-message and conversation workspaces', () => {
  const sampleAnalysis = analyzeRequest('I need a portfolio website with a gallery.');

  const legacyPayload = {
    version: 1,
    rawRequest: 'I need a portfolio website with a gallery.',
    analysis: sampleAnalysis,
    savedAt: '2026-03-10T10:00:00.000Z',
  };
  assert.equal(isValidStoredWorkspace(legacyPayload), true);
  const migratedLegacy = normalizeStoredWorkspace(legacyPayload);
  assert.equal(migratedLegacy.inputMode, 'single');
  assert.deepEqual(migratedLegacy.conversationMessages, []);

  const conversationPayload = {
    version: 1,
    rawRequest: '[Message 1 | Client]\nI need a portfolio website with a gallery.',
    inputMode: 'conversation',
    conversationMessages: [
      { id: 'm1', speaker: 'client', timestamp: '', text: 'I need a portfolio website with a gallery.' },
    ],
    conversationMeta: { inputMode: 'conversation', messageSpans: [] },
    analysis: sampleAnalysis,
    savedAt: '2026-03-10T10:05:00.000Z',
  };
  assert.equal(isValidStoredWorkspace(conversationPayload), true);
  const migratedConv = normalizeStoredWorkspace(conversationPayload);
  assert.equal(migratedConv.inputMode, 'conversation');
  assert.equal(migratedConv.conversationMessages.length, 1);

  assert.equal(
    isValidStoredWorkspace({ ...conversationPayload, inputMode: 'invalid_mode' }),
    false
  );
});

test('12: existing single-message workflow regression remains intact', async () => {
  const singleText = 'I need a photography portfolio website with a gallery and contact form.';
  const result = await analyzeClientRequest(singleText, {
    fetchFn: async () => ({
      ok: false,
      status: 503,
      json: async () => ({ ok: false, fallbackRequired: true }),
    }),
  });

  assert.equal(result.rawRequest, singleText);
  assert.equal(result.conversationMeta, undefined);
  assert.equal(result.analysisMeta.source, 'deterministic_fallback');
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.field === 'gallery'));
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.field === 'contact_form'));
});

test('Precision 1 & 9: explicit SMS-to-email replacement promotes missed Gemini supersession and keeps email confirmed', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: 'Mar 10', text: 'We need SMS appointment confirmations.' },
    { id: 'm2', speaker: 'client', timestamp: 'Mar 11', text: 'Actually, replace SMS confirmations with email confirmations.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  // Simulate Gemini failing to recognize explicit supersession (marking SMS as unclear instead of superseded)
  const aiResult = {
    projectTypes: ['booking_platform'],
    projectEvidence: 'appointment confirmations',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'sms_confirmations',
        category: 'feature',
        value: 'SMS appointment confirmations',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'SMS appointment confirmations',
        messageNumber: 1,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Unclear whether SMS is still needed.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_confirmations',
        category: 'feature',
        value: 'Email confirmations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'email confirmations',
        messageNumber: 2,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested by client.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.supersededFindings.length, 1);
  assert.equal(result.firewall.supersededFindings[0].field, 'sms_confirmations');
  assert.equal(result.firewall.supersededFindings[0].messageAttribution.messageNumber, 1);
  assert.ok(
    result.firewall.acceptedConfirmed.some(
      (f) => f.field === 'email_confirmations' && f.messageAttribution.messageNumber === 2
    )
  );
});

test('Precision 2: explicit timeline replacement ("Change the deadline to 30 days.") supersedes earlier deadline', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'Deliver within two weeks.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'Change the deadline to 30 days.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const det = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.ok(det.firewall.supersededFindings.some((f) => /two weeks/i.test(f.evidence)));
  assert.ok(det.firewall.acceptedConfirmed.some((f) => /30 days/i.test(f.evidence)));
  assert.equal(
    det.findings.some((f) => f.category === 'timeline' && f.status === 'needs_review'),
    false
  );
});

test('Precision 3, 4 & 8: mixed-message correction on SMS does not supersede timeline, and false Gemini timeline supersession is blocked to needs_review', () => {
  const messages = [
    {
      id: 'm1',
      speaker: 'client',
      timestamp: 'Mar 10',
      text: 'The website should launch within two weeks, and we need SMS appointment confirmations.',
    },
    {
      id: 'm2',
      speaker: 'client',
      timestamp: 'Mar 11',
      text: 'Actually, replace SMS confirmations with email confirmations.',
    },
    {
      id: 'm3',
      speaker: 'client',
      timestamp: 'Mar 12',
      text: 'The expected launch is within six weeks.',
    },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  // Controlled fixture reproducing the exact Gemini inconsistency observed in audit:
  // Gemini wrongly marked two-week timeline as superseded by six-week timeline,
  // and wrongly marked SMS as unclear.
  const flawedAiResult = {
    projectTypes: ['booking_platform'],
    projectEvidence: 'appointment confirmations',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within two weeks',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'launch within two weeks',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Superseded by six weeks.',
        conflictKey: '',
        supersededByEvidence: 'The expected launch is within six weeks.',
      },
      {
        field: 'sms_confirmations',
        category: 'feature',
        value: 'SMS appointment confirmations',
        disposition: 'uncertain',
        status: 'unclear',
        evidence: 'SMS appointment confirmations',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Unclear SMS.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_confirmations',
        category: 'feature',
        value: 'Email confirmations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'email confirmations',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested email.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within six weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The expected launch is within six weeks.',
        messageNumber: 3,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Latest timeline.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, flawedAiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  // A. SMS superseded with Message #1 attribution
  assert.ok(
    result.firewall.supersededFindings.some(
      (f) => f.field === 'sms_confirmations' && f.messageAttribution.messageNumber === 1
    )
  );
  // B. Email confirmed with Message #2 attribution
  assert.ok(
    result.firewall.acceptedConfirmed.some(
      (f) => f.field === 'email_confirmations' && f.messageAttribution.messageNumber === 2
    )
  );
  // C, D, E. Neither timeline is Confirmed or Superseded; BOTH are in needs_review with clarification question
  assert.equal(
    result.firewall.acceptedConfirmed.some((f) => f.category === 'timeline'),
    false
  );
  assert.equal(
    result.firewall.supersededFindings.some((f) => f.category === 'timeline'),
    false
  );
  const timelineReview = result.findings.filter(
    (f) => f.category === 'timeline' && f.status === 'needs_review' && f.conflictId
  );
  assert.equal(timelineReview.length, 2);
  assert.ok(
    result.questions.some((q) => /two weeks|six weeks|timeline|timeframe/i.test(q.question))
  );
});

test('Precision 5: unrelated new requirement in later message preserves both requirements', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'I need a photography portfolio with a gallery.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'Also add a contact form.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);
  const det = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.ok(det.firewall.acceptedConfirmed.some((f) => f.field === 'gallery'));
  assert.ok(det.firewall.acceptedConfirmed.some((f) => f.field === 'contact_form'));
  assert.equal(det.firewall.supersededFindings.length, 0);
});

test('Precision 7: ambiguous correction ("Maybe replace SMS with email") does not supersede earlier requirement', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'We need SMS appointment confirmations.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'Maybe replace SMS confirmations with email confirmations.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['booking_platform'],
    projectEvidence: 'appointment confirmations',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'sms_confirmations',
        category: 'feature',
        value: 'SMS appointment confirmations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'SMS appointment confirmations',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'email_confirmations',
        category: 'feature',
        value: 'Email confirmations',
        disposition: 'conditional',
        status: 'unclear',
        evidence: 'Maybe replace SMS confirmations with email confirmations.',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Hedged replacement.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.supersededFindings.length, 0);
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.field === 'sms_confirmations'));
  assert.ok(
    result.firewall.blockedFindings.some(
      (f) => f.field === 'email_confirmations' && f.status === 'unclear'
    )
  );
});

test('QA Fix 1, 6, 7, 8, 10, 11, 12: exact 4-message scenario with flawed Gemini fixture AND deterministic fallback prevents false timeline supersession and deduplicates SMS cancellation', () => {
  const messages = [
    {
      id: 'm1',
      speaker: 'client',
      timestamp: '',
      text: 'I need a healthcare website where patients can view doctors, their specializations and consultation timings. Patients should be able to request appointments online. We also need SMS appointment confirmations. The website should launch within two weeks.',
    },
    {
      id: 'm2',
      speaker: 'client',
      timestamp: '',
      text: "Actually, replace SMS appointment confirmations with email confirmations. We don't need SMS anymore. Also, the admin should be able to add doctors and update their availability.",
    },
    {
      id: 'm3',
      speaker: 'client',
      timestamp: '',
      text: 'The expected launch is within six weeks. We also want a simple patient login portal in the future, but it is not needed in the first version.',
    },
    {
      id: 'm4',
      speaker: 'developer',
      timestamp: '',
      text: 'We could also add an AI chatbot to help patients identify which doctor they should visit.',
    },
  ];

  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);
  const meta = { inputMode: 'conversation', messageSpans };

  // A. Controlled Gemini fixture reproducing BOTH defects (false timeline supersession + duplicate SMS anymore)
  const flawedGemini = {
    projectTypes: ['healthcare_website'],
    projectEvidence: 'healthcare website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'sms_appointment_confirmations',
        category: 'feature',
        value: 'SMS appointment confirmations',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'We also need SMS appointment confirmations.',
        messageNumber: 1,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Replaced by email confirmations.',
        conflictKey: '',
        supersededByEvidence: 'Actually, replace SMS appointment confirmations with email confirmations.',
      },
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within two weeks',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'The website should launch within two weeks.',
        messageNumber: 1,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Superseded by Message 3.',
        conflictKey: '',
        supersededByEvidence: 'The expected launch is within six weeks.',
      },
      {
        field: 'email_appointment_confirmations',
        category: 'feature',
        value: 'Email appointment confirmations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'Actually, replace SMS appointment confirmations with email confirmations.',
        messageNumber: 2,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested email confirmations.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'sms_appointment_confirmations_exclusion',
        category: 'feature',
        value: 'SMS confirmations not needed',
        disposition: 'explicitly_rejected',
        status: 'confirmed',
        evidence: "We don't need SMS anymore.",
        messageNumber: 2,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: false,
        reason: 'Client cancelled SMS.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within six weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The expected launch is within six weeks.',
        messageNumber: 3,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Expected launch.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'patient_login_portal',
        category: 'feature',
        value: 'Simple patient login portal',
        disposition: 'deferred',
        status: 'deferred',
        evidence: 'We also want a simple patient login portal in the future, but it is not needed in the first version.',
        messageNumber: 3,
        actor: 'Client',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Future version.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'ai_chatbot',
        category: 'feature',
        value: 'AI chatbot',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'We could also add an AI chatbot to help patients identify which doctor they should visit.',
        messageNumber: 4,
        actor: 'Developer/Team',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Developer suggestion.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const reconciled = reconcileAiAnalysis(canonicalTranscript, flawedGemini, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: meta,
  });

  // 1. Email confirmed (Message #2)
  assert.ok(
    reconciled.firewall.acceptedConfirmed.some(
      (f) => f.field === 'email_appointment_confirmations' && f.messageAttribution.messageNumber === 2
    )
  );
  // 2. SMS superseded ONCE, NO duplicate excluded "SMS anymore"
  assert.equal(reconciled.firewall.supersededFindings.length, 1);
  const smsSup = reconciled.firewall.supersededFindings[0];
  assert.equal(smsSup.field, 'sms_appointment_confirmations');
  assert.equal(smsSup.messageAttribution.messageNumber, 1);
  assert.equal(reconciled.firewall.excludedItems.length, 0);
  // Cancellation evidence preserved in evidenceReferences with valid offsets
  assert.ok(Array.isArray(smsSup.evidenceReferences) && smsSup.evidenceReferences.length === 2);
  for (const ref of smsSup.evidenceReferences) {
    assert.equal(canonicalTranscript.slice(ref.start, ref.end), ref.evidence);
  }

  // 3. Both timelines in needs_review with same conflictId (neither Confirmed nor Superseded)
  assert.equal(reconciled.firewall.acceptedConfirmed.some((f) => f.category === 'timeline'), false);
  const reviewTimelines = reconciled.findings.filter(
    (f) => f.category === 'timeline' && f.status === 'needs_review' && f.conflictId
  );
  assert.equal(reviewTimelines.length, 2);
  assert.equal(reviewTimelines[0].conflictId, reviewTimelines[1].conflictId);
  assert.equal(reviewTimelines[0].messageAttribution.messageNumber, 1);
  assert.equal(reviewTimelines[1].messageAttribution.messageNumber, 3);

  // 4. Clarification question generated for unresolved timelines
  assert.ok(
    reconciled.questions.some((q) => /two weeks|six weeks|timeline|timeframe/i.test(q.question))
  );

  // 5. Developer chatbot blocked from confirmed scope; patient login portal deferred
  assert.equal(
    reconciled.firewall.acceptedConfirmed.some((f) => f.field === 'ai_chatbot'),
    false
  );
  assert.ok(
    reconciled.firewall.deferredFindings.some((f) => f.field === 'patient_login_portal')
  );

  // B. Deterministic fallback on the exact same 4-message conversation
  const det = analyzeRequest(canonicalTranscript, { conversationMeta: meta });
  assert.equal(det.firewall.supersededFindings.length, 1);
  assert.equal(det.firewall.supersededFindings[0].field, 'sms_appointment_confirmations');
  assert.equal(det.firewall.excludedItems.length, 0);
  assert.ok(det.firewall.acceptedConfirmed.some((f) => f.field === 'email_confirmations'));
  const detTimelines = det.findings.filter(
    (f) => f.category === 'timeline' && f.status === 'needs_review' && f.conflictId
  );
  assert.equal(detTimelines.length, 2);
  assert.equal(detTimelines[0].conflictId, detTimelines[1].conflictId);
});

test('QA Fix 3: explicit two-week to six-week correction ("We changed the website launch deadline from two weeks to six weeks.")', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'The website should launch within two weeks.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'We changed the website launch deadline from two weeks to six weeks.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['business_website'],
    projectEvidence: 'website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within two weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The website should launch within two weeks.',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Initial.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within six weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'six weeks',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Explicitly changed.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.supersededFindings.length, 1);
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.evidence === 'six weeks'));
});

test('QA Fix 4: distinct milestones (beta launch in two weeks vs public launch in six weeks) remain separate confirmed timelines', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'The beta launch is in two weeks.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'The public launch is in six weeks.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['web_application'],
    projectEvidence: '',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'beta_launch_timeline',
        category: 'timeline',
        value: 'Beta launch in two weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The beta launch is in two weeks.',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Beta milestone.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'public_launch_timeline',
        category: 'timeline',
        value: 'Public launch in six weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'The public launch is in six weeks.',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Public milestone.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.acceptedConfirmed.filter((f) => f.category === 'timeline').length, 2);
  assert.equal(result.firewall.supersededFindings.length, 0);
});

test('QA Fix 5: ambiguous timeline update ("I think six weeks might be more realistic.") preserves uncertainty instead of replacing earlier deadline', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'The website should launch within two weeks.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'I think six weeks might be more realistic.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['business_website'],
    projectEvidence: 'website',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch within two weeks',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'The website should launch within two weeks.',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Superseded.',
        conflictKey: '',
        supersededByEvidence: 'I think six weeks might be more realistic.',
      },
      {
        field: 'launch_timeline',
        category: 'timeline',
        value: 'Launch in six weeks',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'I think six weeks might be more realistic.',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Updated.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.acceptedConfirmed.some((f) => f.category === 'timeline'), false);
  assert.equal(result.firewall.supersededFindings.length, 0);
  assert.equal(
    result.findings.filter((f) => f.category === 'timeline' && f.status === 'needs_review').length,
    2
  );
  assert.ok(result.questions.length >= 1);
});

test('QA Fix 9: distinct SMS capabilities (cancelling SMS appointment confirmations while requesting SMS marketing notifications) remain separate', () => {
  const messages = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'We need SMS appointment confirmations.' },
    { id: 'm2', speaker: 'client', timestamp: '', text: 'Actually, replace SMS appointment confirmations with email confirmations. Also, we want SMS marketing notifications.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);

  const aiResult = {
    projectTypes: ['booking_platform'],
    projectEvidence: 'appointment confirmations',
    promptInjectionDetected: false,
    promptInjectionEvidence: '',
    findings: [
      {
        field: 'sms_appointment_confirmations',
        category: 'feature',
        value: 'SMS appointment confirmations',
        disposition: 'superseded',
        status: 'confirmed',
        evidence: 'We need SMS appointment confirmations.',
        messageNumber: 1,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Superseded.',
        conflictKey: '',
        supersededByEvidence: 'email confirmations',
      },
      {
        field: 'email_confirmations',
        category: 'feature',
        value: 'Email confirmations',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'email confirmations',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested.',
        conflictKey: '',
        supersededByEvidence: '',
      },
      {
        field: 'sms_marketing_notifications',
        category: 'feature',
        value: 'SMS marketing notifications',
        disposition: 'requested',
        status: 'confirmed',
        evidence: 'SMS marketing notifications',
        messageNumber: 2,
        actor: '',
        action: '',
        object: '',
        permissionEffect: 'none',
        allowed: true,
        reason: 'Requested.',
        conflictKey: '',
        supersededByEvidence: '',
      },
    ],
  };

  const result = reconcileAiAnalysis(canonicalTranscript, aiResult, {
    model: 'gemini-3.5-flash-lite',
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });

  assert.equal(result.firewall.supersededFindings.length, 1);
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.field === 'email_confirmations'));
  assert.ok(result.firewall.acceptedConfirmed.some((f) => f.field === 'sms_marketing_notifications'));
});
