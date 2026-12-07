import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteMeshProfile,
  findMatchingMeshProfile,
  getMeshProfileServiceCount,
  getMeshProfiles,
  upsertMeshProfile,
} from './meshProfiles';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('meshProfiles', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      writable: true,
      configurable: true,
    });
  });

  it('creates, updates, matches and deletes saved mesh workspace profiles', () => {
    const created = upsertMeshProfile({
      name: 'Ecossistema Financeiro',
      projectPath: 'C:\\work\\gateway-service',
      additionalProjectPaths: [
        'C:\\work\\transaction-service',
        'C:\\work\\billing-service',
        'C:\\work\\gateway-service', // duplicate of primary should be removed
        'C:\\work\\billing-service', // duplicate extra should be deduplicated
      ],
    });

    expect(created.profiles).toHaveLength(1);
    expect(created.saved.name).toBe('Ecossistema Financeiro');
    expect(created.saved.additionalProjectPaths).toEqual([
      'C:\\work\\transaction-service',
      'C:\\work\\billing-service',
    ]);
    expect(getMeshProfileServiceCount(created.saved)).toBe(3);

    // Matches regardless of path separator or extra ordering
    const matched = findMatchingMeshProfile(
      getMeshProfiles(),
      'c:/work/gateway-service/',
      ['C:/work/billing-service', 'C:/work/transaction-service'],
    );
    expect(matched?.id).toBe(created.saved.id);

    // Update existing profile
    const updated = upsertMeshProfile({
      id: created.saved.id,
      name: 'Ecossistema Financeiro v2',
      projectPath: 'C:\\work\\gateway-service',
      additionalProjectPaths: ['C:\\work\\transaction-service'],
    });
    expect(updated.profiles).toHaveLength(1);
    expect(updated.saved.name).toBe('Ecossistema Financeiro v2');
    expect(getMeshProfileServiceCount(updated.saved)).toBe(2);

    // Delete profile
    const afterDelete = deleteMeshProfile(created.saved.id);
    expect(afterDelete).toHaveLength(0);
    expect(getMeshProfiles()).toHaveLength(0);
  });
});
