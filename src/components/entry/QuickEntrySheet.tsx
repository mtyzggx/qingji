import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Delete, PenLine, RotateCcw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Transaction, TransactionType } from '../../types/models';
import {
  addDaysYMD,
  formatShortDateTimeCapsule,
  getCurrentHM,
  getTodayYMD,
  parseYMD,
} from '../../utils/date';
import {
  centsToEditableString,
  evaluateExpressionToCents,
  formatCents,
  hasPendingExpression,
} from '../../utils/money';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';
import { DateTimePickerPopover } from './DateTimePickerPopover';

interface QuickEntrySheetProps {
  open: boolean;
  onClose: () => void;
  /** Pre-fill date when triggered from Calendar "补记这天" or Ledger group header */
  initialDate?: string;
  /** Pre-fill when editing an existing transaction */
  editingTransaction?: Transaction | null;
}

export const QuickEntrySheet: React.FC<QuickEntrySheetProps> = ({
  open,
  onClose,
  initialDate,
  editingTransaction,
}) => {
  const { activeCategories, addTransaction, updateTransaction, showToast } = useApp();

  const todayYMD = getTodayYMD();
  const yesterdayYMD = useMemo(() => addDaysYMD(todayYMD, -1), [todayYMD]);
  const dayBeforeYMD = useMemo(() => addDaysYMD(todayYMD, -2), [todayYMD]);

  const [type, setType] = useState<TransactionType>('expense');
  const [categoryId, setCategoryId] = useState<string>('');
  const [expression, setExpression] = useState<string>('0');
  const [note, setNote] = useState<string>('');
  const [dateYMD, setDateYMD] = useState<string>(todayYMD);
  const [timeHM, setTimeHM] = useState<string>(getCurrentHM());
  const [datePickerOpen, setDatePickerOpen] = useState<boolean>(false);
  const [noteFocused, setNoteFocused] = useState<boolean>(false);

  const noteInputRef = useRef<HTMLInputElement>(null);

  const categoriesForType = useMemo(
    () => activeCategories.filter((c) => c.type === type),
    [activeCategories, type]
  );

  // Initialize state cleanly every time sheet opens
  useEffect(() => {
    if (!open) {
      setDatePickerOpen(false);
      setNoteFocused(false);
      return;
    }

    const nowDate = getTodayYMD();
    const nowTime = getCurrentHM();

    if (editingTransaction) {
      setType(editingTransaction.type);
      setCategoryId(editingTransaction.categoryId);
      setExpression(centsToEditableString(editingTransaction.amountCents));
      setNote(editingTransaction.note || '');
      setDateYMD(editingTransaction.date);
      setTimeHM(editingTransaction.time || '12:00');
    } else {
      const nextType: TransactionType = 'expense';
      setType(nextType);
      const defaultCat = activeCategories.find((c) => c.type === nextType);
      setCategoryId(defaultCat?.id || '');
      setExpression('0');
      setNote('');
      setDateYMD(initialDate && initialDate <= nowDate ? initialDate : nowDate);
      setTimeHM(nowTime);
    }
  }, [open, editingTransaction, initialDate, activeCategories]);

  // Keep category valid when switching expense <-> income
  useEffect(() => {
    if (!open) return;
    const valid = categoriesForType.some((c) => c.id === categoryId);
    if (!valid && categoriesForType.length > 0) {
      setCategoryId(categoriesForType[0].id);
    }
  }, [type, categoriesForType, categoryId, open]);

  const isBackdating = dateYMD !== todayYMD;
  const isPendingMath = hasPendingExpression(expression);
  const liveCents = useMemo(() => evaluateExpressionToCents(expression), [expression]);

  const backdateBannerLabel = useMemo(() => {
    if (!isBackdating) return '';
    if (dateYMD === yesterdayYMD) return '正在补记 · 昨天';
    if (dateYMD === dayBeforeYMD) return '正在补记 · 前天';
    const p = parseYMD(dateYMD);
    const todayYear = parseYMD(todayYMD).year;
    return p.year === todayYear
      ? `正在补记 · ${p.month}月${p.day}日`
      : `正在补记 · ${p.year}年${p.month}月${p.day}日`;
  }, [isBackdating, dateYMD, yesterdayYMD, dayBeforeYMD, todayYMD]);

  // Calculator key handler
  const pressKey = (key: string) => {
    if (noteFocused) {
      noteInputRef.current?.blur();
    }

    if (key === 'clear') {
      setExpression('0');
      return;
    }

    if (key === 'backspace') {
      setExpression((prev) => {
        if (prev.length <= 1) return '0';
        return prev.slice(0, -1);
      });
      return;
    }

    if (key === '+' || key === '-') {
      setExpression((prev) => {
        if (prev === '0' || prev === '') return '0';
        const last = prev.slice(-1);
        if (last === '+' || last === '-') {
          return prev.slice(0, -1) + key;
        }
        if (last === '.') {
          return prev.slice(0, -1) + key;
        }
        return prev + key;
      });
      return;
    }

    if (key === '.') {
      setExpression((prev) => {
        const lastSegment = prev.split(/[+-]/).pop() || '';
        if (lastSegment.includes('.')) return prev;
        if (lastSegment === '') return prev + '0.';
        return prev + '.';
      });
      return;
    }

    // Digit 0-9
    setExpression((prev) => {
      if (prev === '0') return key;
      const lastSegment = prev.split(/[+-]/).pop() || '';
      // Limit decimal precision to 2 digits
      if (lastSegment.includes('.')) {
        const decimals = lastSegment.split('.')[1] || '';
        if (decimals.length >= 2) return prev;
      } else if (lastSegment.length >= 8) {
        return prev;
      }
      if (lastSegment === '0' && key === '0') return prev;
      if (lastSegment === '0' && key !== '0') {
        return prev.slice(0, -1) + key;
      }
      return prev + key;
    });
  };

  const handleSave = (keepOpen: boolean = false) => {
    if (isPendingMath) {
      const computed = evaluateExpressionToCents(expression);
      setExpression(centsToEditableString(computed));
      return;
    }

    const amountCents = evaluateExpressionToCents(expression);
    if (amountCents <= 0) {
      showToast('请输入有效金额');
      return;
    }

    const resolvedCatId = categoryId || categoriesForType[0]?.id;
    if (!resolvedCatId) {
      showToast('请先选择一个分类');
      return;
    }

    if (editingTransaction) {
      updateTransaction({
        id: editingTransaction.id,
        type,
        amountCents,
        categoryId: resolvedCatId,
        date: dateYMD,
        time: timeHM,
        note,
        merchant: editingTransaction.merchant,
      });
      showToast('已更新账单');
      onClose();
      return;
    }

    addTransaction({
      type,
      amountCents,
      categoryId: resolvedCatId,
      date: dateYMD,
      time: timeHM,
      note,
    });

    if (keepOpen) {
      setExpression('0');
      setNote('');
      showToast(isBackdating ? `已补记至 ${dateYMD}，继续记下一笔` : '已保存，继续记下一笔');
    } else {
      showToast(isBackdating ? `已补记至 ${formatShortDateTimeCapsule(dateYMD, timeHM)}` : '记好啦');
      onClose();
    }
  };

  const isCustomDateActive =
    dateYMD !== todayYMD && dateYMD !== yesterdayYMD && dateYMD !== dayBeforeYMD;

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        hideHeader
        maxHeightClass="max-h-[93dvh]"
        zIndexClass="z-50"
      >
        <div className="flex flex-col h-full bg-[#F2F2F7] dark:bg-[#1C1C1E]">
          {/* Top Bar: Segmented Expense / Income + Close */}
          <div className="flex items-center justify-between px-4 pt-1 pb-2.5 shrink-0">
            <div className="w-9">
              {!editingTransaction && (
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={isPendingMath || liveCents <= 0}
                  title="保存并再记一笔"
                  className={`h-8 px-2 rounded-full text-[12px] font-medium whitespace-nowrap transition-opacity ${
                    !isPendingMath && liveCents > 0
                      ? 'text-[#007AFF] active:opacity-60'
                      : 'text-[#AEAEB2] dark:text-[#48484A] opacity-60'
                  }`}
                >
                  连记
                </button>
              )}
            </div>

            <SegmentedControl
              size="sm"
              value={type}
              onChange={(next) => setType(next)}
              options={[
                { value: 'expense', label: '支出' },
                { value: 'income', label: '收入' },
              ]}
              className="w-[164px]"
            />

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭记账面板"
              className="w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/[0.1] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:scale-[0.93] transition-transform"
            >
              <X size={16} strokeWidth={2.2} />
            </button>
          </div>

          {/* Amount Display Bar */}
          <div className="px-4 pb-2.5 shrink-0">
            <div className="flex items-end justify-between rounded-[18px] bg-white dark:bg-[#242426] px-4 py-3 shadow-card dark:shadow-none dark:ring-1 dark:ring-white/[0.06]">
              <div className="flex flex-col min-w-0 pr-3">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[12px] font-medium ${
                      type === 'expense'
                        ? 'text-[#8E8E93]'
                        : 'text-[#34C759]'
                    }`}
                  >
                    {editingTransaction
                      ? '编辑账单'
                      : type === 'expense'
                        ? '支出金额'
                        : '收入金额'}
                  </span>
                  {isBackdating && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#007AFF]/12 text-[#007AFF]">
                      {backdateBannerLabel}
                    </span>
                  )}
                </div>
                {isPendingMath && (
                  <div className="text-[12.5px] tabular-nums text-[#8E8E93] mt-1 truncate">
                    {expression} = ¥{formatCents(liveCents)}
                  </div>
                )}
              </div>

              <div
                className={`text-right tabular-nums font-bold tracking-tight leading-none truncate ${
                  type === 'income'
                    ? 'text-[#34C759]'
                    : 'text-[#1C1C1E] dark:text-white'
                } ${expression.length > 10 ? 'text-[24px]' : 'text-[30px]'}`}
              >
                <span className="text-[0.65em] font-semibold opacity-70 mr-0.5">¥</span>
                {expression}
              </div>
            </div>
          </div>

          {/* Category Grid */}
          <div className="flex-1 min-h-[120px] max-h-[240px] ios-scroll px-4 pb-2">
            <div className="grid grid-cols-5 gap-y-2.5 gap-x-1.5 py-1">
              {categoriesForType.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className="flex flex-col items-center justify-center gap-1.5 py-1 rounded-[14px] active:scale-[0.94] transition-transform"
                  >
                    <CategoryIcon
                      icon={cat.icon}
                      color={cat.color}
                      size="md"
                      active={selected}
                      className={selected ? 'shadow-sm ring-2 ring-offset-2 ring-offset-[#F2F2F7] dark:ring-offset-[#1C1C1E] ring-[#007AFF]/35' : ''}
                    />
                    <span
                      className={`text-[11.5px] leading-tight truncate max-w-full px-0.5 ${
                        selected
                          ? 'font-semibold text-[#1C1C1E] dark:text-white'
                          : 'font-normal text-[#636366] dark:text-[#AEAEB2]'
                      }`}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note Input + Quick Backdate Capsules + Built-in Calculator Keypad */}
          <div className="shrink-0 bg-white dark:bg-[#161618] border-t border-black/[0.06] dark:border-white/[0.08] px-3 pt-2.5 pb-2.5">
            {/* Compact Note Bar */}
            <div className="flex items-center gap-2 px-3 h-10 rounded-[12px] bg-[#F2F2F7] dark:bg-[#242426] mb-2">
              <PenLine size={15} className="text-[#8E8E93] shrink-0" strokeWidth={1.9} />
              <input
                ref={noteInputRef}
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onFocus={() => setNoteFocused(true)}
                onBlur={() => setNoteFocused(false)}
                placeholder="添加备注（如：午饭、打车、咖啡）"
                maxLength={80}
                className="flex-1 bg-transparent text-[16px] text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] dark:placeholder:text-[#636366] focus:outline-none"
              />
              {note && (
                <button
                  type="button"
                  onClick={() => setNote('')}
                  aria-label="清空备注"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#8E8E93] active:opacity-60"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Quick Backdate Capsule Row (Directly above Keypad) */}
            <div className="flex items-center gap-1.5 mb-2.5 overflow-x-auto no-scrollbar">
              {[
                { label: '今天', ymd: todayYMD },
                { label: '昨天', ymd: yesterdayYMD },
                { label: '前天', ymd: dayBeforeYMD },
              ].map((pill) => {
                const active = dateYMD === pill.ymd;
                const isNonTodayActive = active && pill.ymd !== todayYMD;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => setDateYMD(pill.ymd)}
                    className={`h-8 px-3 rounded-full text-[12.5px] font-medium whitespace-nowrap transition-all active:scale-[0.95] ${
                      isNonTodayActive
                        ? 'bg-[#007AFF] text-white shadow-sm'
                        : active
                          ? 'bg-[#1C1C1E] dark:bg-white text-white dark:text-[#1C1C1E]'
                          : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#3A3A3C] dark:text-[#D1D1D6]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}

              {/* Date-Time Picker Trigger Pill */}
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className={`ml-auto h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums whitespace-nowrap transition-all active:scale-[0.95] ${
                  isCustomDateActive
                    ? 'bg-[#007AFF] text-white shadow-sm'
                    : isBackdating
                      ? 'bg-[#007AFF]/12 text-[#007AFF] ring-1 ring-[#007AFF]/25'
                      : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#3A3A3C] dark:text-[#E5E5EA]'
                }`}
              >
                <CalendarClock size={14} strokeWidth={2} />
                <span>{formatShortDateTimeCapsule(dateYMD, timeHM)}</span>
              </button>
            </div>

            {/* Built-in Calculator Keypad (hidden only when typing note if desired? No—keep accessible or compact so user can tap immediately) */}
            <div className="grid grid-cols-4 gap-2">
              {/* Row 1 */}
              {['7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => pressKey(digit)}
                  className="h-[50px] rounded-[14px] bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[21px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white active:scale-[0.95] active:bg-[#E5E5EA] dark:active:bg-[#3A3A3C] transition-transform"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => pressKey('backspace')}
                aria-label="退格"
                className="h-[50px] rounded-[14px] bg-[#EAEAEF] dark:bg-[#252528] flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:scale-[0.95] transition-transform"
              >
                <Delete size={20} strokeWidth={1.9} />
              </button>

              {/* Row 2 */}
              {['4', '5', '6'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => pressKey(digit)}
                  className="h-[50px] rounded-[14px] bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[21px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white active:scale-[0.95] active:bg-[#E5E5EA] dark:active:bg-[#3A3A3C] transition-transform"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => pressKey('+')}
                aria-label="加"
                className="h-[50px] rounded-[14px] bg-[#EAEAEF] dark:bg-[#252528] text-[22px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] active:scale-[0.95] transition-transform"
              >
                +
              </button>

              {/* Row 3 */}
              {['1', '2', '3'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => pressKey(digit)}
                  className="h-[50px] rounded-[14px] bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[21px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white active:scale-[0.95] active:bg-[#E5E5EA] dark:active:bg-[#3A3A3C] transition-transform"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => pressKey('-')}
                aria-label="减"
                className="h-[50px] rounded-[14px] bg-[#EAEAEF] dark:bg-[#252528] text-[22px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] active:scale-[0.95] transition-transform"
              >
                −
              </button>

              {/* Row 4 */}
              <button
                type="button"
                onClick={() => pressKey('clear')}
                className="h-[50px] rounded-[14px] bg-[#EAEAEF] dark:bg-[#252528] text-[14px] font-medium text-[#636366] dark:text-[#AEAEB2] flex items-center justify-center gap-1 active:scale-[0.95] transition-transform"
              >
                <RotateCcw size={14} strokeWidth={2} />
                <span>清空</span>
              </button>
              <button
                type="button"
                onClick={() => pressKey('0')}
                className="h-[50px] rounded-[14px] bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[21px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white active:scale-[0.95] active:bg-[#E5E5EA] dark:active:bg-[#3A3A3C] transition-transform"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => pressKey('.')}
                className="h-[50px] rounded-[14px] bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[22px] font-bold text-[#1C1C1E] dark:text-white active:scale-[0.95] active:bg-[#E5E5EA] dark:active:bg-[#3A3A3C] transition-transform"
              >
                .
              </button>
              <button
                type="button"
                onClick={() => handleSave(false)}
                className={`h-[50px] rounded-[14px] text-[16px] font-semibold text-white active:scale-[0.95] transition-all shadow-sm ${
                  isPendingMath
                    ? 'bg-[#1C1C1E] dark:bg-[#3A3A3C]'
                    : type === 'income'
                      ? 'bg-[#34C759]'
                      : 'bg-[#007AFF]'
                }`}
              >
                {isPendingMath ? '=' : editingTransaction ? '更新' : '保存'}
              </button>
            </div>
          </div>
        </div>
      </BottomSheet>

      <DateTimePickerPopover
        open={datePickerOpen}
        dateYMD={dateYMD}
        timeHM={timeHM}
        onChangeDate={setDateYMD}
        onChangeTime={setTimeHM}
        onClose={() => setDatePickerOpen(false)}
      />
    </>
  );
};
