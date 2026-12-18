export const MAX_REVIEW_SNAPSHOT_BYTES = 128 * 1024;
export const MAX_REVIEW_REQUIREMENTS = 100;
export const MAX_FEEDBACK_COMMENT_LENGTH = 2000;
export const REVIEW_EXPIRY_DAYS = 30;

const CLIENT_FACING_SECTION_IDS = new Set([
  'scope',
  'scope_delivery',
  'functional',
  'payment_integrations',
  'permissions',
  'design',
  'timeline',
  'budget',
  'responsibilities',
  'deliverables',
  'acceptance',
  'technical',
  'exclusions',
  'superseded',
  'deferred',
  'unresolved',
]);

/**
 * Build a strictly allowlisted, client-safe Project Brief snapshot for sharing.
 * Strips all rawRequest text, conversation messages, speaker attribution,
 * evidence quotes, character offsets, internal prompts, and analysis metadata.
 *
 * @param {object} brief
 * @param {Array<{ id: string, title: string, items: Array<object> }>} [displaySections]
 * @returns {{
 *   projectTitle: string,
 *   sanitizedBriefSnapshot: {
 *     schemaVersion: number,
 *     title: string,
 *     overview: string,
 *     sections: Array<{
 *       id: string,
 *       title: string,
 *       items: Array<{
 *         id: string,
 *         text: string,
 *         status: string,
 *         category: string,
 *         reviewable: boolean
 *       }>
 *     }>
 *   },
 *   requirementIds: string[]
 * }}
 */
export function buildSanitizedBriefSnapshot(
  brief,
  displaySections = null,
  { projectTitle = '', projectId = '' } = {}
) {
  if (!brief || typeof brief !== 'object') {
    throw new Error('Cannot create review snapshot: Project Brief is missing.');
  }

  const sourceSections = Array.isArray(displaySections)
    ? displaySections
    : Array.isArray(brief.sections)
      ? brief.sections
      : [];

  const preferredTitle =
    typeof projectTitle === 'string' && projectTitle.trim().length > 0
      ? projectTitle.trim()
      : typeof brief.title === 'string' && brief.title.trim().length > 0
        ? brief.title.trim()
        : 'Project Brief';

  const title = preferredTitle.slice(0, 200);
  const cleanProjectId =
    typeof projectId === 'string' && projectId.trim().length > 0
      ? projectId.trim().slice(0, 128)
      : '';

  const overview =
    typeof brief.overview === 'string'
      ? brief.overview.trim().slice(0, 2000)
      : '';

  const sanitizedSections = [];
  const requirementIds = [];
  const seenItemIds = new Set();

  for (const section of sourceSections) {
    if (!section || typeof section !== 'object') continue;
    if (!CLIENT_FACING_SECTION_IDS.has(section.id)) continue;

    const rawItems = Array.isArray(section.items) ? section.items : [];
    const safeItems = [];

    for (const item of rawItems) {
      if (!item || typeof item !== 'object') continue;
      const itemId = typeof item.id === 'string' ? item.id.trim() : '';
      const itemText = typeof item.text === 'string' ? item.text.trim() : '';
      if (!itemId || !itemText || seenItemIds.has(itemId)) continue;

      seenItemIds.add(itemId);
      requirementIds.push(itemId);

      if (requirementIds.length > MAX_REVIEW_REQUIREMENTS) {
        throw new Error(
          `Project Brief exceeds the maximum of ${MAX_REVIEW_REQUIREMENTS} reviewable requirements.`
        );
      }

      safeItems.push({
        id: itemId,
        text: itemText.slice(0, 1000),
        status: typeof item.status === 'string' ? item.status : 'confirmed',
        category: typeof item.category === 'string' ? item.category : 'feature',
        reviewable: true,
      });
    }

    if (safeItems.length > 0) {
      sanitizedSections.push({
        id: String(section.id),
        title:
          typeof section.title === 'string' && section.title.trim()
            ? section.title.trim().slice(0, 120)
            : String(section.id),
        items: safeItems,
      });
    }
  }

  if (requirementIds.length === 0) {
    throw new Error(
      'Project Brief has no reviewable requirements to share with a client.'
    );
  }

  const sanitizedBriefSnapshot = {
    schemaVersion: 1,
    title,
    overview,
    sections: sanitizedSections,
  };

  const serializedBytes = new TextEncoder().encode(
    JSON.stringify(sanitizedBriefSnapshot)
  ).length;
  if (serializedBytes > MAX_REVIEW_SNAPSHOT_BYTES) {
    throw new Error(
      `Shared brief snapshot exceeds the ${Math.round(MAX_REVIEW_SNAPSHOT_BYTES / 1024)} KB size limit.`
    );
  }

  return {
    projectTitle: title,
    sanitizedBriefSnapshot,
    requirementIds,
  };
}

/**
 * Validate a sanitized brief snapshot received by the server API.
 * Enforces strict allowlist structure and size/count limits server-side.
 *
 * @param {unknown} snapshot
 * @returns {{ valid: boolean, error?: string, sanitizedBriefSnapshot?: object, requirementIds?: string[], projectTitle?: string }}
 */
export function validateSanitizedSnapshotPayload(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { valid: false, error: 'sanitizedBriefSnapshot must be an object.' };
  }

  const serializedBytes = new TextEncoder().encode(JSON.stringify(snapshot)).length;
  if (serializedBytes > MAX_REVIEW_SNAPSHOT_BYTES) {
    return {
      valid: false,
      error: `sanitizedBriefSnapshot exceeds ${Math.round(MAX_REVIEW_SNAPSHOT_BYTES / 1024)} KB limit.`,
    };
  }

  try {
    const built = buildSanitizedBriefSnapshot(snapshot, snapshot.sections);
    return {
      valid: true,
      ...built,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid brief snapshot.',
    };
  }
}
