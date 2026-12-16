import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { serializeConversationMessages } from '../src/analysis/conversationThread.js';
import { editBriefItem } from '../src/utils/briefAdapter.js';
import {
  computeProjectCounts,
  deleteProjectFromLibrary,
  loadProjectLibrary,
  loadProjectRecord,
  migrateLegacyWorkspaceIfNeeded,
  renameProjectInLibrary,
  saveProjectToLibrary,
  setActiveProjectId,
} from '../src/utils/projectStore.js';
import {
  filterGroupedFindings,
  matchesRequirementSearch,
} from '../src/utils/requirementFilter.js';
import {
  loadStoredOwnerReviews,
  saveStoredOwnerReview,
} from '../src/utils/reviewClient.js';
import { STORAGE_KEYS } from '../src/utils/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _raw: map,
  };
}

test('A: multi-project create, open, switch, rename, delete, active restoration, and empty state', () => {
  const storage = createMemoryStorage();

  // Empty library
  const emptyLib = loadProjectLibrary(storage);
  assert.equal(emptyLib.projects.length, 0);
  assert.equal(emptyLib.activeProjectId, null);

  // Create Project 1 (Single Request)
  const analysis1 = analyzeRequest('I need a photography portfolio website with a gallery.');
  const saved1 = saveProjectToLibrary(
    {
      title: 'Portfolio Project',
      rawRequest: analysis1.rawRequest,
      inputMode: 'single',
      analysis: analysis1,
    },
    storage
  );
  assert.equal(saved1.ok, true);

  // Create Project 2 (Conversation Mode)
  const msgs2 = [
    { id: 'm1', speaker: 'client', timestamp: 'Mar 10', text: 'Build an online store with a shopping cart.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(msgs2);
  const analysis2 = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });
  const saved2 = saveProjectToLibrary(
    {
      title: 'Bookstore E-commerce',
      rawRequest: canonicalTranscript,
      inputMode: 'conversation',
      conversationMessages: msgs2,
      conversationMeta: { inputMode: 'conversation', messageSpans },
      analysis: analysis2,
    },
    storage
  );
  assert.equal(saved2.ok, true);

  // Switch active project back to Project 1 and verify isolation
  setActiveProjectId(saved1.project.id, storage);
  const libAfterSwitch = loadProjectLibrary(storage);
  assert.equal(libAfterSwitch.projects.length, 2);
  assert.equal(libAfterSwitch.activeProjectId, saved1.project.id);

  const loaded1 = loadProjectRecord(saved1.project.id, storage);
  const loaded2 = loadProjectRecord(saved2.project.id, storage);
  assert.equal(loaded1.inputMode, 'single');
  assert.equal(loaded2.inputMode, 'conversation');
  assert.equal(loaded2.conversationMessages.length, 1);

  // Rename Project 1
  const renamed = renameProjectInLibrary(saved1.project.id, 'Updated Portfolio Brief', storage);
  assert.equal(renamed.ok, true);
  assert.equal(loadProjectRecord(saved1.project.id, storage).title, 'Updated Portfolio Brief');

  // Delete Project 1; Project 2 remains intact
  const deleted = deleteProjectFromLibrary(saved1.project.id, storage);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.projects.length, 1);
  assert.equal(deleted.activeProjectId, saved2.project.id);
  assert.equal(loadProjectRecord(saved1.project.id, storage), null);
  assert.ok(loadProjectRecord(saved2.project.id, storage));
});

test('B: legacy v1 workspace migration preserves conversation, brief edits, client review keys, and is idempotent', () => {
  const storage = createMemoryStorage();
  const msgs = [
    { id: 'm1', speaker: 'client', timestamp: '', text: 'I need a portfolio website with a gallery.' },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(msgs);
  const baseAnalysis = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });
  const editedBrief = editBriefItem(
    baseAnalysis.generatedBrief,
    'functional',
    baseAnalysis.generatedBrief.sections.find((s) => s.id === 'functional').items[0].id,
    'Custom Edited Gallery'
  );
  const analysisWithEdit = { ...baseAnalysis, generatedBrief: editedBrief };

  // Seed legacy v1 workspace + Client Review owner record
  storage.setItem(
    STORAGE_KEYS.WORKSPACE,
    JSON.stringify({
      version: 1,
      rawRequest: canonicalTranscript,
      inputMode: 'conversation',
      conversationMessages: msgs,
      conversationMeta: { inputMode: 'conversation', messageSpans },
      analysis: analysisWithEdit,
      savedAt: '2026-03-15T12:00:00.000Z',
    })
  );
  saveStoredOwnerReview(
    {
      reviewId: 'rev_keep_1',
      projectTitle: 'Portfolio',
      createdAt: '2026-03-15T12:05:00.000Z',
      expiresAt: '2026-04-14T12:05:00.000Z',
      privateOwnerToken: 'br_own_preserve_me',
      shareUrl: 'https://briefready2021.netlify.app/?review=rev_keep_1#token=br_pub_x',
    },
    storage
  );

  // First load migrates v1 -> v2
  const lib1 = loadProjectLibrary(storage);
  assert.equal(lib1.projects.length, 1);
  assert.equal(lib1.migrationError, null);
  const migratedRecord = loadProjectRecord(lib1.activeProjectId, storage);
  assert.equal(migratedRecord.inputMode, 'conversation');
  assert.equal(migratedRecord.conversationMessages.length, 1);
  assert.equal(
    migratedRecord.analysis.generatedBrief.sections.find((s) => s.id === 'functional').items[0].text,
    'Custom Edited Gallery'
  );

  // Legacy key preserved and Client Review owner keys preserved
  assert.ok(storage.getItem(STORAGE_KEYS.WORKSPACE));
  assert.equal(loadStoredOwnerReviews(storage)[0].privateOwnerToken, 'br_own_preserve_me');

  // Second load is idempotent (no duplicate migrated project)
  const lib2 = loadProjectLibrary(storage);
  assert.equal(lib2.projects.length, 1);
});

