import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  computeMonthlyBudgetStatus,
  filterTransactions,
  groupTransactionsByDay,
  isFilterActive,
  resolveCategoryInfo,
  summarizeTotals,
} from '../../services/analytics';
import { EMPTY_FILTER, type FilterState, type Transaction } from '../../types/models';
import {
  formatDateGroupHeader,
  formatMonthTitle,
  getMonthKey,
  getTodayYMD,
  shiftMonthKey,
} from '../../utils/date';
import { formatCents } from '../../utils/money';
import { AmountText } from '../common/AmountText';
import { CategoryIcon } from '../common/CategoryIcon';
import { FilterSheet } from './FilterSheet';
import { TransactionDetailSheet } from './TransactionDetailSheet';

interface LedgerViewProps {
  onOpenQuickEntry: (options?: { initialDate?: string; editing?: Transaction | null }) => void;
  onOpenBudgetSettings: () => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  onOpenQuickEntry,
  onOpenBudgetSettings,
}) => {
  const { activeTransactions, categoryMap, data, settings, deleteTransaction } = useApp();

  const todayYMD = getTodayYMD();
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey(todayYMD));
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState<boolean>(false);
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const filtering = isFilterActive(filter);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filter.type !== 'all') n++;
    if (filter.categoryIds.length > 0) n++;
    if (filter.startDate || filter.endDate) n++;
    if (filter.minAmountYuan || filter.maxAmountYuan) n++;
    return n;
  }, [filter]);

  const filteredList = useMemo(
    () => filterTransactions(activeTransactions, filter, monthKey, categoryMap),
    [activeTransactions, filter, monthKey, categoryMap]
  );

  const totals = useMemo(() => summarizeTotals(filteredList), [filteredList]);

  const budgetStatus = useMemo(
    () =>
      computeMonthlyBudgetStatus(
        monthKey,
        totals.expenseCents,
        data.budgets.monthlyTotalCents,
        todayYMD
      ),
    [monthKey, totals.expenseCents, data.budgets.monthlyTotalCents, todayYMD]
  );

  const dailyGroups = useMemo(() => groupTransactionsByDay(filteredList), [filteredList]);

  const budgetBarColor =
    budgetStatus.level === 'exceeded'
      ? 'bg-[#FF3B30]'
      : budgetStatus.level === 'warning'
        ? 'bg-[#FF9F0A]'
        : 'bg-[#007AFF]';

  return (
    <div className="flex flex-col h-full">
      {/* Fixed Frosted iOS Top Header */}
      <header
        className="ios-header-glass shrink-0 z-20 px-4"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="h-[52px] flex items-center justify-between gap-2 max-w-[540px] mx-auto">
          {/* Month Selector */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
              aria-label="上个月"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronLeft size={20} strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={() => setMonthKey(getMonthKey(todayYMD))}
              className="px-1.5 py-1 rounded-[10px] text-[18px] font-bold tracking-tight tabular-nums text-[#1C1C1E] dark:text-white active:opacity-65"
              title="点击回到本月"
            >
              {formatMonthTitle(monthKey)}
            </button>

            <button
              type="button"
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
              aria-label="下个月"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>

          {/* Right Tools: Subtle Sync Indicator + Search + Filter */}
          <div className="flex items-center gap-1">
            {settings.syncConfig.enabled && (
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#8E8E93]"
                title={settings.syncMeta.lastMessage || '已开启云端同步'}
              >
                {settings.syncMeta.lastStatus === 'syncing' ? (
                  <RefreshCw size={15} className="animate-spin text-[#007AFF]" />
                ) : settings.syncMeta.lastStatus === 'error' ? (
                  <CloudOff size={15} className="text-[#FF9F0A]" />
                ) : (
                  <Cloud size={15} className="text-[#34C759]" />
                )}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  if (prev) setFilter((f) => ({ ...f, keyword: '' }));
                  return !prev;
                });
              }}
              aria-label="搜索账单"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-[0.94] ${
                searchOpen || filter.keyword
                  ? 'text-[#007AFF] bg-[#007AFF]/10'
                  : 'text-[#1C1C1E] dark:text-[#F5F5F7]'
              }`}
            >
              <Search size={19} strokeWidth={1.95} />
            </button>

            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              aria-label="组合筛选"
              className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-[0.94] ${
                activeFilterCount > 0
                  ? 'text-[#007AFF] bg-[#007AFF]/10'
                  : 'text-[#1C1C1E] dark:text-[#F5F5F7]'
              }`}
            >
              <SlidersHorizontal size={19} strokeWidth={1.95} />
              {activeFilterCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#007AFF] text-white text-[10px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Expandable Inline Search Bar */}
        {searchOpen && (
          <div className="pb-2.5 max-w-[540px] mx-auto">
            <div className="flex items-center gap-2 h-10 px-3 rounded-[12px] bg-black/[0.06] dark:bg-white/[0.1]">
              <Search size={15} className="text-[#8E8E93] shrink-0" />
              <input
                type="text"
                autoFocus
                value={filter.keyword}
                onChange={(e) => setFilter((prev) => ({ ...prev, keyword: e.target.value }))}
                placeholder="搜索备注、分类或商户..."
                className="flex-1 bg-transparent text-[16px] text-[#1C1C1E] dark:text-white placeholder:text-[#8E8E93] focus:outline-none"
              />
              {filter.keyword && (
                <button
                  type="button"
                  onClick={() => setFilter((prev) => ({ ...prev, keyword: '' }))}
                  aria-label="清除关键词"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8E8E93]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Scroll Feed */}
      <main className="flex-1 ios-scroll">
        <div className="max-w-[540px] mx-auto px-4 pt-3.5 pb-28 space-y-4">
          {/* Active Filter Chip Bar */}
          {filtering && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[14px] bg-[#007AFF]/10 dark:bg-[#007AFF]/18 text-[#007AFF]">
              <div className="text-[13px] font-medium truncate">
                已启用筛选 · 匹配 <span className="font-bold tabular-nums">{totals.count}</span> 笔账单
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilter(EMPTY_FILTER);
                  setSearchOpen(false);
                }}
                className="shrink-0 text-[12.5px] font-semibold px-2.5 py-1 rounded-full bg-white/80 dark:bg-black/30 active:opacity-70"
              >
                清除筛选
              </button>
            </div>
          )}

          {/* Monthly Overview & Budget Hero Card */}
          <section className="ios-card p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[13px] font-medium text-[#8E8E93]">
                  {filtering ? '筛选总支出' : '本月支出'}
                </div>
                <div className="mt-1 text-[34px] font-bold leading-none text-[#1C1C1E] dark:text-white">
                  <AmountText cents={totals.expenseCents} />
                </div>
              </div>
              {filtering ? (
                <span className="px-2.5 py-1 rounded-full text-[12px] font-medium bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#636366] dark:text-[#AEAEB2] tabular-nums">
                  共 {totals.count} 笔
                </span>
              ) : (
                monthKey !== getMonthKey(todayYMD) && (
                  <button
                    type="button"
                    onClick={() => setMonthKey(getMonthKey(todayYMD))}
                    className="px-2.5 py-1 rounded-full text-[12px] font-medium bg-[#007AFF]/10 text-[#007AFF] active:scale-[0.96] transition-transform"
                  >
                    回本月
                  </button>
                )
              )}
            </div>

            {/* Income & Balance Row */}
            <div className="grid grid-cols-2 gap-4 mt-4 pt-3.5 border-t border-black/[0.05] dark:border-white/[0.07]">
              <div>
                <div className="text-[12px] text-[#8E8E93]">
                  {filtering ? '筛选总收入' : '本月收入'}
                </div>
                <div className="mt-0.5 text-[17px] font-semibold text-[#34C759]">
                  <AmountText cents={totals.incomeCents} />
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#8E8E93]">
                  {filtering ? '筛选结余' : '本月结余'}
                </div>
                <div className="mt-0.5 text-[17px] font-semibold text-[#1C1C1E] dark:text-[#F5F5F7]">
                  <AmountText
                    cents={totals.balanceCents}
                    prefix={totals.balanceCents < 0 ? '-' : ''}
                  />
                </div>
              </div>
            </div>

            {/* Soft Integrated Monthly Budget Progress Bar (hidden during cross-date filtering) */}
            {!filtering && (
              <div className="mt-4 pt-3.5 border-t border-black/[0.05] dark:border-white/[0.07]">
                {budgetStatus.level === 'unset' ? (
                  <button
                    type="button"
                    onClick={onOpenBudgetSettings}
                    className="w-full flex items-center justify-between text-[13px] text-[#8E8E93] active:opacity-70"
                  >
                    <span>设置月度预算，掌握每日消费节奏</span>
                    <span className="text-[#007AFF] font-medium">去设置</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenBudgetSettings}
                    className="w-full text-left active:opacity-80"
                  >
                    <div className="flex items-center justify-between text-[12.5px] mb-2">
                      <span className="text-[#8E8E93] tabular-nums">
                        {budgetStatus.remainingCents >= 0 ? (
                          <>
                            本月剩余预算{' '}
                            <span className="font-semibold text-[#1C1C1E] dark:text-white">
                              ¥{formatCents(budgetStatus.remainingCents)}
                            </span>
                          </>
                        ) : (
                          <span className="font-semibold text-[#FF3B30]">
                            已超支 ¥{formatCents(Math.abs(budgetStatus.remainingCents))}
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          budgetStatus.level === 'exceeded'
                            ? 'text-[#FF3B30]'
                            : budgetStatus.level === 'warning'
                              ? 'text-[#FF9F0A]'
                              : 'text-[#8E8E93]'
                        }`}
                      >
                        {Math.round(budgetStatus.percentUsed)}%
                      </span>
                    </div>

                    <div className="h-[6px] w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${budgetBarColor}`}
                        style={{ width: `${Math.min(100, Math.max(0, budgetStatus.percentUsed))}%` }}
                      />
                    </div>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Daily Grouped Feed */}
          {dailyGroups.length === 0 ? (
            <div className="ios-card px-6 py-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mb-3">
                <Plus size={22} strokeWidth={2} />
              </div>
              <div className="text-[15.5px] font-semibold text-[#1C1C1E] dark:text-white">
                {filtering ? '没有符合条件的账单' : '本月还没有记账记录'}
              </div>
              <p className="text-[13px] text-[#8E8E93] mt-1">
                {filtering
                  ? '试试调整筛选条件或清空关键词'
                  : '点底部「记一笔」，3 秒轻松记录今日收支或补记历史账单'}
              </p>
              {!filtering && (
                <button
                  type="button"
                  onClick={() => onOpenQuickEntry()}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#007AFF] text-white text-[13.5px] font-semibold active:scale-[0.96] transition-transform"
                >
                  <Plus size={15} strokeWidth={2.4} />
                  记一笔
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {dailyGroups.map((group) => {
                const header = formatDateGroupHeader(group.date, todayYMD);
                return (
                  <section key={group.date} className="space-y-1.5">
                    {/* Group Header with Subtle Backdate Action on Historical Dates */}
                    <div className="flex items-center justify-between px-1.5">
                      <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#8E8E93]">
                        <span className="text-[#3A3A3C] dark:text-[#D1D1D6] font-semibold">
                          {header.primary}
                        </span>
                        <span>·</span>
                        <span>{header.tag}</span>
                      </div>

                      <div className="flex items-center gap-2.5 text-[12px] tabular-nums text-[#8E8E93]">
                        {group.incomeCents > 0 && (
                          <span>收 ¥{formatCents(group.incomeCents, { trimZeros: true })}</span>
                        )}
                        {group.expenseCents > 0 && (
                          <span>支 ¥{formatCents(group.expenseCents, { trimZeros: true })}</span>
                        )}
                        {/* Restrained backdate entry on historical dates */}
                        {!header.isToday && group.date <= todayYMD && (
                          <button
                            type="button"
                            onClick={() => onOpenQuickEntry({ initialDate: group.date })}
                            aria-label={`补记 ${header.primary}`}
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.08] text-[#007AFF] text-[11.5px] font-medium active:scale-[0.94] transition-transform"
                          >
                            <Plus size={11.5} strokeWidth={2.5} />
                            补记
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Grouped Inset Card List */}
                    <div className="ios-group overflow-hidden">
                      {group.items.map((tx, idx) => {
                        const catInfo = resolveCategoryInfo(tx, categoryMap);
                        const subtitle = tx.note || tx.merchant || '';
                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05] transition-colors relative"
                          >
                            {/* Inset iOS Separator */}
                            {idx > 0 && (
                              <span
                                aria-hidden="true"
                                className="absolute top-0 left-[68px] right-4 h-[0.5px] bg-black/[0.06] dark:bg-white/[0.07]"
                              />
                            )}

                            <CategoryIcon
                              icon={catInfo.icon}
                              color={catInfo.color}
                              size="md"
                            />

                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-[15.5px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] truncate">
                                  {catInfo.name}
                                </span>
                                <span className="text-[11.5px] tabular-nums text-[#AEAEB2] dark:text-[#636366] shrink-0">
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
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <FilterSheet
        open={filterSheetOpen}
        filter={filter}
        onApply={setFilter}
        onClose={() => setFilterSheetOpen(false)}
      />

      <TransactionDetailSheet
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onEdit={(tx) => onOpenQuickEntry({ editing: tx })}
        onDelete={(tx) => deleteTransaction(tx.id)}
      />
    </div>
  );
};
