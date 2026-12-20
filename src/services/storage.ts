import {
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH,
  DEFAULT_SYNC_REPO,
} from '../config/version';
import { createDefaultCategories } from '../config/defaultCategories';
import type {
  Category,
  DeviceSettings,
  QingjiStoreData,
  Transaction,
} from '../types/models';
import { formatCents } from '../utils/money';

const DATA_STORAGE_KEY = 'qingji_data_v1';
const SETTINGS_STORAGE_KEY = 'qingji_device_settings_v1';
const SNAPSHOT_STORAGE_KEY = 'qingji_pre_sync_snapshot_v1';

const IDB_NAME = 'qingji_local_db';
const IDB_VERSION = 1;
const IDB_STORE = 'kv';

export function createEmptyStoreData(): QingjiStoreData {
  return {
    schemaVersion: 1,
    app: 'qingji',
    transactions: [],
    categories: createDefaultCategories(),
    budgets: {
      monthlyTotalCents: 0,
      categoryBudgets: {},
      updatedAt: 0,
    },
    recurringRules: [],
    importBatches: [],
    updatedAt: Date.now(),
  };
}

export function createDefaultDeviceSettings(): DeviceSettings {
  return {
    theme: 'system',
    syncConfig: {
      username: '',
      repo: DEFAULT_SYNC_REPO,
      branch: DEFAULT_SYNC_BRANCH,
      path: DEFAULT_SYNC_PATH,
      token: '',
      enabled: false,
    },
    syncMeta: {
      lastSyncAt: null,
      lastStatus: 'idle',
      lastMessage: '',
      lastSha: null,
      hasMergedOnce: false,
    },
  };
}

export function normalizeStoreData(raw: unknown): QingjiStoreData {
  const base = createEmptyStoreData();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<QingjiStoreData>;

  const categories =
    Array.isArray(obj.categories) && obj.categories.length > 0
      ? obj.categories
      : base.categories;

  return {
    schemaVersion: 1,
    app: 'qingji',
    transactions: Array.isArray(obj.transactions) ? obj.transactions : [],
    categories,
    budgets: {
      monthlyTotalCents:
        typeof obj.budgets?.monthlyTotalCents === 'number'
          ? Math.max(0, Math.round(obj.budgets.monthlyTotalCents))
          : 0,
      categoryBudgets:
        obj.budgets?.categoryBudgets && typeof obj.budgets.categoryBudgets === 'object'
          ? { ...obj.budgets.categoryBudgets }
          : {},
      updatedAt: typeof obj.budgets?.updatedAt === 'number' ? obj.budgets.updatedAt : 0,
    },
    recurringRules: Array.isArray(obj.recurringRules) ? obj.recurringRules : [],
    importBatches: Array.isArray(obj.importBatches) ? obj.importBatches : [],
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

/**
 * Instant synchronous local hydration for sub-second frame-0 render on iOS PWA cold start.
 */
export function loadStoreDataSync(): QingjiStoreData {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) return createEmptyStoreData();
    return normalizeStoreData(JSON.parse(raw));
  } catch {
    return createEmptyStoreData();
  }
}

export function saveStoreDataLocal(data: QingjiStoreData): void {
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Quota fallback handled by IndexedDB mirror below
  }
  void writeIndexedDB(DATA_STORAGE_KEY, data);
}

export function loadDeviceSettingsSync(): DeviceSettings {
  const defaults = createDefaultDeviceSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DeviceSettings>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'system',
      syncConfig: {
        username: parsed.syncConfig?.username ?? defaults.syncConfig.username,
        repo: parsed.syncConfig?.repo || DEFAULT_SYNC_REPO,
        branch: parsed.syncConfig?.branch || DEFAULT_SYNC_BRANCH,
        path: parsed.syncConfig?.path || DEFAULT_SYNC_PATH,
        token: parsed.syncConfig?.token ?? '',
        enabled: Boolean(parsed.syncConfig?.enabled),
      },
      syncMeta: {
        lastSyncAt: parsed.syncMeta?.lastSyncAt ?? null,
        lastStatus: parsed.syncMeta?.lastStatus ?? 'idle',
        lastMessage: parsed.syncMeta?.lastMessage ?? '',
        lastSha: parsed.syncMeta?.lastSha ?? null,
        hasMergedOnce: Boolean(parsed.syncMeta?.hasMergedOnce),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveDeviceSettingsLocal(settings: DeviceSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export interface PreSyncSnapshot {
  savedAt: number;
  data: QingjiStoreData;
}

export function savePreSyncSnapshot(data: QingjiStoreData): void {
  const snapshot: PreSyncSnapshot = {
    savedAt: Date.now(),
    data,
  };
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Fallback to IndexedDB
  }
  void writeIndexedDB(SNAPSHOT_STORAGE_KEY, snapshot);
}

export function loadPreSyncSnapshotSync(): PreSyncSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PreSyncSnapshot;
    if (!parsed?.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDB(key: string, value: unknown): Promise<void> {
  const db = await openDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function recoverStoreDataFromIndexedDB(): Promise<QingjiStoreData | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(DATA_STORAGE_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(normalizeStoreData(req.result));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function serializeStoreToJSON(data: QingjiStoreData): string {
  return JSON.stringify(data, null, 2);
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeTransactionsToCSV(
  transactions: Transaction[],
  categories: Category[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const active = transactions
    .filter((t) => !t.deletedAt)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.time !== b.time) return b.time.localeCompare(a.time);
      return b.createdAt - a.createdAt;
    });

  const headers = ['日期', '时间', '收支类型', '分类', '金额(元)', '商户', '备注', '来源'];
  const rows = active.map((tx) => {
    const catName = catMap.get(tx.categoryId)?.name ?? tx.categorySnapshot?.name ?? '其他';
    return [
      tx.date,
      tx.time,
      tx.type === 'expense' ? '支出' : '收入',
      catName,
      formatCents(tx.amountCents, { withCommas: false }),
      tx.merchant ?? '',
      tx.note ?? '',
      tx.source ?? 'manual',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prepend UTF-8 BOM so Excel on macOS/Windows displays Chinese cleanly
  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}

export function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