test('B2: failed migration recovery, malformed localStorage, and quota exceeded handling', () => {
  const storage = createMemoryStorage();
  const analysis = analyzeRequest('I need a portfolio website with a gallery.');
  storage.setItem(
    STORAGE_KEYS.WORKSPACE,
    JSON.stringify({ version: 1, rawRequest: analysis.rawRequest, analysis })
  );

  // Simulate quota error during migration write
  const quotaStorage = {
    getItem: (k) => storage.getItem(k),
    removeItem: (k) => storage.removeItem(k),
    setItem() {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    },
  };
  const failedMig = migrateLegacyWorkspaceIfNeeded(quotaStorage);
  assert.equal(failedMig.migrated, false);
  assert.ok(/quota/i.test(failedMig.error));
  // Legacy workspace was NOT deleted and migration flag was NOT marked done
  assert.ok(storage.getItem(STORAGE_KEYS.WORKSPACE));
  assert.equal(storage.getItem(STORAGE_KEYS.MIGRATION_V1_DONE), null);

  // Recovery when storage has space again
  const recovered = loadProjectLibrary(storage);
  assert.equal(recovered.projects.length, 1);

  // Save quota error returns ok: false without discarding existing projects
  const failedSave = saveProjectToLibrary(
    { title: 'Another', rawRequest: 'x', analysis },
    quotaStorage
  );
  assert.equal(failedSave.ok, false);
  assert.ok(/quota/i.test(failedSave.error));
  assert.equal(loadProjectLibrary(storage).projects.length, 1);

  // Malformed localStorage index does not crash
  storage.setItem(STORAGE_KEYS.PROJECT_INDEX, '{broken json');
  const safeLib = loadProjectLibrary(storage);
  assert.equal(safeLib.projects.length, 0);
});

test('C & D: requirement search (title, description, evidence), case-insensitive, combined 7-verdict filters, and clear behavior', () => {
  const grouped = {
    confirmed: [
      { id: 'f1', value: 'Image Gallery', field: 'gallery', reason: 'Requested showcase', evidence: 'with a photo gallery' },
    ],
    unclear: [
      { id: 'f2', value: 'Blog', field: 'blog', reason: 'Conditional feature', evidence: 'maybe add a blog' },
    ],
    missing: [
      { id: 'm1', value: null, field: 'domain_hosting', reason: 'Hosting ownership unspecified', evidence: null },
    ],
    rejected: [
      { id: 'f3', value: 'User Login', field: 'login', reason: 'Excluded by client', evidence: 'no login needed' },
    ],
    superseded: [
      { id: 'f4', value: 'SMS Alerts', field: 'sms', reason: 'Replaced by email', evidence: 'earlier SMS alerts' },
    ],
    deferred: [
      { id: 'f5', value: 'Dark Mode', field: 'dark_mode', reason: 'Phase 2 idea', evidence: 'dark mode in phase 2' },
    ],
    needsReview: [
      { id: 'f6', value: 'Delivery Timeline', field: 'timeline', reason: 'Conflicting dates', evidence: 'three days vs next month' },
    ],
  };

  // Title search (case-insensitive)
  const byTitle = filterGroupedFindings(grouped, { query: 'GALLERY' });
  assert.equal(byTitle.totalMatchingCount, 1);
  assert.equal(byTitle.filteredGroups.confirmed[0].id, 'f1');

  // Evidence search
  const byEvidence = filterGroupedFindings(grouped, { query: 'three days' });
  assert.equal(byEvidence.totalMatchingCount, 1);
  assert.equal(byEvidence.filteredGroups.needsReview[0].id, 'f6');

  // Combined search + status filter
  const combinedMatch = filterGroupedFindings(grouped, {
    query: 'phase 2',
    statusFilter: 'deferred',
  });
  assert.equal(combinedMatch.totalMatchingCount, 1);

  const combinedMismatch = filterGroupedFindings(grouped, {
    query: 'gallery',
    statusFilter: 'unclear',
  });
  assert.equal(combinedMismatch.totalMatchingCount, 0);

  // All 7 categories individually filterable
  for (const key of [
    'confirmed',
    'unclear',
    'missing',
    'excluded',
    'superseded',
    'deferred',
    'needsReview',
  ]) {
    const res = filterGroupedFindings(grouped, { statusFilter: key });
    assert.equal(res.totalMatchingCount, 1);
  }

  // Clear filters restores all 7 items
  const cleared = filterGroupedFindings(grouped, { query: '', statusFilter: null });
  assert.equal(cleared.totalMatchingCount, 7);

  // matchesRequirementSearch handles evidenceReferences
  assert.equal(
    matchesRequirementSearch(
      { id: 'x', evidenceReferences: [{ evidence: 'unique quote span' }] },
      'unique quote'
    ),
    true
  );

  // computeProjectCounts verifies real counts
  const counts = computeProjectCounts(
    analyzeRequest('I need a photography portfolio website with a gallery. I do not need login.')
  );
  assert.ok(counts.total >= counts.confirmed);
  assert.ok(counts.confirmed >= 1);
  assert.ok(counts.excluded >= 1);
});
