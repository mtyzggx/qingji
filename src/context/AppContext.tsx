import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  BudgetConfig,
  Category,
  CategoryIconKey,
  DeviceSettings,
  ImportBatch,
  QingjiStoreData,
  RecurringRule,
  SyncConfig,
  ThemeMode,
  Transaction,
  TransactionType,
} from '../types/models';
import {
  isSyncConfigReady,
  syncWithGitHub,
  testGitHubConnection,
  type ConnectionTestResult,
} from '../services/githubSync';
import { materializeRecurringTransactions } from '../services/recurringEngine';
import {
  loadDeviceSettingsSync,
  loadStoreDataSync,
  normalizeStoreData,
  recoverStoreDataFromIndexedDB,
  saveDeviceSettingsLocal,
  savePreSyncSnapshot,
  saveStoreDataLocal,
} from '../services/storage';
import { getTodayYMD, toOccurredAtMs } from '../utils/date';
import { createId } from '../utils/id';

export interface ToastMessage {
  id: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface AddTransactionInput {
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  date: string;
  time: string;
  note: string;
  merchant?: string;
}

export interface UpdateTransactionInput extends AddTransactionInput {
  id: string;
}

interface AppContextValue {
  data: QingjiStoreData;
  activeTransactions: Transaction[];
  activeCategories: Category[];
  categoryMap: Map<string, Category>;
  settings: DeviceSettings;
  isDark: boolean;
  toast: ToastMessage | null;
  showToast: (text: string, options?: { actionLabel?: string; onAction?: () => void }) => void;
  dismissToast: () => void;

  // Theme
  setTheme: (theme: ThemeMode) => void;

  // Transactions
  addTransaction: (input: AddTransactionInput) => Transaction;
  updateTransaction: (input: UpdateTransactionInput) => void;
  deleteTransaction: (id: string) => void;
  restoreTransaction: (id: string) => void;

  // Categories
  addCategory: (input: {
    type: TransactionType;
    name: string;
    icon: CategoryIconKey;
    color: string;
  }) => Category;
  updateCategory: (
    id: string,
    patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'archived'>>
  ) => void;
  reorderCategory: (id: string, direction: 'up' | 'down') => void;
  deleteCategory: (id: string) => void;

  // Budgets
  updateBudgets: (next: {
    monthlyTotalCents: number;
    categoryBudgets: Record<string, number>;
  }) => void;

  // Recurring Rules
  addRecurringRule: (
    input: Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>
  ) => void;
  updateRecurringRule: (
    id: string,
    patch: Partial<Omit<RecurringRule, 'id' | 'createdAt'>>
  ) => void;
  deleteRecurringRule: (id: string) => void;

  // Import & Backup
  commitImportBatch: (payload: {
    batch: ImportBatch;
    transactions: Transaction[];
    newCategories?: Category[];
  }) => void;
  undoImportBatch: (batchId: string) => number;
  restoreFromBackupJSON: (raw: unknown) => void;

