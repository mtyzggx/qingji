import React, { useMemo, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  resolveCategoryInfo,
  sortTransactionsChronologically,
} from '../../services/analytics';
import type { Transaction } from '../../types/models';
import {
  buildMonthGrid,
  formatDateGroupHeader,
  formatMonthTitle,
  getMonthKey,
  getTodayYMD,
  isFutureDateYMD,
  parseMonthKey,
  shiftMonthKey,
} from '../../utils/date';
import { formatCents, formatCompactCents } from '../../utils/money';
import { AmountText } from '../common/AmountText';
import { CategoryIcon } from '../common/CategoryIcon';
import { TransactionDetailSheet } from '../ledger/TransactionDetailSheet';

interface CalendarViewProps {
  onOpenQuickEntry: (options?: { initialDate?: string; editing?: Transaction | null }) => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export const CalendarView: React.FC<CalendarViewProps> = ({ onOpenQuickEntry }) => {
  const { activeTransactions, categoryMap, deleteTransaction } = useApp();

  const todayYMD = getTodayYMD();
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey(todayYMD));
  const [selectedYMD, setSelectedYMD] = useState<string>(todayYMD);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const { year, month } = parseMonthKey(monthKey);
  const gridCells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  // Aggregate daily totals for the active month
  const { dayMap, monthExpenseCents, monthIncomeCents, maxDailyExpense } = useMemo(() => {
    const map = new Map<
      string,
      { expenseCents: number; incomeCents: number; items: Transaction[] }
    >();
    let expTotal = 0;
    let incTotal = 0;
    let maxExp = 0;

    for (const tx of activeTransactions) {
      if (!tx.date.startsWith(monthKey)) continue;
      let entry = map.get(tx.date);
      if (!entry) {
        entry = { expenseCents: 0, incomeCents: 0, items: [] };
        map.set(tx.date, entry);
      }
      entry.items.push(tx);
      if (tx.type === 'expense') {
        entry.expenseCents += tx.amountCents;
        expTotal += tx.amountCents;
      } else {
        entry.incomeCents += tx.amountCents;
        incTotal += tx.amountCents;
      }
    }

    for (const entry of map.values()) {
      entry.items = sortTransactionsChronologically(entry.items);
      if (entry.expenseCents > maxExp) maxExp = entry.expenseCents;
    }

    return {
      dayMap: map,
      monthExpenseCents: expTotal,
      monthIncomeCents: incTotal,
      maxDailyExpense: maxExp,
    };
  }, [activeTransactions, monthKey]);

  const selectedDayData = useMemo(() => {
    const fromMonth = dayMap.get(selectedYMD);
    if (fromMonth) return fromMonth;
    // In case selectedYMD belongs to another month
    const list = sortTransactionsChronologically(
      activeTransactions.filter((t) => t.date === selectedYMD)
    );
    let expenseCents = 0;
    let incomeCents = 0;
    for (const t of list) {
      if (t.type === 'expense') expenseCents += t.amountCents;
      else incomeCents += t.amountCents;
    }
    return { expenseCents, incomeCents, items: list };
  }, [dayMap, selectedYMD, activeTransactions]);

  const selectedHeader = formatDateGroupHeader(selectedYMD, todayYMD);
  const canBackdateSelected = !isFutureDateYMD(selectedYMD, todayYMD);

  const getIntensityBgClass = (expenseCents: number, isSelected: boolean): string => {
    if (isSelected || expenseCents <= 0 || maxDailyExpense <= 0) return '';
    const ratio = expenseCents / maxDailyExpense;
    if (ratio >= 0.7) return 'bg-[#007AFF]/[0.15] dark:bg-[#007AFF]/[0.24]';
    if (ratio >= 0.35) return 'bg-[#007AFF]/[0.09] dark:bg-[#007AFF]/[0.15]';
    return 'bg-[#007AFF]/[0.045] dark:bg-[#007AFF]/[0.08]';
  };

