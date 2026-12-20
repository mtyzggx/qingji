import type { Category, RecurringRule, Transaction } from '../types/models';
import {
  addDaysYMD,
  clampDayInMonth,
  getTodayYMD,
  makeYMD,
  pad2,
  parseYMD,
  toOccurredAtMs,
} from '../utils/date';
import { createId } from '../utils/id';

export interface BillingOccurrence {
  billingPeriod: string;
  dateYMD: string;
}

/**
 * Compute all due occurrences for a recurring rule between rule.startDate and upToYMD (inclusive).
 * Properly clamps 28/29/30/31 dayOfMonth to the exact last day of shorter months (e.g. Feb 28/29, Apr 30).
 */
export function computeDueOccurrences(
  rule: RecurringRule,
  upToYMD: string = getTodayYMD()
): BillingOccurrence[] {
  if (rule.paused || rule.deletedAt) return [];
  if (!rule.startDate || rule.startDate > upToYMD) return [];

  const results: BillingOccurrence[] = [];
  const start = parseYMD(rule.startDate);
  const end = parseYMD(upToYMD);

  if (rule.frequency === 'monthly') {
    const targetDay = Math.max(1, Math.min(31, rule.dayOfMonth ?? start.day));
    let y = start.year;
    let m = start.month;
    let safety = 0;

    while ((y < end.year || (y === end.year && m <= end.month)) && safety < 240) {
      safety++;
      const actualDay = clampDayInMonth(y, m, targetDay);
      const ymd = makeYMD(y, m, actualDay);
      if (ymd >= rule.startDate && ymd <= upToYMD) {
        results.push({
          billingPeriod: `${y}-${pad2(m)}`,
          dateYMD: ymd,
        });
      }
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
    return results;
  }

  if (rule.frequency === 'yearly') {
    const targetMonth = Math.max(1, Math.min(12, rule.monthOfYear ?? start.month));
    const targetDay = Math.max(1, Math.min(31, rule.dayOfMonth ?? start.day));
    let y = start.year;
    let safety = 0;

    while (y <= end.year && safety < 50) {
      safety++;
      const actualDay = clampDayInMonth(y, targetMonth, targetDay);
      const ymd = makeYMD(y, targetMonth, actualDay);
      if (ymd >= rule.startDate && ymd <= upToYMD) {
        results.push({
          billingPeriod: `${y}`,
          dateYMD: ymd,
        });
      }
      y++;
    }
    return results;
  }

  if (rule.frequency === 'weekly') {
    const targetDow =
      typeof rule.dayOfWeek === 'number'
        ? ((rule.dayOfWeek % 7) + 7) % 7
        : new Date(start.year, start.month - 1, start.day).getDay();

    const startDow = new Date(start.year, start.month - 1, start.day).getDay();
    const offset = (targetDow - startDow + 7) % 7;
    let cursor = addDaysYMD(rule.startDate, offset);
    let safety = 0;

    while (cursor <= upToYMD && safety < 520) {
      safety++;
      results.push({
        billingPeriod: `W_${cursor}`,
        dateYMD: cursor,
      });
      cursor = addDaysYMD(cursor, 7);
    }
    return results;
  }

  return results;
}

/**
 * Predict the next scheduled date strictly after afterYMD (or on/after today if not yet run).
 */
export function getNextOccurrenceDate(
  rule: RecurringRule,
  todayYMD: string = getTodayYMD()
): string | null {
  if (rule.paused || rule.deletedAt) return null;
  const baseYMD = todayYMD > rule.startDate ? todayYMD : rule.startDate;
  const { year, month, day } = parseYMD(baseYMD);

  if (rule.frequency === 'monthly') {
    const targetDay = Math.max(1, Math.min(31, rule.dayOfMonth ?? day));
    const thisMonthDate = makeYMD(year, month, clampDayInMonth(year, month, targetDay));
    if (thisMonthDate >= baseYMD) return thisMonthDate;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    return makeYMD(nextYear, nextMonth, clampDayInMonth(nextYear, nextMonth, targetDay));
  }

  if (rule.frequency === 'yearly') {
    const targetMonth = Math.max(1, Math.min(12, rule.monthOfYear ?? month));
    const targetDay = Math.max(1, Math.min(31, rule.dayOfMonth ?? day));
    const thisYearDate = makeYMD(year, targetMonth, clampDayInMonth(year, targetMonth, targetDay));
    if (thisYearDate >= baseYMD) return thisYearDate;
    return makeYMD(
      year + 1,
      targetMonth,
      clampDayInMonth(year + 1, targetMonth, targetDay)
    );
  }

  if (rule.frequency === 'weekly') {
    const targetDow = typeof rule.dayOfWeek === 'number' ? rule.dayOfWeek : 1;
    const curDow = new Date(year, month - 1, day).getDay();
    const diff = (targetDow - curDow + 7) % 7;
    return addDaysYMD(baseYMD, diff);
  }

  return null;
}

/**
 * Materialize any missing recurring transactions strictly idempotently using `ruleId:billingPeriod`.
 * Even if a generated transaction was later soft-deleted by the user, its recurringKey remains
 * in the list so it will NEVER be duplicated or recreated automatically.
 */
export function materializeRecurringTransactions(
  rules: RecurringRule[],
  existingTransactions: Transaction[],
  categories: Category[],
  todayYMD: string = getTodayYMD()
): Transaction[] {
  const existingKeys = new Set<string>();
  for (const tx of existingTransactions) {
    if (tx.recurringKey) {
      existingKeys.add(tx.recurringKey);
    }
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const newlyCreated: Transaction[] = [];
  const now = Date.now();

  for (const rule of rules) {
    if (rule.paused || rule.deletedAt) continue;
    const due = computeDueOccurrences(rule, todayYMD);

    for (const occ of due) {
      const key = `${rule.id}:${occ.billingPeriod}`;
      if (existingKeys.has(key)) continue;

      existingKeys.add(key);
      const cat = catMap.get(rule.categoryId);
      const time = rule.time || '09:00';
      newlyCreated.push({
        id: createId('tx'),
        type: rule.type,
        amountCents: rule.amountCents,
        categoryId: rule.categoryId,
        categorySnapshot: cat
          ? { name: cat.name, icon: cat.icon, color: cat.color }
          : undefined,
        date: occ.dateYMD,
        time,
        occurredAt: toOccurredAtMs(occ.dateYMD, time),
        note: rule.note || `${rule.name}（周期固定）`,
        merchant: rule.name,
        source: 'recurring',
        recurringKey: key,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }
  }

  return newlyCreated;
}