  // Cloud Sync
  updateSyncConfig: (patch: Partial<SyncConfig>) => void;
  testSyncConnection: (overrideConfig?: SyncConfig) => Promise<ConnectionTestResult>;
  triggerSync: (mode?: 'sync' | 'pull' | 'push', silent?: boolean) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveIsDark(theme: ThemeMode): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Synchronous initial state -> zero blocking, zero flash on cold launch
  const [data, setData] = useState<QingjiStoreData>(() => loadStoreDataSync());
  const [settings, setSettings] = useState<DeviceSettings>(() => loadDeviceSettingsSync());
  const [isDark, setIsDark] = useState<boolean>(() => resolveIsDark(loadDeviceSettingsSync().theme));
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const syncInFlightRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (text: string, options?: { actionLabel?: string; onAction?: () => void }) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: createId('toast'),
        text,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, options?.actionLabel ? 4500 : 2600);
    },
    []
  );

  // Sync HTML class & iOS theme-color meta cleanly with zero flicker
  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(settings.theme);
      setIsDark(dark);
      const html = document.documentElement;
      html.classList.toggle('dark', dark);
      const meta = document.getElementById('theme-color-meta') as HTMLMetaElement | null;
      if (meta) {
        meta.content = dark ? '#000000' : '#F2F2F7';
      }
    };
    apply();

    if (settings.theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => apply();
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [settings.theme]);

  const updateSettings = useCallback((updater: (prev: DeviceSettings) => DeviceSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      settingsRef.current = next;
      saveDeviceSettingsLocal(next);
      return next;
    });
  }, []);

  const triggerSync = useCallback(
    async (mode: 'sync' | 'pull' | 'push' = 'sync', silent: boolean = false): Promise<boolean> => {
      const cfg = settingsRef.current.syncConfig;
      if (!isSyncConfigReady(cfg)) {
        if (!silent) showToast('请先完成 GitHub 同步配置并开启云端同步');
        return false;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!silent) showToast('当前处于离线状态，已保存在本地');
        return false;
      }
      if (syncInFlightRef.current) return false;

      syncInFlightRef.current = true;
      updateSettings((prev) => ({
        ...prev,
        syncMeta: {
          ...prev.syncMeta,
          lastStatus: 'syncing',
          lastMessage: '正在同步...',
        },
      }));

      try {
        const result = await syncWithGitHub(cfg, dataRef.current, {
          mode,
          onBeforeFirstMerge: () => {
            if (!settingsRef.current.syncMeta.hasMergedOnce) {
              savePreSyncSnapshot(dataRef.current);
            }
          },
        });

        dataRef.current = result.mergedData;
        setData(result.mergedData);
        saveStoreDataLocal(result.mergedData);

        const msg = result.createdRemote
          ? '已自动创建云端数据文件并完成同步'
          : mode === 'pull'
            ? '已从云端拉取并增量合并'
            : mode === 'push'
              ? '已推送本地数据至云端'
              : '云端同步完成';

        updateSettings((prev) => ({
          ...prev,
          syncMeta: {
            lastSyncAt: Date.now(),
            lastStatus: 'success',
            lastMessage: msg,
            lastSha: result.sha,
            hasMergedOnce: true,
          },
        }));

        if (!silent) showToast(msg);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : '云端同步失败';
        updateSettings((prev) => ({
          ...prev,
          syncMeta: {
            ...prev.syncMeta,
            lastStatus: 'error',
            lastMessage: message,
          },
        }));
        if (!silent) showToast(message);
        return false;
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [showToast, updateSettings]
  );

  // Debounced silent background push (3.5s after local mutation)
  const scheduleBackgroundPush = useCallback(() => {
    if (!isSyncConfigReady(settingsRef.current.syncConfig)) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void triggerSync('sync', true);
    }, 3500);
  }, [triggerSync]);

  const mutateStore = useCallback(
    (updater: (prev: QingjiStoreData) => QingjiStoreData, options?: { sync?: boolean }) => {
      setData((prev) => {
        const next = {
          ...updater(prev),
          updatedAt: Date.now(),
        };
        dataRef.current = next;
        saveStoreDataLocal(next);
        return next;
      });
      if (options?.sync !== false) {
        scheduleBackgroundPush();
      }
    },
    [scheduleBackgroundPush]
  );

  // On mount:
  // 1. Check IndexedDB recovery only if localStorage was wiped externally
  // 2. Materialize due recurring rules idempotently
  // 3. Schedule non-blocking background sync check 1.5s after first render
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // Recover from IDB mirror if localStorage was empty
      if (dataRef.current.transactions.length === 0 && dataRef.current.recurringRules.length === 0) {
        const idbData = await recoverStoreDataFromIndexedDB();
        if (
          !cancelled &&
          idbData &&
          (idbData.transactions.length > 0 || idbData.recurringRules.length > 0)
        ) {
          dataRef.current = idbData;
          setData(idbData);
          saveStoreDataLocal(idbData);
        }
      }

      if (cancelled) return;

      // Materialize due recurring bills idempotently
      const current = dataRef.current;
      const generated = materializeRecurringTransactions(
        current.recurringRules,
        current.transactions,
        current.categories,
        getTodayYMD()
      );
      if (generated.length > 0) {
        mutateStore((prev) => ({
          ...prev,
          transactions: [...generated, ...prev.transactions],
        }));
      }
    };

    void init();

    // Non-blocking background sync check ~1.5s after initial render
    const startupSyncTimer = window.setTimeout(() => {
      if (!cancelled && isSyncConfigReady(settingsRef.current.syncConfig)) {
        void triggerSync('sync', true);
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(startupSyncTimer);
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [mutateStore, triggerSync]);

  // Derived selectors
  const categoryMap = useMemo(() => {
    return new Map(data.categories.map((c) => [c.id, c]));
  }, [data.categories]);

  const activeCategories = useMemo(() => {
    return data.categories
      .filter((c) => !c.deletedAt && !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [data.categories]);

  const activeTransactions = useMemo(() => {
    return data.transactions.filter((t) => !t.deletedAt);
  }, [data.transactions]);

  // Actions
  const setTheme = useCallback(
    (theme: ThemeMode) => {
      updateSettings((prev) => ({ ...prev, theme }));
    },
    [updateSettings]
  );

  const addTransaction = useCallback(
    (input: AddTransactionInput): Transaction => {
      const now = Date.now();
      const cat = categoryMap.get(input.categoryId);
      const tx: Transaction = {
        id: createId('tx'),
        type: input.type,
        amountCents: Math.max(1, Math.round(input.amountCents)),
        categoryId: input.categoryId,
        categorySnapshot: cat
          ? { name: cat.name, icon: cat.icon, color: cat.color }
          : undefined,
        date: input.date,
        time: input.time,
        occurredAt: toOccurredAtMs(input.date, input.time),
        note: input.note.trim(),
        merchant: input.merchant?.trim() || undefined,
        source: 'manual',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      mutateStore((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
      }));
      return tx;
    },
    [categoryMap, mutateStore]
  );

  const updateTransaction = useCallback(
    (input: UpdateTransactionInput) => {
      const now = Date.now();
      const cat = categoryMap.get(input.categoryId);
      mutateStore((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === input.id
            ? {
                ...tx,
                type: input.type,
                amountCents: Math.max(1, Math.round(input.amountCents)),
                categoryId: input.categoryId,
                categorySnapshot: cat
                  ? { name: cat.name, icon: cat.icon, color: cat.color }
                  : tx.categorySnapshot,
                date: input.date,
                time: input.time,
                occurredAt: toOccurredAtMs(input.date, input.time),
                note: input.note.trim(),
                merchant: input.merchant?.trim() || undefined,
                updatedAt: now,
              }
            : tx
        ),
      }));
    },
    [categoryMap, mutateStore]
  );

  const restoreTransaction = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateStore((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === id ? { ...tx, deletedAt: null, updatedAt: now } : tx
        ),
      }));
      showToast('已撤销删除');
    },
    [mutateStore, showToast]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateStore((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === id ? { ...tx, deletedAt: now, updatedAt: now } : tx
        ),
      }));
      showToast('已删除一条账单', {
        actionLabel: '撤销',
        onAction: () => restoreTransaction(id),
      });
    },
    [mutateStore, restoreTransaction, showToast]
  );

  const addCategory = useCallback(
    (input: {
      type: TransactionType;
      name: string;
      icon: CategoryIconKey;
      color: string;
    }): Category => {
      const now = Date.now();
      const sameType = dataRef.current.categories.filter(
        (c) => c.type === input.type && !c.deletedAt
      );
      const maxOrder = sameType.reduce((max, c) => Math.max(max, c.sortOrder), -1);
      const category: Category = {
        id: createId('cat'),
        type: input.type,
        name: input.name.trim(),
        icon: input.icon,
        color: input.color,
        sortOrder: maxOrder + 1,
        isDefault: false,
        archived: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      mutateStore((prev) => ({
        ...prev,
        categories: [...prev.categories, category],
      }));
      return category;
    },
    [mutateStore]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'archived'>>) => {
      const now = Date.now();
      mutateStore((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: now } : c
        ),
      }));
    },
    [mutateStore]
  );

  const reorderCategory = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const now = Date.now();
      mutateStore((prev) => {
        const target = prev.categories.find((c) => c.id === id);
        if (!target) return prev;
        const peers = prev.categories
          .filter((c) => c.type === target.type && !c.deletedAt && !c.archived)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        const idx = peers.findIndex((c) => c.id === id);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || swapIdx < 0 || swapIdx >= peers.length) return prev;

        const reordered = [...peers];
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
        const orderMap = new Map(reordered.map((c, i) => [c.id, i]));

        return {
          ...prev,
          categories: prev.categories.map((c) => {
            const nextOrder = orderMap.get(c.id);
            if (nextOrder === undefined) return c;
            return { ...c, sortOrder: nextOrder, updatedAt: now };
          }),
        };
      });
    },
    [mutateStore]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateStore((prev) => {
        const cat = prev.categories.find((c) => c.id === id);
        if (!cat) return prev;
        const snapshot = { name: cat.name, icon: cat.icon, color: cat.color };
        // Ensure every historical transaction referencing this category retains a snapshot
        const nextTransactions = prev.transactions.map((tx) =>
          tx.categoryId === id && !tx.categorySnapshot
            ? { ...tx, categorySnapshot: snapshot }
            : tx
        );
        const nextCategories = prev.categories.map((c) =>
          c.id === id ? { ...c, archived: true, deletedAt: now, updatedAt: now } : c
        );
        return {
          ...prev,
          transactions: nextTransactions,
          categories: nextCategories,
        };
      });
      showToast('已删除分类，历史账单显示不受影响');
    },
    [mutateStore, showToast]
  );

  const updateBudgets = useCallback(
    (next: { monthlyTotalCents: number; categoryBudgets: Record<string, number> }) => {
      const now = Date.now();
      const cleanedMap: Record<string, number> = {};
      for (const [k, v] of Object.entries(next.categoryBudgets)) {
        if (v > 0) cleanedMap[k] = Math.round(v);
      }
      const nextBudgets: BudgetConfig = {
        monthlyTotalCents: Math.max(0, Math.round(next.monthlyTotalCents)),
        categoryBudgets: cleanedMap,
        updatedAt: now,
      };
      mutateStore((prev) => ({
        ...prev,
        budgets: nextBudgets,
      }));
      showToast('预算设置已保存');
    },
    [mutateStore, showToast]
  );

  const addRecurringRule = useCallback(
    (input: Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>) => {
      const now = Date.now();
      const rule: RecurringRule = {
        ...input,
        id: createId('rec'),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      mutateStore((prev) => {
        const nextRules = [...prev.recurringRules, rule];
        const generated = materializeRecurringTransactions(
          [rule],
          prev.transactions,
          prev.categories,
          getTodayYMD()
        );
        return {
          ...prev,
          recurringRules: nextRules,
          transactions: [...generated, ...prev.transactions],
        };
      });
      showToast('已添加周期固定账单');
    },
    [mutateStore, showToast]
  );

  const updateRecurringRule = useCallback(
    (id: string, patch: Partial<Omit<RecurringRule, 'id' | 'createdAt'>>) => {
      const now = Date.now();
      mutateStore((prev) => {
        const nextRules = prev.recurringRules.map((r) =>
          r.id === id ? { ...r, ...patch, updatedAt: now } : r
        );
        const updated = nextRules.find((r) => r.id === id);
        const generated =
          updated && !updated.paused && !updated.deletedAt
            ? materializeRecurringTransactions(
                [updated],
                prev.transactions,
                prev.categories,
                getTodayYMD()
              )
            : [];
        return {
          ...prev,
          recurringRules: nextRules,
          transactions: [...generated, ...prev.transactions],
        };
      });
    },
    [mutateStore]
  );

  const deleteRecurringRule = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateStore((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.map((r) =>
          r.id === id ? { ...r, deletedAt: now, updatedAt: now } : r
        ),
      }));
      showToast('已删除周期规则（历史已入账单保留）');
    },
    [mutateStore, showToast]
  );

  const commitImportBatch = useCallback(
    (payload: {
      batch: ImportBatch;
      transactions: Transaction[];
      newCategories?: Category[];
    }) => {
      mutateStore((prev) => ({
        ...prev,
        categories: payload.newCategories?.length
          ? [...prev.categories, ...payload.newCategories]
          : prev.categories,
        transactions: [...payload.transactions, ...prev.transactions],
        importBatches: [payload.batch, ...prev.importBatches],
      }));
      showToast(`已成功导入 ${payload.transactions.length} 笔账单`);
    },
    [mutateStore, showToast]
  );

  const undoImportBatch = useCallback(
    (batchId: string): number => {
      const now = Date.now();
      let removedCount = 0;
      mutateStore((prev) => {
        const nextTx = prev.transactions.map((tx) => {
          if (tx.importBatchId === batchId && !tx.deletedAt) {
            removedCount++;
            return { ...tx, deletedAt: now, updatedAt: now };
          }
          return tx;
        });
        const nextBatches = prev.importBatches.map((b) =>
          b.id === batchId ? { ...b, undoneAt: now, updatedAt: now } : b
        );
        return {
          ...prev,
          transactions: nextTx,
          importBatches: nextBatches,
        };
      });
      showToast(`已撤销整批导入（共 ${removedCount} 笔）`);
      return removedCount;
    },
    [mutateStore, showToast]
  );

  const restoreFromBackupJSON = useCallback(
    (raw: unknown) => {
      const restored = normalizeStoreData(raw);
      savePreSyncSnapshot(dataRef.current);
      mutateStore(() => restored);
      showToast(`已恢复备份（共 ${restored.transactions.filter((t) => !t.deletedAt).length} 笔账单）`);
    },
    [mutateStore, showToast]
  );

  const updateSyncConfig = useCallback(
    (patch: Partial<SyncConfig>) => {
      updateSettings((prev) => ({
        ...prev,
        syncConfig: {
          ...prev.syncConfig,
          ...patch,
        },
      }));
    },
    [updateSettings]
  );

  const testSyncConnection = useCallback(
    async (overrideConfig?: SyncConfig): Promise<ConnectionTestResult> => {
      return testGitHubConnection(overrideConfig ?? settingsRef.current.syncConfig);
    },
    []
  );

  const value: AppContextValue = useMemo(
    () => ({
      data,
      activeTransactions,
      activeCategories,
      categoryMap,
      settings,
      isDark,
      toast,
      showToast,
      dismissToast,
      setTheme,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      restoreTransaction,
      addCategory,
      updateCategory,
      reorderCategory,
      deleteCategory,
      updateBudgets,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      commitImportBatch,
      undoImportBatch,
      restoreFromBackupJSON,
      updateSyncConfig,
      testSyncConnection,
      triggerSync,
    }),
    [
      data,
      activeTransactions,
      activeCategories,
      categoryMap,
      settings,
      isDark,
      toast,
      showToast,
      dismissToast,
      setTheme,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      restoreTransaction,
      addCategory,
      updateCategory,
      reorderCategory,
      deleteCategory,
      updateBudgets,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      commitImportBatch,
      undoImportBatch,
      restoreFromBackupJSON,
      updateSyncConfig,
      testSyncConnection,
      triggerSync,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
