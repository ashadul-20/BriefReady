import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readStoredJson,
  removeStoredItem,
  writeStoredJson,
} from '../src/utils/storage.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
}

test('storage helpers round-trip JSON values safely', () => {
  const memoryStorage = createMemoryStorage();

  assert.equal(writeStoredJson('draft', { text: 'hello' }, memoryStorage), true);
  assert.deepEqual(readStoredJson('draft', null, memoryStorage), { text: 'hello' });
  assert.equal(removeStoredItem('draft', memoryStorage), true);
  assert.equal(readStoredJson('draft', 'fallback', memoryStorage), 'fallback');
});

test('readStoredJson returns fallback for malformed JSON', () => {
  const memoryStorage = createMemoryStorage();
  memoryStorage.setItem('broken', '{not-valid-json');

  assert.deepEqual(readStoredJson('broken', { ok: false }, memoryStorage), { ok: false });
});
