import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = 'mvk_exam_attempt_draft_v1:';

export interface AttemptDraftRecord {
  accountId: string;
  attemptId: string;
  submitRequestId?: string;
  receiptCode?: string;
  submittedAt?: string;
  updatedAt: string;
}

type DraftStorageBackend = Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem' | 'getAllKeys'>;

let activeAccountId: string | null = null;
const memoryFallback = new Map<string, string>();

const safeStorage: DraftStorageBackend = {
  async getItem(key: string) {
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string) {
    memoryFallback.set(key, value);
    try {
      await AsyncStorage.setItem(key, value);
    } catch {
      /* fallback in-memory map handles test/restricted environments */
    }
  },
  async removeItem(key: string) {
    memoryFallback.delete(key);
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      /* noop */
    }
  },
  async getAllKeys() {
    try {
      const keys = await AsyncStorage.getAllKeys();
      return Array.from(new Set([...keys, ...memoryFallback.keys()]));
    } catch {
      return Array.from(memoryFallback.keys());
    }
  },
};

function draftKey(accountId: string, attemptId: string): string {
  return `${KEY_PREFIX}${accountId}:${attemptId}`;
}

export const attemptDraftStorage = {
  getActiveAccount(): string | null {
    return activeAccountId;
  },

  async setActiveAccount(nextAccountId: string | null, storage: DraftStorageBackend = safeStorage): Promise<void> {
    const prev = activeAccountId;
    activeAccountId = nextAccountId;
    if (prev && prev !== nextAccountId) {
      await attemptDraftStorage.clearAccountDrafts(prev, storage);
    }
    if (!nextAccountId) {
      await attemptDraftStorage.clearAllDrafts(storage);
    }
  },

  async loadDraft(accountId: string, attemptId: string, storage: DraftStorageBackend = safeStorage): Promise<AttemptDraftRecord | null> {
    if (!accountId || !attemptId) return null;
    const raw = await storage.getItem(draftKey(accountId, attemptId));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AttemptDraftRecord;
      if (parsed.accountId !== accountId || parsed.attemptId !== attemptId) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },

  async saveDraft(record: AttemptDraftRecord, storage: DraftStorageBackend = safeStorage): Promise<void> {
    if (!record.accountId || !record.attemptId) return;
    await storage.setItem(draftKey(record.accountId, record.attemptId), JSON.stringify(record));
  },

  async clearAccountDrafts(accountId: string, storage: DraftStorageBackend = safeStorage): Promise<void> {
    if (!accountId) return;
    const prefix = `${KEY_PREFIX}${accountId}:`;
    const keys = await storage.getAllKeys();
    await Promise.all(keys.filter(key => key.startsWith(prefix)).map(key => storage.removeItem(key)));
  },

  async clearAllDrafts(storage: DraftStorageBackend = safeStorage): Promise<void> {
    const keys = await storage.getAllKeys();
    await Promise.all(keys.filter(key => key.startsWith(KEY_PREFIX)).map(key => storage.removeItem(key)));
  },
};
