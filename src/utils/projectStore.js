import { buildDashboardViewModel, normalizeStoredWorkspace } from './briefAdapter.js';
import {
  STORAGE_KEYS,
  readStoredJson,
  removeStoredItem,
  writeStoredJson,
} from './storage.js';

export const PROJECT_STORE_VERSION = 2;

function resolveStorageTarget(storage = null) {
  if (storage) return storage;
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return globalThis.localStorage;
  }
  return null;
}

function safeSetItemWithError(key, value, storage = null) {
  const target = resolveStorageTarget(storage);
  if (!target) {
    return { ok: false, error: 'Browser localStorage is unavailable.' };
  }
  try {
    target.setItem(key, JSON.stringify(value));
    return { ok: true, error: null };
  } catch (err) {
    const isQuota =
      err?.name === 'QuotaExceededError' ||
      err?.code === 22 ||
      /quota/i.test(String(err?.message ?? ''));
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage quota exceeded. Please delete an unused local project to free space.'
        : 'Unable to save project to browser storage.',
    };
  }
}

export function deriveProjectTitle(analysis, fallbackTitle = 'Untitled Project') {
  const briefTitle = analysis?.generatedBrief?.title;
  if (typeof briefTitle === 'string' && briefTitle.trim().length > 0) {
    return briefTitle.trim().slice(0, 120);
  }
  const vm = buildDashboardViewModel(analysis);
  if (vm?.projectTypeLabel && vm.projectTypeLabel !== 'Unknown / Needs Review') {
    return vm.projectTypeLabel;
  }
  return fallbackTitle;
}

export function computeProjectCounts(analysis) {
  const vm = buildDashboardViewModel(analysis);
  const c = vm?.counts ?? {};
  const confirmed = Number.isFinite(c.confirmed) ? c.confirmed : 0;
  const unclear = Number.isFinite(c.unclear) ? c.unclear : 0;
  const missing = Number.isFinite(c.missing) ? c.missing : 0;
  const excluded = Number.isFinite(c.rejected) ? c.rejected : 0;
  const superseded = Number.isFinite(c.superseded) ? c.superseded : 0;
  const deferred = Number.isFinite(c.deferred) ? c.deferred : 0;
  const needsReview = Number.isFinite(c.needsReview) ? c.needsReview : 0;
  const total =
    confirmed +
    unclear +
    missing +
    excluded +
    superseded +
    deferred +
    needsReview;

  return {
    total,
    confirmed,
    unclear,
    missing,
    excluded,
    superseded,
    deferred,
    needsReview,
  };
}

