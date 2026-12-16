export const CONVERSATION_SPEAKERS = [
  { id: 'client', label: 'Client' },
  { id: 'developer', label: 'Developer/Team' },
  { id: 'other', label: 'Other' },
];

const SPEAKER_LABEL_MAP = new Map(
  CONVERSATION_SPEAKERS.map((entry) => [entry.id, entry.label])
);

export function normalizeSpeaker(speaker) {
  const key = String(speaker ?? '').trim().toLowerCase();
  if (key === 'developer' || key === 'team' || key === 'developer/team') {
    return 'developer';
  }
  if (key === 'other') {
    return 'other';
  }
  return 'client';
}

export function getSpeakerLabel(speaker) {
  return SPEAKER_LABEL_MAP.get(normalizeSpeaker(speaker)) ?? 'Client';
}

/**
 * Deterministically serialize an ordered list of conversation messages into
 * a single canonical transcript string while recording exact character offsets
 * for every message's original text and generated header.
 *
 * Never modifies, trims, or paraphrases original message text, and never
 * fabricates missing dates or timestamps.
 *
 * @param {Array<{ id?: string, speaker?: string, timestamp?: string, text?: string }>} messages
 * @returns {{
 *   canonicalTranscript: string,
 *   messageSpans: Array<{
 *     messageId: string,
 *     messageNumber: number,
 *     speaker: 'client' | 'developer' | 'other',
 *     speakerLabel: string,
 *     timestamp: string,
 *     headerStart: number,
 *     headerEnd: number,
 *     textStart: number,
 *     textEnd: number,
 *     textLength: number
 *   }>
 * }}
 */
export function serializeConversationMessages(messages = []) {
  const safeMessages = Array.isArray(messages) ? messages : [];
  if (safeMessages.length === 0) {
    return { canonicalTranscript: '', messageSpans: [] };
  }

  let cursor = 0;
  const parts = [];
  const messageSpans = [];

  for (let i = 0; i < safeMessages.length; i += 1) {
    const rawMsg = safeMessages[i] ?? {};
    const messageNumber = i + 1;
    const messageId =
      typeof rawMsg.id === 'string' && rawMsg.id.trim().length > 0
        ? rawMsg.id
        : `msg-${messageNumber}`;
    const speaker = normalizeSpeaker(rawMsg.speaker);
    const speakerLabel = getSpeakerLabel(speaker);
    const timestamp =
      typeof rawMsg.timestamp === 'string' ? rawMsg.timestamp.trim() : '';
    const originalText = typeof rawMsg.text === 'string' ? rawMsg.text : '';

    if (i > 0) {
      parts.push('\n\n');
      cursor += 2;
    }

    const header = timestamp
      ? `[Message ${messageNumber} | ${speakerLabel} | ${timestamp}]`
      : `[Message ${messageNumber} | ${speakerLabel}]`;
    const headerStart = cursor;
    const headerEnd = headerStart + header.length;

    parts.push(header);
    parts.push('\n');
    cursor = headerEnd + 1;

    const textStart = cursor;
    const textEnd = textStart + originalText.length;

    parts.push(originalText);
    cursor = textEnd;

    messageSpans.push({
      messageId,
      messageNumber,
      speaker,
      speakerLabel,
      timestamp,
      headerStart,
      headerEnd,
      textStart,
      textEnd,
      textLength: originalText.length,
    });
  }

  return {
    canonicalTranscript: parts.join(''),
    messageSpans,
  };
}

/**
 * Validate conversation messages and serialized length before analysis.
 *
 * @param {Array<{ id?: string, speaker?: string, timestamp?: string, text?: string }>} messages
 * @param {number} [maxLength=25000]
 * @returns {{
 *   valid: boolean,
 *   error: string | null,
 *   canonicalTranscript: string,
 *   messageSpans: Array<object>
 * }}
 */
export function validateConversationMessages(messages, maxLength = 25000) {
  const safeMessages = Array.isArray(messages) ? messages : [];
  if (safeMessages.length === 0) {
    return {
      valid: false,
      error: 'Please add at least one conversation message before analysing.',
      canonicalTranscript: '',
      messageSpans: [],
    };
  }

  for (let i = 0; i < safeMessages.length; i += 1) {
    const text = safeMessages[i]?.text;
    if (typeof text !== 'string' || text.trim().length === 0) {
      return {
        valid: false,
        error: `Message #${i + 1} is empty. Please enter message text or remove empty messages before analysing.`,
        canonicalTranscript: '',
        messageSpans: [],
      };
    }
  }

  const { canonicalTranscript, messageSpans } = serializeConversationMessages(safeMessages);
  if (canonicalTranscript.length > maxLength) {
    return {
      valid: false,
      error: `Serialized conversation exceeds ${maxLength.toLocaleString()} characters (${canonicalTranscript.length.toLocaleString()} characters). Please shorten or split the conversation before analysing.`,
      canonicalTranscript,
      messageSpans,
    };
  }

  return {
    valid: true,
    error: null,
    canonicalTranscript,
    messageSpans,
  };
}

/**
 * Return true if [start, end) overlaps any generated conversation message header.
 * Prevents generated metadata from ever being mistaken for client evidence.
 *
 * @param {Array<object>} messageSpans
 * @param {number} start
 * @param {number} end
 * @returns {boolean}
 */
export function isRangeInsideGeneratedHeader(messageSpans, start, end) {
  if (!Array.isArray(messageSpans) || messageSpans.length === 0) {
    return false;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) {
    return false;
  }
  return messageSpans.some(
    (span) => start < span.headerEnd && end > span.headerStart
  );
}

/**
 * Find the single message span that strictly contains [start, end).
 * Returns null if the range overlaps a generated header or crosses message boundaries.
 *
 * @param {Array<object>} messageSpans
 * @param {number} start
 * @param {number} end
 * @returns {object | null}
 */
export function findMessageSpanForRange(messageSpans, start, end) {
  if (!Array.isArray(messageSpans) || messageSpans.length === 0) {
    return null;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) {
    return null;
  }
  return (
    messageSpans.find(
      (span) => start >= span.textStart && end <= span.textEnd
    ) ?? null
  );
}

/**
 * Resolve exact message attribution and message-local offsets for a canonical range.
 *
 * @param {Array<object>} messageSpans
 * @param {number} start
 * @param {number} end
 * @returns {{
 *   messageId: string,
 *   messageNumber: number,
 *   speaker: 'client' | 'developer' | 'other',
 *   speakerLabel: string,
 *   timestamp: string,
 *   localStart: number,
 *   localEnd: number
 * } | null}
 */
export function resolveEvidenceMessageAttribution(messageSpans, start, end) {
  const span = findMessageSpanForRange(messageSpans, start, end);
  if (!span) {
    return null;
  }

  return {
    messageId: span.messageId,
    messageNumber: span.messageNumber,
    speaker: span.speaker,
    speakerLabel: span.speakerLabel,
    timestamp: span.timestamp ?? '',
    localStart: start - span.textStart,
    localEnd: end - span.textStart,
  };
}
