import type {
  BudgetConfig,
  Category,
  FilterState,
  Transaction,
  TransactionType,
} from '../types/models';
import { daysInMonth, getRemainingDaysInMonth, pad2, parseMonthKey } from '../utils/date';
import { parseYuanToCents } from '../utils/money';

export interface DailyGroup {
  date: string;
  expenseCents: number;
  incomeCents: number;
  items: Transaction[];
}

export interface CategoryStatItem {
  categoryId: string;
  name: string;
  icon: Category['icon'];
  color: string;
  amountCents: number;
  count: number;
  percentage: number; // 0..100
}

export interface TrendPoint {
  key: string; // YYYY-MM-DD or YYYY-MM
  label: string; // "1日" or "1月"
  shortLabel: string; // "1" or "1月"
  amountCents: number;
}

export function sortTransactionsChronologically(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.time !== b.time) return b.time.localeCompare(a.time);
    return b.createdAt - a.createdAt;
  });
}

export function getActiveTransactions(transactions: Transaction[]): Transaction[] {
  return transactions.filter((t) => !t.deletedAt);
}

export function isFilterActive(filter: FilterState): boolean {
  return Boolean(
    filter.keyword.trim() ||
      filter.type !== 'all' ||
      filter.categoryIds.length > 0 ||
      filter.startDate ||
      filter.endDate ||
      filter.minAmountYuan.trim() ||
      filter.maxAmountYuan.trim()
  );
}

export function resolveCategoryInfo(
  tx: Transaction,
  categoryMap: Map<string, Category>
): { name: string; icon: Category['icon']; color: string } {
  const found = categoryMap.get(tx.categoryId);
  if (found) {
    return { name: found.name, icon: found.icon, color: found.color };
  }
  if (tx.categorySnapshot) {
    return tx.categorySnapshot;
  }
  return { name: '其他', icon: 'more-horizontal', color: '#636366' };
}

export function filterTransactions(
  activeTransactions: Transaction[],
  filter: FilterState,
  monthKey: string,
  categoryMap: Map<string, Category>
): Transaction[] {
  const filtering = isFilterActive(filter);
  const keyword = filter.keyword.trim().toLowerCase();
  const minCents = filter.minAmountYuan.trim() ? parseYuanToCents(filter.minAmountYuan) : null;
  const maxCents = filter.maxAmountYuan.trim() ? parseYuanToCents(filter.maxAmountYuan) : null;
  const catSet = filter.categoryIds.length > 0 ? new Set(filter.categoryIds) : null;

  const matched = activeTransactions.filter((tx) => {
    // When user specifies explicit date range or keyword search, search across all dates;
    // otherwise constrain to currently viewed month.
    if (!filtering) {
      if (!tx.date.startsWith(monthKey)) return false;
    } else if (!filter.startDate && !filter.endDate && !keyword && !catSet && filter.type === 'all' && minCents === null && maxCents === null) {
      if (!tx.date.startsWith(monthKey)) return false;
    }

    if (filter.startDate && tx.date < filter.startDate) return false;
    if (filter.endDate && tx.date > filter.endDate) return false;
    if (filter.type !== 'all' && tx.type !== filter.type) return false;
    if (catSet && !catSet.has(tx.categoryId)) return false;
    if (minCents !== null && tx.amountCents < minCents) return false;
    if (maxCents !== null && tx.amountCents > maxCents) return false;

    if (keyword) {
      const cat = resolveCategoryInfo(tx, categoryMap);
      const text = `${tx.note} ${tx.merchant || ''} ${cat.name}`.toLowerCase();
      if (!text.includes(keyword)) return false;
    }

    return true;
  });

  return sortTransactionsChronologically(matched);
}

