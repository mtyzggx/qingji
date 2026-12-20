import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildCategoryStats,
  buildMonthlyTrend,
  buildYearlyTrend,
  computeCategoryBudgetStatuses,
  computeMonthlyBudgetStatus,
  sortTransactionsChronologically,
  type CategoryStatItem,
} from '../../services/analytics';
import type { Transaction, TransactionType } from '../../types/models';
import {
  formatDateGroupHeader,
  formatMonthTitle,
  getMonthKey,
  getTodayYMD,
  parseMonthKey,
  shiftMonthKey,
} from '../../utils/date';
import { formatCents } from '../../utils/money';
import { AmountText } from '../common/AmountText';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';
import { TransactionDetailSheet } from '../ledger/TransactionDetailSheet';
import { DonutChart } from './DonutChart';
import { TrendChart } from './TrendChart';

interface StatsViewProps {
  onOpenBudgetSettings: () => void;
  onOpenQuickEntry: (options?: { initialDate?: string; editing?: Transaction | null }) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  onOpenBudgetSettings,
  onOpenQuickEntry,
}) => {
  const { activeTransactions, categoryMap, data, deleteTransaction } = useApp();

  const todayYMD = getTodayYMD();
  const [periodMode, setPeriodMode] = useState<'monthly' | 'yearly'>('monthly');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey(todayYMD));
  const [year, setYear] = useState<number>(() => parseMonthKey(getMonthKey(todayYMD)).year);
  const [focusedCatId, setFocusedCatId] = useState<string | null>(null);
  const [drilldownCat, setDrilldownCat] = useState<CategoryStatItem | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const periodTransactions = useMemo(() => {
    const prefix = periodMode === 'monthly' ? monthKey : `${year}-`;
    return activeTransactions.filter((t) => t.date.startsWith(prefix));
  }, [activeTransactions, periodMode, monthKey, year]);

  const { totalCents, items: categoryStats } = useMemo(
    () => buildCategoryStats(periodTransactions, txType, categoryMap),
    [periodTransactions, txType, categoryMap]
  );

  const trendPoints = useMemo(
    () =>
      periodMode === 'monthly'
        ? buildMonthlyTrend(periodTransactions, monthKey, txType)
        : buildYearlyTrend(periodTransactions, year, txType),
    [periodTransactions, periodMode, monthKey, year, txType]
  );

  const monthlyExpenseTotal = useMemo(() => {
    if (periodMode !== 'monthly') return 0;
    return periodTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amountCents, 0);
  }, [periodTransactions, periodMode]);

  const budgetStatus = useMemo(
    () =>
      computeMonthlyBudgetStatus(
        monthKey,
        monthlyExpenseTotal,
        data.budgets.monthlyTotalCents,
        todayYMD
      ),
    [monthKey, monthlyExpenseTotal, data.budgets.monthlyTotalCents, todayYMD]
  );

  const categoryBudgets = useMemo(
    () =>
      periodMode === 'monthly'
        ? computeCategoryBudgetStatuses(periodTransactions, data.budgets, categoryMap)
        : [],
    [periodMode, periodTransactions, data.budgets, categoryMap]
  );

  const drilldownTransactions = useMemo(() => {
    if (!drilldownCat) return [];
    return sortTransactionsChronologically(
      periodTransactions.filter(
        (t) => t.type === txType && t.categoryId === drilldownCat.categoryId
      )
    );
  }, [drilldownCat, periodTransactions, txType]);

  const accentColor = txType === 'income' ? '#34C759' : '#007AFF';

  const getBudgetBarColor = (level: 'unset' | 'normal' | 'warning' | 'exceeded') => {
    if (level === 'exceeded') return 'bg-[#FF3B30]';
    if (level === 'warning') return 'bg-[#FF9F0A]';
    return 'bg-[#007AFF]';
  };

  return (
    <div className="flex flex-col h-full">
      {/* Fixed Frosted Top Header */}
      <header
        className="ios-header-glass shrink-0 z-20 px-4"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="h-[52px] flex items-center justify-between gap-2 max-w-[540px] mx-auto">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setFocusedCatId(null);
                if (periodMode === 'monthly') setMonthKey((m) => shiftMonthKey(m, -1));
                else setYear((y) => y - 1);
              }}
              aria-label="上一周期"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronLeft size={20} strokeWidth={2} />
            </button>
            <span className="px-1 text-[17.5px] font-bold tabular-nums text-[#1C1C1E] dark:text-white">
              {periodMode === 'monthly' ? formatMonthTitle(monthKey) : `${year}年`}
            </span>
            <button
              type="button"
              onClick={() => {
                setFocusedCatId(null);
                if (periodMode === 'monthly') setMonthKey((m) => shiftMonthKey(m, 1));
                else setYear((y) => y + 1);
              }}
              aria-label="下一周期"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
            >
              <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>

          <SegmentedControl
            size="sm"
            value={periodMode}
            onChange={(next) => {
              setPeriodMode(next);
              setFocusedCatId(null);
            }}
            options={[
              { value: 'monthly', label: '月度' },
              { value: 'yearly', label: '年度' },
            ]}
            className="w-[126px]"
          />
        </div>
      </header>

      <main className="flex-1 ios-scroll">
        <div className="max-w-[540px] mx-auto px-4 pt-3.5 pb-28 space-y-4">
          {/* Expense / Income Segmented Switcher */}
          <SegmentedControl
            value={txType}
            onChange={(next) => {
              setTxType(next);
              setFocusedCatId(null);
            }}
            options={[
              { value: 'expense', label: '支出分析' },
              { value: 'income', label: '收入分析' },
            ]}
            className="w-full"
          />

          {/* Monthly Budget Overview Card (Monthly Expense View) */}
          {periodMode === 'monthly' && txType === 'expense' && (
            <section className="ios-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#1C1C1E] dark:text-white">
                    月度预算执行
                  </h3>
                  <p className="text-[12px] text-[#8E8E93] mt-0.5">
                    {budgetStatus.level === 'unset'
                      ? '设置总预算与分类预算，实时计算日均可用'
                      : `月预算 ¥${formatCents(budgetStatus.budgetCents, { trimZeros: true })}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenBudgetSettings}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12.5px] font-semibold text-[#007AFF] active:scale-[0.96] transition-transform"
                >
                  <SlidersHorizontal size={13} strokeWidth={2.2} />
                  管理预算
                </button>
              </div>

              {budgetStatus.level !== 'unset' && (
                <>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <div className="text-[11.5px] text-[#8E8E93]">已用金额</div>
                      <div className="text-[16px] font-bold tabular-nums text-[#1C1C1E] dark:text-white mt-0.5">
                        ¥{formatCents(budgetStatus.spentCents, { trimZeros: true })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11.5px] text-[#8E8E93]">
                        {budgetStatus.remainingCents >= 0 ? '剩余额度' : '超支额度'}
                      </div>
                      <div
                        className={`text-[16px] font-bold tabular-nums mt-0.5 ${
                          budgetStatus.remainingCents < 0
                            ? 'text-[#FF3B30]'
                            : 'text-[#34C759]'
                        }`}
                      >
                        ¥{formatCents(Math.abs(budgetStatus.remainingCents), { trimZeros: true })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11.5px] text-[#8E8E93]">
                        {budgetStatus.remainingDays
                          ? `剩${budgetStatus.remainingDays}天日均`
                          : '使用比例'}
                      </div>
                      <div className="text-[16px] font-bold tabular-nums text-[#1C1C1E] dark:text-white mt-0.5">
                        {budgetStatus.dailyAvailableCents !== null
                          ? `¥${formatCents(budgetStatus.dailyAvailableCents, { trimZeros: true })}`
                          : `${Math.round(budgetStatus.percentUsed)}%`}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="h-[7px] w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getBudgetBarColor(
                          budgetStatus.level
                        )}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, budgetStatus.percentUsed))}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11.5px] text-[#8E8E93] tabular-nums mt-1.5">
                      <span>已使用 {budgetStatus.percentUsed.toFixed(1)}%</span>
                      <span>
                        {budgetStatus.level === 'exceeded'
                          ? '已超出本月预算'
                          : budgetStatus.level === 'warning'
                            ? '已用超过 80%，注意节奏'
                            : '消费节奏良好'}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* Category Sub-budgets */}
              {categoryBudgets.length > 0 && (
                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] space-y-3">
                  <div className="text-[12.5px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
                    分类子预算
                  </div>
                  {categoryBudgets.map((cb) => (
                    <div key={cb.categoryId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <div className="flex items-center gap-2">
                          <CategoryIcon icon={cb.icon} color={cb.color} size="xs" />
                          <span className="font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                            {cb.name}
                          </span>
                        </div>
                        <div className="tabular-nums text-[12px] text-[#8E8E93]">
                          <span
                            className={`font-semibold ${
                              cb.level === 'exceeded'
                                ? 'text-[#FF3B30]'
                                : cb.level === 'warning'
                                  ? 'text-[#FF9F0A]'
                                  : 'text-[#1C1C1E] dark:text-white'
                            }`}
                          >
                            ¥{formatCents(cb.spentCents, { trimZeros: true })}
                          </span>{' '}
                          / ¥{formatCents(cb.budgetCents, { trimZeros: true })}
                        </div>
                      </div>
                      <div className="h-[5px] rounded-full bg-black/[0.05] dark:bg-white/[0.09] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getBudgetBarColor(cb.level)}`}
                          style={{ width: `${Math.min(100, cb.percentUsed)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Category Donut Breakdown Card */}
          <section className="ios-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E] dark:text-white">
                分类占比
              </h3>
              <span className="text-[12px] text-[#8E8E93]">点击圆环查看单项</span>
            </div>

            {categoryStats.length === 0 ? (
              <div className="py-10 text-center text-[13.5px] text-[#8E8E93]">
                当前周期暂无{txType === 'expense' ? '支出' : '收入'}数据
              </div>
            ) : (
              <DonutChart
                items={categoryStats}
                totalCents={totalCents}
                selectedCategoryId={focusedCatId}
                onSelectCategory={setFocusedCatId}
                centerLabel={txType === 'expense' ? '总支出' : '总收入'}
              />
            )}
          </section>

          {/* Trend Chart Card */}
          <section className="ios-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15px] font-semibold text-[#1C1C1E] dark:text-white">
                {periodMode === 'monthly' ? '每日趋势' : '月度趋势（1–12月）'}
              </h3>
              <span className="text-[12px] text-[#8E8E93]">点击图表查看数值</span>
            </div>
            <TrendChart points={trendPoints} mode={periodMode} accentColor={accentColor} />
          </section>

          {/* Category Ranking Card with Drill-Down */}
          {categoryStats.length > 0 && (
            <section className="ios-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-[#1C1C1E] dark:text-white">
                  分类排行
                </h3>
                <span className="text-[12px] text-[#8E8E93]">点击分类查看明细</span>
              </div>

              <div className="space-y-3">
                {categoryStats.map((item) => (
                  <button
                    key={item.categoryId}
                    type="button"
                    onClick={() => setDrilldownCat(item)}
                    className="w-full text-left flex items-center gap-3 py-1 active:opacity-70 transition-opacity"
                  >
                    <CategoryIcon icon={item.icon} color={item.color} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="text-[14.5px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] truncate">
                            {item.name}
                          </span>
                          <span className="text-[11.5px] text-[#8E8E93] tabular-nums shrink-0">
                            {item.count}笔 · {item.percentage.toFixed(1)}%
                          </span>
                        </div>
                        <span className="text-[15px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white shrink-0">
                          ¥{formatCents(item.amountCents)}
                        </span>
                      </div>

                      <div className="mt-1.5 h-[5px] w-full rounded-full bg-black/[0.05] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(2, item.percentage)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Category Drill-Down Sheet */}
      <BottomSheet
        open={Boolean(drilldownCat)}
        onClose={() => setDrilldownCat(null)}
        title={drilldownCat ? `${drilldownCat.name}明细` : ''}
        subtitle={
          drilldownCat
            ? `${periodMode === 'monthly' ? formatMonthTitle(monthKey) : `${year}年`} · 共 ${
                drilldownCat.count
              } 笔 · ¥${formatCents(drilldownCat.amountCents)}`
            : ''
        }
      >
        <div className="flex-1 ios-scroll px-4 py-3.5">
          <div className="ios-group overflow-hidden">
            {drilldownTransactions.map((tx, idx) => {
              const hdr = formatDateGroupHeader(tx.date, todayYMD);
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05] relative"
                >
                  {idx > 0 && (
                    <span className="absolute top-0 left-4 right-4 h-[0.5px] bg-black/[0.06] dark:bg-white/[0.07]" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-medium text-[#1C1C1E] dark:text-white truncate">
                      {tx.note || tx.merchant || drilldownCat?.name}
                    </div>
                    <div className="text-[12px] text-[#8E8E93] tabular-nums mt-0.5">
                      {hdr.primary} {tx.time}
                    </div>
                  </div>
                  <div
                    className={`text-[15.5px] font-semibold shrink-0 ${
                      tx.type === 'income'
                        ? 'text-[#34C759]'
                        : 'text-[#1C1C1E] dark:text-white'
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
        </div>
      </BottomSheet>

      <TransactionDetailSheet
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onEdit={(tx) => {
          setDrilldownCat(null);
          onOpenQuickEntry({ editing: tx });
        }}
        onDelete={(tx) => deleteTransaction(tx.id)}
      />
    </div>
  );
};