  const handleJumpToday = () => {
    setMonthKey(getMonthKey(todayYMD));
    setSelectedYMD(todayYMD);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Fixed Frosted Header */}
      <header
        className="ios-header-glass shrink-0 z-20 px-4"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="h-[52px] flex items-center justify-between max-w-[540px] mx-auto">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="上个月"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <span className="px-1.5 text-[18px] font-bold tracking-tight tabular-nums text-[#1C1C1E] dark:text-white">
              {formatMonthTitle(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="下个月"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-3 py-1.5 rounded-full text-[12.5px] font-semibold text-[#007AFF] bg-[#007AFF]/10 active:scale-[0.96] transition-transform"
          >
            回到今天
          </button>
        </div>
      </header>

      <main className="flex-1 ios-scroll">
        <div className="max-w-[540px] mx-auto px-4 pt-3.5 pb-28 space-y-4">
          {/* Monthly Strip + Calendar Grid Card */}
          <section className="ios-card p-3.5">
            {/* Compact Month Summary Strip */}
            <div className="flex items-center justify-between px-1.5 pb-3 mb-2 border-b border-black/[0.05] dark:border-white/[0.07] text-[12.5px] tabular-nums">
              <div className="flex items-center gap-3">
                <span className="text-[#8E8E93]">
                  支出{' '}
                  <strong className="font-semibold text-[#1C1C1E] dark:text-white">
                    ¥{formatCents(monthExpenseCents)}
                  </strong>
                </span>
                <span className="text-[#8E8E93]">
                  收入{' '}
                  <strong className="font-semibold text-[#34C759]">
                    ¥{formatCents(monthIncomeCents)}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-[#AEAEB2]">
                <span className="w-2 h-2 rounded-full bg-[#34C759]" />
                <span>含收入</span>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 mb-1">
              {WEEKDAYS.map((w) => (
                <div
                  key={w}
                  className="text-center text-[11.5px] font-medium text-[#8E8E93] py-1"
                >
                  {w}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1">
              {gridCells.map((cell) => {
                const stats = cell.inCurrentMonth ? dayMap.get(cell.ymd) : undefined;
                const isSelected = cell.ymd === selectedYMD;
                const isToday = cell.ymd === todayYMD;
                const hasIncome = Boolean(stats && stats.incomeCents > 0);
                const hasExpense = Boolean(stats && stats.expenseCents > 0);
                const intensityClass = cell.inCurrentMonth
                  ? getIntensityBgClass(stats?.expenseCents || 0, isSelected)
                  : '';

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => {
                      setSelectedYMD(cell.ymd);
                      if (!cell.inCurrentMonth) {
                        setMonthKey(getMonthKey(cell.ymd));
                      }
                    }}
                    className={`min-h-[54px] rounded-[13px] px-0.5 py-1.5 flex flex-col items-center justify-between transition-all active:scale-[0.95] ${
                      isSelected
                        ? 'bg-[#007AFF] text-white shadow-sm'
                        : intensityClass || 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    } ${!cell.inCurrentMonth ? 'opacity-35' : ''}`}
                  >
                    <div className="relative flex items-center justify-center">
                      <span
                        className={`text-[14px] tabular-nums leading-none ${
                          isSelected
                            ? 'font-semibold text-white'
                            : isToday
                              ? 'font-bold text-[#007AFF]'
                              : 'font-medium text-[#1C1C1E] dark:text-[#F5F5F7]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {hasIncome && (
                        <span
                          className={`absolute -right-2 -top-0.5 w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-[#A6F4B8]' : 'bg-[#34C759]'
                          }`}
                        />
                      )}
                    </div>

                    <div
                      className={`text-[10px] tabular-nums leading-tight truncate max-w-full px-0.5 ${
                        isSelected
                          ? 'text-white/90 font-medium'
                          : hasExpense
                            ? 'text-[#636366] dark:text-[#AEAEB2]'
                            : hasIncome
                              ? 'text-[#34C759]'
                              : 'text-transparent'
                      }`}
                    >
                      {hasExpense
                        ? `-${formatCompactCents(stats!.expenseCents)}`
                        : hasIncome
                          ? `+${formatCompactCents(stats!.incomeCents)}`
                          : '0'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Date Details + Prominent "补记这天" Entry */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <div>
                <div className="flex items-center gap-1.5 text-[15px] font-semibold text-[#1C1C1E] dark:text-white">
                  <span>{selectedHeader.primary}</span>
                  <span className="text-[12.5px] font-medium text-[#8E8E93]">
                    {selectedHeader.tag}
                  </span>
                </div>
                <div className="text-[12px] tabular-nums text-[#8E8E93] mt-0.5">
                  支出 ¥{formatCents(selectedDayData.expenseCents)} · 收入 ¥
                  {formatCents(selectedDayData.incomeCents)}
                </div>
              </div>

              {canBackdateSelected && (
                <button
                  type="button"
                  onClick={() => onOpenQuickEntry({ initialDate: selectedYMD })}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#007AFF] text-white text-[13px] font-semibold shadow-sm active:scale-[0.95] transition-transform"
                >
                  <CalendarPlus size={15} strokeWidth={2.1} />
                  <span>{selectedYMD === todayYMD ? '记一笔' : '补记这天'}</span>
                </button>
              )}
            </div>

            {selectedDayData.items.length === 0 ? (
              <div className="ios-card px-5 py-8 text-center">
                <p className="text-[14px] text-[#8E8E93]">
                  {canBackdateSelected ? '这一天还没有记账记录' : '未来日期暂无记录'}
                </p>
                {canBackdateSelected && selectedYMD !== todayYMD && (
                  <button
                    type="button"
                    onClick={() => onOpenQuickEntry({ initialDate: selectedYMD })}
                    className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-medium text-[#007AFF] active:opacity-65"
                  >
                    <CalendarPlus size={14} />
                    漏记了？点此快速补记这天
                  </button>
                )}
              </div>
            ) : (
              <div className="ios-group overflow-hidden">
                {selectedDayData.items.map((tx, idx) => {
                  const catInfo = resolveCategoryInfo(tx, categoryMap);
                  const subtitle = tx.note || tx.merchant || '';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05] transition-colors relative"
                    >
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 left-[68px] right-4 h-[0.5px] bg-black/[0.06] dark:bg-white/[0.07]"
                        />
                      )}
                      <CategoryIcon icon={catInfo.icon} color={catInfo.color} size="md" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[15.5px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] truncate">
                            {catInfo.name}
                          </span>
                          <span className="text-[11.5px] tabular-nums text-[#AEAEB2] shrink-0">
                            {tx.time}
                          </span>
                        </div>
                        {subtitle && (
                          <div className="text-[12.5px] text-[#8E8E93] truncate mt-0.5">
                            {subtitle}
                          </div>
                        )}
                      </div>
                      <div
                        className={`text-[16.5px] font-semibold shrink-0 ${
                          tx.type === 'income'
                            ? 'text-[#34C759]'
                            : 'text-[#1C1C1E] dark:text-[#F5F5F7]'
                        }`}
                      >
                        <AmountText
                          cents={tx.amountCents}
                          prefix={tx.type === 'income' ? '+' : '-'}
                          showCurrency={false}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <TransactionDetailSheet
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onEdit={(tx) => onOpenQuickEntry({ editing: tx })}
        onDelete={(tx) => deleteTransaction(tx.id)}
      />
    </div>
  );
};
