import type {
  BudgetConfig,
  Category,
  ImportBatch,
  QingjiStoreData,
  RecurringRule,
  Transaction,
} from '../types/models';
import { createDefaultCategories } from '../config/defaultCategories';

interface VersionedRecord {
  id: string;
  updatedAt: number;
  deletedAt?: number | null;
}

/**
 * Record-level Last-Write-Wins merge preserving tombstones (deletedAt)
 * so incremental sync never blindly overwrites newer edits or resurrects deleted rows.
 */
function mergeRecordLists<T extends VersionedRecord>(localList: T[], remoteList: T[]): T[] {
  const map = new Map<string, T>();

  for (const item of remoteList) {
    if (!item?.id) continue;
    map.set(item.id, item);
  }

  for (const item of localList) {
    if (!item?.id) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }

    const localTs = item.updatedAt || 0;
    const remoteTs = existing.updatedAt || 0;

    if (localTs > remoteTs) {
      map.set(item.id, item);
    } else if (localTs === remoteTs) {
      // Deterministic tie-breaker: prefer tombstone if deleted on either side
      if (item.deletedAt && !existing.deletedAt) {
        map.set(item.id, item);
      }
    }
  }

  return Array.from(map.values());
}

function mergeTransactions(localList: Transaction[], remoteList: Transaction[]): Transaction[] {
  const merged = mergeRecordLists(localList, remoteList);

  // Deduplicate recurring transactions sharing the same non-empty recurringKey
  const byRecurringKey = new Map<string, Transaction>();
  const finalResult: Transaction[] = [];

  for (const tx of merged) {
    if (!tx.recurringKey) {
      finalResult.push(tx);
      continue;
    }
    const existing = byRecurringKey.get(tx.recurringKey);
    if (!existing) {
      byRecurringKey.set(tx.recurringKey, tx);
    } else {
      // Keep the record with newer updatedAt (or earlier createdAt if tied)
      if (
        tx.updatedAt > existing.updatedAt ||
        (tx.updatedAt === existing.updatedAt && tx.createdAt < existing.createdAt)
      ) {
        byRecurringKey.set(tx.recurringKey, tx);
      }
    }
  }

  finalResult.push(...byRecurringKey.values());
  return finalResult;
}

function mergeBudgets(local: BudgetConfig, remote: BudgetConfig): BudgetConfig {
  const localTs = local?.updatedAt || 0;
  const remoteTs = remote?.updatedAt || 0;
  if (localTs >= remoteTs) {
    return {
      monthlyTotalCents: local.monthlyTotalCents,
      categoryBudgets: { ...local.categoryBudgets },
      updatedAt: localTs,
    };
  }
  return {
    monthlyTotalCents: remote.monthlyTotalCents,
    categoryBudgets: { ...remote.categoryBudgets },
    updatedAt: remoteTs,
  };
}

function mergeCategories(localList: Category[], remoteList: Category[]): Category[] {
  const merged = mergeRecordLists(localList, remoteList);
  if (merged.length === 0) {
    return createDefaultCategories();
  }
  return merged.sort((a, b) => a.sortOrder - b.sortOrder);
}

function mergeImportBatches(localList: ImportBatch[], remoteList: ImportBatch[]): ImportBatch[] {
  return mergeRecordLists(localList, remoteList).sort((a, b) => b.createdAt - a.createdAt);
}

function mergeRecurringRules(
  localList: RecurringRule[],
  remoteList: RecurringRule[]
): RecurringRule[] {
  return mergeRecordLists(localList, remoteList).sort((a, b) => a.createdAt - b.createdAt);
}

export function mergeStoreData(
  local: QingjiStoreData,
  remote: QingjiStoreData
): QingjiStoreData {
  return {
    schemaVersion: 1,
    app: 'qingji',
    transactions: mergeTransactions(local.transactions || [], remote.transactions || []),
    categories: mergeCategories(local.categories || [], remote.categories || []),
    budgets: mergeBudgets(local.budgets, remote.budgets),
    recurringRules: mergeRecurringRules(local.recurringRules || [], remote.recurringRules || []),
    importBatches: mergeImportBatches(local.importBatches || [], remote.importBatches || []),
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0, Date.now()),
  };
}