export function groupTransactionsByDay(sortedTransactions: Transaction[]): DailyGroup[] {
  const map = new Map<string, DailyGroup>();
  for (const tx of sortedTransactions) {
    let group = map.get(tx.date);
    if (!group) {
      group = {
        date: tx.date,
        expenseCents: 0,
        incomeCents: 0,
        items: [],
      };
      map.set(tx.date, group);
    }
    group.items.push(tx);
    if (tx.type === 'expense') group.expenseCents += tx.amountCents;
    else group.incomeCents += tx.amountCents;
  }
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function summarizeTotals(transactions: Transaction[]): {
  expenseCents: number;
  incomeCents: number;
  balanceCents: number;
  count: number;
} {
  let expenseCents = 0;
  let incomeCents = 0;
  for (const tx of transactions) {
    if (tx.type === 'expense') expenseCents += tx.amountCents;
    else incomeCents += tx.amountCents;
  }
  return {
    expenseCents,
    incomeCents,
    balanceCents: incomeCents - expenseCents,
    count: transactions.length,
  };
}

export interface MonthlyBudgetStatus {
  budgetCents: number;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
  dailyAvailableCents: number | null;
  remainingDays: number | null;
  level: 'unset' | 'normal' | 'warning' | 'exceeded';
}

export function computeMonthlyBudgetStatus(
  monthKey: string,
  spentCents: number,
  budgetCents: number,
  todayYMD?: string
): MonthlyBudgetStatus {
  if (!budgetCents || budgetCents <= 0) {
    return {
      budgetCents: 0,
      spentCents,
      remainingCents: 0,
      percentUsed: 0,
      dailyAvailableCents: null,
      remainingDays: null,
      level: 'unset',
    };
  }

  const remainingCents = budgetCents - spentCents;
  const percentUsed = (spentCents / budgetCents) * 100;
  const remainingDays = getRemainingDaysInMonth(monthKey, todayYMD);
  const dailyAvailableCents =
    remainingDays && remainingDays > 0
      ? Math.max(0, Math.floor(remainingCents / remainingDays))
      : null;

  let level: MonthlyBudgetStatus['level'] = 'normal';
  if (spentCents > budgetCents) level = 'exceeded';
  else if (percentUsed >= 80) level = 'warning';

  return {
    budgetCents,
    spentCents,
    remainingCents,
    percentUsed,
    dailyAvailableCents,
    remainingDays,
    level,
  };
}

export interface CategoryBudgetItemStatus {
  categoryId: string;
  name: string;
  icon: Category['icon'];
  color: string;
  budgetCents: number;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
  level: 'normal' | 'warning' | 'exceeded';
}

export function computeCategoryBudgetStatuses(
  monthTransactions: Transaction[],
  budgets: BudgetConfig,
  categoryMap: Map<string, Category>
): CategoryBudgetItemStatus[] {
  const spentByCat = new Map<string, number>();
  for (const tx of monthTransactions) {
    if (tx.type !== 'expense') continue;
    spentByCat.set(tx.categoryId, (spentByCat.get(tx.categoryId) || 0) + tx.amountCents);
  }

  const list: CategoryBudgetItemStatus[] = [];
  for (const [catId, budgetCents] of Object.entries(budgets.categoryBudgets || {})) {
    if (!budgetCents || budgetCents <= 0) continue;
    const cat = categoryMap.get(catId);
    if (!cat || cat.deletedAt) continue;
    const spentCents = spentByCat.get(catId) || 0;
    const percentUsed = (spentCents / budgetCents) * 100;
    const level: CategoryBudgetItemStatus['level'] =
      spentCents > budgetCents ? 'exceeded' : percentUsed >= 80 ? 'warning' : 'normal';
    list.push({
      categoryId: catId,
      name: cat.name,
      icon: cat.icon,
      color: cat.color,
      budgetCents,
      spentCents,
      remainingCents: budgetCents - spentCents,
      percentUsed,
      level,
    });
  }

  return list.sort((a, b) => b.percentUsed - a.percentUsed);
}

export function buildCategoryStats(
  transactions: Transaction[],
  type: TransactionType,
  categoryMap: Map<string, Category>
): { totalCents: number; items: CategoryStatItem[] } {
  const filtered = transactions.filter((t) => t.type === type);
  const acc = new Map<
    string,
    { amountCents: number; count: number; info: { name: string; icon: Category['icon']; color: string } }
  >();
  let totalCents = 0;

  for (const tx of filtered) {
    totalCents += tx.amountCents;
    const existing = acc.get(tx.categoryId);
    if (existing) {
      existing.amountCents += tx.amountCents;
      existing.count += 1;
    } else {
      acc.set(tx.categoryId, {
        amountCents: tx.amountCents,
        count: 1,
        info: resolveCategoryInfo(tx, categoryMap),
      });
    }
  }

  const items: CategoryStatItem[] = Array.from(acc.entries())
    .map(([categoryId, data]) => ({
      categoryId,
      name: data.info.name,
      icon: data.info.icon,
      color: data.info.color,
      amountCents: data.amountCents,
      count: data.count,
      percentage: totalCents > 0 ? (data.amountCents / totalCents) * 100 : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);

  return { totalCents, items };
}

export function buildMonthlyTrend(
  monthTransactions: Transaction[],
  monthKey: string,
  type: TransactionType
): TrendPoint[] {
  const { year, month } = parseMonthKey(monthKey);
  const totalDays = daysInMonth(year, month);
  const byDay = new Map<number, number>();

  for (const tx of monthTransactions) {
    if (tx.type !== type) continue;
    const day = parseInt(tx.date.slice(8, 10), 10);
    byDay.set(day, (byDay.get(day) || 0) + tx.amountCents);
  }

  const points: TrendPoint[] = [];
  for (let d = 1; d <= totalDays; d++) {
    points.push({
      key: `${monthKey}-${pad2(d)}`,
      label: `${month}月${d}日`,
      shortLabel: String(d),
      amountCents: byDay.get(d) || 0,
    });
  }
  return points;
}

export function buildYearlyTrend(
  yearTransactions: Transaction[],
  year: number,
  type: TransactionType
): TrendPoint[] {
  const byMonth = new Map<number, number>();
  for (const tx of yearTransactions) {
    if (tx.type !== type) continue;
    const m = parseInt(tx.date.slice(5, 7), 10);
    byMonth.set(m, (byMonth.get(m) || 0) + tx.amountCents);
  }

  const points: TrendPoint[] = [];
  for (let m = 1; m <= 12; m++) {
    points.push({
      key: `${year}-${pad2(m)}`,
      label: `${year}年${m}月`,
      shortLabel: `${m}月`,
      amountCents: byMonth.get(m) || 0,
    });
  }
  return points;
}