export function generateProjectId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `proj_${crypto.randomUUID()}`;
  }
  return `proj_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function buildProjectSummary(record) {
  const counts = computeProjectCounts(record.analysis);
  return {
    id: record.id,
    title: record.title,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    inputMode: record.inputMode === 'conversation' ? 'conversation' : 'single',
    messageCount: Array.isArray(record.conversationMessages)
      ? record.conversationMessages.length
      : 0,
    requestLength: typeof record.rawRequest === 'string' ? record.rawRequest.length : 0,
    counts,
    source: record.analysis?.analysisMeta?.source ?? 'deterministic_fallback',
    model: record.analysis?.analysisMeta?.model ?? null,
    migratedFromV1: Boolean(record.migratedFromV1),
  };
}

export function isValidProjectRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.version !== PROJECT_STORE_VERSION) return false;
  if (typeof record.id !== 'string' || !record.id.trim()) return false;
  if (typeof record.title !== 'string') return false;
  if (typeof record.rawRequest !== 'string') return false;
  if (!record.analysis || typeof record.analysis !== 'object') return false;
  if (!Array.isArray(record.analysis.findings) || !record.analysis.generatedBrief) {
    return false;
  }
  return true;
}

function readRawProjectIndex(storage = null) {
  const index = readStoredJson(STORAGE_KEYS.PROJECT_INDEX, null, storage);
  if (
    !index ||
    typeof index !== 'object' ||
    index.version !== PROJECT_STORE_VERSION ||
    !Array.isArray(index.projects)
  ) {
    return {
      version: PROJECT_STORE_VERSION,
      activeProjectId: null,
      projects: [],
    };
  }

  return {
    version: PROJECT_STORE_VERSION,
    activeProjectId:
      typeof index.activeProjectId === 'string' ? index.activeProjectId : null,
    projects: index.projects.filter(
      (p) => p && typeof p === 'object' && typeof p.id === 'string'
    ),
  };
}

export function loadProjectRecord(projectId, storage = null) {
  if (!projectId || typeof projectId !== 'string') return null;
  const record = readStoredJson(
    `${STORAGE_KEYS.PROJECT_RECORD_PREFIX}${projectId}`,
    null,
    storage
  );
  return isValidProjectRecord(record) ? record : null;
}

/**
 * Idempotently migrate legacy v1 single-workspace (`briefready.workspace`) into
 * the v2 multi-project store. Never deletes or alters `briefready.workspace` or
 * `briefready.clientReviews`, and never creates duplicate migrated projects.
 */
export function migrateLegacyWorkspaceIfNeeded(storage = null) {
  const alreadyDone = readStoredJson(STORAGE_KEYS.MIGRATION_V1_DONE, false, storage);
  const index = readRawProjectIndex(storage);

  if (alreadyDone === true) {
    return { migrated: false, index, error: null };
  }

  // If a migrated project already exists in the index, mark done without duplicating.
  const existingMigrated = index.projects.find((p) => p.migratedFromV1);
  if (existingMigrated && loadProjectRecord(existingMigrated.id, storage)) {
    writeStoredJson(STORAGE_KEYS.MIGRATION_V1_DONE, true, storage);
    return { migrated: false, index, error: null };
  }

  const legacyRaw = readStoredJson(STORAGE_KEYS.WORKSPACE, null, storage);
  const legacy = normalizeStoredWorkspace(legacyRaw);
  if (!legacy || !legacy.analysis) {
    return { migrated: false, index, error: null };
  }

  const migratedId = 'proj_migrated_v1';
  const nowIso = legacy.savedAt || new Date().toISOString();
  const title = deriveProjectTitle(legacy.analysis, 'Migrated Project');

  const migratedRecord = {
    version: PROJECT_STORE_VERSION,
    id: migratedId,
    title,
    createdAt: nowIso,
    updatedAt: nowIso,
    rawRequest: legacy.rawRequest,
    inputMode: legacy.inputMode,
    conversationMessages: legacy.conversationMessages,
    conversationMeta: legacy.conversationMeta,
    analysis: legacy.analysis,
    migratedFromV1: true,
  };

  const recordWrite = safeSetItemWithError(
    `${STORAGE_KEYS.PROJECT_RECORD_PREFIX}${migratedId}`,
    migratedRecord,
    storage
  );
  if (!recordWrite.ok) {
    return { migrated: false, index, error: recordWrite.error };
  }

  // Verify the migrated record can be read back before updating index & marking complete.
  const verifiedRead = loadProjectRecord(migratedId, storage);
  if (!verifiedRead) {
    return {
      migrated: false,
      index,
      error: 'Legacy workspace migration verification failed; original workspace preserved.',
    };
  }

  const summary = buildProjectSummary(verifiedRead);
  const nextProjects = [
    summary,
    ...index.projects.filter((p) => p.id !== migratedId),
  ];
  const nextIndex = {
    version: PROJECT_STORE_VERSION,
    activeProjectId: index.activeProjectId ?? migratedId,
    projects: nextProjects,
  };

  const indexWrite = safeSetItemWithError(
    STORAGE_KEYS.PROJECT_INDEX,
    nextIndex,
    storage
  );
  if (!indexWrite.ok) {
    return { migrated: false, index, error: indexWrite.error };
  }

  writeStoredJson(STORAGE_KEYS.MIGRATION_V1_DONE, true, storage);
  return { migrated: true, index: nextIndex, error: null };
}

export function loadProjectLibrary(storage = null) {
  const migration = migrateLegacyWorkspaceIfNeeded(storage);
  const index = migration.index ?? readRawProjectIndex(storage);

  // Filter out any index entries whose underlying record is missing/corrupted
  const validSummaries = [];
  for (const summary of index.projects) {
    const rec = loadProjectRecord(summary.id, storage);
    if (rec) {
      validSummaries.push(buildProjectSummary(rec));
    }
  }

  validSummaries.sort(
    (a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0)
  );

  const activeExists = validSummaries.some((p) => p.id === index.activeProjectId);
  const activeProjectId = activeExists
    ? index.activeProjectId
    : validSummaries[0]?.id ?? null;

  return {
    projects: validSummaries,
    activeProjectId,
    migrationError: migration.error ?? null,
  };
}

export function saveProjectToLibrary(
  {
    id = null,
    title = null,
    createdAt = null,
    rawRequest,
    inputMode = 'single',
    conversationMessages = [],
    conversationMeta = null,
    analysis,
    migratedFromV1 = false,
  },
  storage = null
) {
  if (!analysis || typeof analysis !== 'object') {
    return { ok: false, error: 'Cannot save project without analysis results.', project: null };
  }

  const projectId = id || generateProjectId();
  const existing = loadProjectRecord(projectId, storage);
  const nowIso = new Date().toISOString();

  const resolvedTitle =
    typeof title === 'string' && title.trim().length > 0
      ? title.trim().slice(0, 120)
      : existing?.title || deriveProjectTitle(analysis);

  const record = {
    version: PROJECT_STORE_VERSION,
    id: projectId,
    title: resolvedTitle,
    createdAt: existing?.createdAt || createdAt || nowIso,
    updatedAt: nowIso,
    rawRequest: typeof rawRequest === 'string' ? rawRequest : '',
    inputMode: inputMode === 'conversation' ? 'conversation' : 'single',
    conversationMessages: Array.isArray(conversationMessages)
      ? conversationMessages
      : [],
    conversationMeta: conversationMeta ?? analysis.conversationMeta ?? null,
    analysis,
    migratedFromV1: Boolean(existing?.migratedFromV1 || migratedFromV1),
  };

  const recordWrite = safeSetItemWithError(
    `${STORAGE_KEYS.PROJECT_RECORD_PREFIX}${projectId}`,
    record,
    storage
  );
  if (!recordWrite.ok) {
    return { ok: false, error: recordWrite.error, project: null };
  }

  const index = readRawProjectIndex(storage);
  const summary = buildProjectSummary(record);
  const nextProjects = [
    summary,
    ...index.projects.filter((p) => p.id !== projectId),
  ].sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0));

  const nextIndex = {
    version: PROJECT_STORE_VERSION,
    activeProjectId: projectId,
    projects: nextProjects,
  };

  const indexWrite = safeSetItemWithError(
    STORAGE_KEYS.PROJECT_INDEX,
    nextIndex,
    storage
  );
  if (!indexWrite.ok) {
    return { ok: false, error: indexWrite.error, project: null };
  }

  return { ok: true, error: null, project: record, projects: nextProjects };
}

export function renameProjectInLibrary(projectId, nextTitle, storage = null) {
  const cleanTitle = String(nextTitle ?? '').trim().slice(0, 120);
  if (!cleanTitle) {
    return { ok: false, error: 'Project title cannot be empty.' };
  }

  const record = loadProjectRecord(projectId, storage);
  if (!record) {
    return { ok: false, error: 'Project not found in local storage.' };
  }

  return saveProjectToLibrary(
    {
      ...record,
      title: cleanTitle,
    },
    storage
  );
}

export function deleteProjectFromLibrary(projectId, storage = null) {
  if (!projectId) {
    return { ok: false, error: 'Missing project ID.' };
  }

  removeStoredItem(`${STORAGE_KEYS.PROJECT_RECORD_PREFIX}${projectId}`, storage);
  const index = readRawProjectIndex(storage);
  const nextProjects = index.projects.filter((p) => p.id !== projectId);
  const nextActiveId =
    index.activeProjectId === projectId
      ? nextProjects[0]?.id ?? null
      : index.activeProjectId;

  const nextIndex = {
    version: PROJECT_STORE_VERSION,
    activeProjectId: nextActiveId,
    projects: nextProjects,
  };

  const writeRes = safeSetItemWithError(STORAGE_KEYS.PROJECT_INDEX, nextIndex, storage);
  if (!writeRes.ok) {
    return { ok: false, error: writeRes.error };
  }

  return {
    ok: true,
    error: null,
    projects: nextProjects,
    activeProjectId: nextActiveId,
  };
}

export function setActiveProjectId(projectId, storage = null) {
  const index = readRawProjectIndex(storage);
  const nextIndex = {
    ...index,
    activeProjectId: projectId || null,
  };
  return safeSetItemWithError(STORAGE_KEYS.PROJECT_INDEX, nextIndex, storage);
}
