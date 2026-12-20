export type TransactionType = 'expense' | 'income';

export type ThemeMode = 'system' | 'light' | 'dark';

export type TabKey = 'ledger' | 'calendar' | 'stats' | 'settings';

export type TransactionSource =
  | 'manual'
  | 'recurring'
  | 'wechat'
  | 'alipay'
  | 'qianji'
  | 'shark'
  | 'yimu'
  | 'timi'
  | 'csv'
  | 'excel'
  | 'json';

export type CategoryIconKey =
  | 'utensils'
  | 'coffee'
  | 'shopping-bag'
  | 'car'
  | 'home'
  | 'zap'
  | 'smartphone'
  | 'heart-pulse'
  | 'film'
  | 'book-open'
  | 'shirt'
  | 'sparkles'
  | 'gift'
  | 'plane'
  | 'paw-print'
  | 'dumbbell'
  | 'baby'
  | 'users'
  | 'wrench'
  | 'more-horizontal'
  | 'briefcase'
  | 'award'
  | 'trending-up'
  | 'coins'
  | 'wallet'
  | 'banknote'
  | 'piggy-bank'
  | 'landmark'
  | 'laptop'
  | 'ticket'
  | 'bus'
  | 'fuel'
  | 'shopping-cart'
  | 'pill'
  | 'music'
  | 'gamepad-2';

export interface CategorySnapshot {
  name: string;
  icon: CategoryIconKey;
  color: string;
}

export interface Category {
  id: string;
  type: TransactionType;
  name: string;
  icon: CategoryIconKey;
  color: string;
  sortOrder: number;
  isDefault?: boolean;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Exact integer amount in cents (分), always > 0 */
  amountCents: number;
  categoryId: string;
  categorySnapshot?: CategorySnapshot;
  /** Local calendar date YYYY-MM-DD */
  date: string;
  /** Local 24h time HH:mm */
  time: string;
  /** Derived sort timestamp in ms */
  occurredAt: number;
  note: string;
  merchant?: string;
  source?: TransactionSource;
  externalId?: string;
  fingerprint?: string;
  importBatchId?: string;
  /** Idempotency key for recurring rules: `${ruleId}:${billingPeriod}` */
  recurringKey?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface BudgetConfig {
  monthlyTotalCents: number;
  categoryBudgets: Record<string, number>;
  updatedAt: number;
}

export type RecurringFrequency = 'monthly' | 'weekly' | 'yearly';

export interface RecurringRule {
  id: string;
  name: string;
  type: TransactionType;
  amountCents: number;
  categoryId: string;
  note: string;
  frequency: RecurringFrequency;
  /** 1..31 for monthly/yearly (auto-clamped to month's last day) */
  dayOfMonth?: number;
  /** 0 (Sun) .. 6 (Sat) for weekly */
  dayOfWeek?: number;
  /** 1..12 for yearly */
  monthOfYear?: number;
  /** HH:mm */
  time: string;
  /** YYYY-MM-DD */
  startDate: string;
  paused: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

export interface ImportBatch {
  id: string;
  source: TransactionSource;
  sourceLabel: string;
  fileName: string;
  importedCount: number;
  skippedDuplicateCount: number;
  skippedNeutralCount: number;
  createdAt: number;
  undoneAt?: number | null;
  updatedAt: number;
}

export interface QingjiStoreData {
  schemaVersion: 1;
  app: 'qingji';
  transactions: Transaction[];
  categories: Category[];
  budgets: BudgetConfig;
  recurringRules: RecurringRule[];
  importBatches: ImportBatch[];
  updatedAt: number;
}

export interface SyncConfig {
  username: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
  enabled: boolean;
}

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';

export interface SyncMeta {
  lastSyncAt: number | null;
  lastStatus: SyncStatus;
  lastMessage: string;
  lastSha: string | null;
  hasMergedOnce: boolean;
}

export interface DeviceSettings {
  theme: ThemeMode;
  syncConfig: SyncConfig;
  syncMeta: SyncMeta;
}

export interface FilterState {
  keyword: string;
  type: 'all' | TransactionType;
  categoryIds: string[];
  startDate: string;
  endDate: string;
  minAmountYuan: string;
  maxAmountYuan: string;
}

export const EMPTY_FILTER: FilterState = {
  keyword: '',
  type: 'all',
  categoryIds: [],
  startDate: '',
  endDate: '',
  minAmountYuan: '',
  maxAmountYuan: '',
};
