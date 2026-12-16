export const STORAGE_KEYS = {
  DRAFT_REQUEST: 'briefready.draftRequest',
  LAST_BRIEF: 'briefready.lastBrief',
  WORKSPACE: 'briefready.workspace',
  CLIENT_REVIEWS: 'briefready.clientReviews',
  PROJECT_INDEX: 'briefready.projects.index',
  PROJECT_RECORD_PREFIX: 'briefready.project.',
  MIGRATION_V1_DONE: 'briefready.projects.migratedV1',
};

function resolveStorage(storage) {
  if (storage) {
    return storage;
  }

  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return globalThis.localStorage;
  }

  return null;
}

/**
 * Read and parse a JSON value from localStorage safely.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @param {Storage | null} [storage]
 * @returns {T}
 */
export function readStoredJson(key, fallback, storage = null) {
  const target = resolveStorage(storage);
  if (!target) {
    return fallback;
  }

  try {
    const raw = target.getItem(key);
    if (raw === null) {
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Serialize and store a JSON value in localStorage safely.
 * @param {string} key
 * @param {unknown} value
 * @param {Storage | null} [storage]
 * @returns {boolean}
 */
export function writeStoredJson(key, value, storage = null) {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }

  try {
    target.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove a stored key from localStorage safely.
 * @param {string} key
 * @param {Storage | null} [storage]
 * @returns {boolean}
 */
export function removeStoredItem(key, storage = null) {
  const target = resolveStorage(storage);
  if (!target) {
    return false;
  }

  try {
    target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
