import React, { useState } from 'react';
import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getNextOccurrenceDate } from '../../services/recurringEngine';
import type {
  RecurringFrequency,
  RecurringRule,
  TransactionType,
} from '../../types/models';
import { getTodayYMD } from '../../utils/date';
import { centsToEditableString, formatCents, parseYuanToCents } from '../../utils/money';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';

const WEEKDAY_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
];

interface RecurringManagerSheetProps {
  open: boolean;
  onClose: () => void;
}

export const RecurringManagerSheet: React.FC<RecurringManagerSheetProps> = ({ open, onClose }) => {
  const {
    data,
    activeCategories,
    categoryMap,
    addRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    showToast,
  } = useApp();

  const rules = data.recurringRules.filter((r) => !r.deletedAt);

  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [amountYuan, setAmountYuan] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState<number>(1);
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [monthOfYear, setMonthOfYear] = useState<number>(1);
  const [startDate, setStartDate] = useState<string>(getTodayYMD());
  const [time, setTime] = useState<string>('09:00');
  const [note, setNote] = useState('');

  const typeCategories = activeCategories.filter((c) => c.type === type);

  const openNew = () => {
    const today = getTodayYMD();
    const defaultCat = activeCategories.find((c) => c.type === 'expense');
    setEditing('new');
    setName('');
    setType('expense');
    setAmountYuan('');
    setCategoryId(defaultCat?.id || '');
    setFrequency('monthly');
    setDayOfMonth(parseInt(today.slice(8, 10), 10) || 1);
    setDayOfWeek(1);
    setMonthOfYear(parseInt(today.slice(5, 7), 10) || 1);
    setStartDate(today);
    setTime('09:00');
    setNote('');
  };

  const openEdit = (rule: RecurringRule) => {
    setEditing(rule);
    setName(rule.name);
    setType(rule.type);
    setAmountYuan(centsToEditableString(rule.amountCents));
    setCategoryId(rule.categoryId);
    setFrequency(rule.frequency);
    setDayOfMonth(rule.dayOfMonth ?? 1);
    setDayOfWeek(rule.dayOfWeek ?? 1);
    setMonthOfYear(rule.monthOfYear ?? 1);
    setStartDate(rule.startDate);
    setTime(rule.time || '09:00');
    setNote(rule.note || '');
  };

  const handleSave = () => {
    const cents = parseYuanToCents(amountYuan);
    if (!name.trim()) {
      showToast('请输入项目名称（如：房租、iCloud 订阅）');
      return;
    }
    if (cents <= 0) {
      showToast('请输入有效金额');
      return;
    }
    const resolvedCat =
      typeCategories.find((c) => c.id === categoryId)?.id || typeCategories[0]?.id;
    if (!resolvedCat) return;

    const payload = {
      name: name.trim(),
      type,
      amountCents: cents,
      categoryId: resolvedCat,
      note: note.trim(),
      frequency,
      dayOfMonth: frequency === 'monthly' || frequency === 'yearly' ? dayOfMonth : undefined,
      dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
      monthOfYear: frequency === 'yearly' ? monthOfYear : undefined,
      time: time || '09:00',
      startDate,
      paused: editing && editing !== 'new' ? editing.paused : false,
    };

    if (editing === 'new') {
      addRecurringRule(payload);
    } else if (editing) {
      updateRecurringRule(editing.id, payload);
      showToast('周期固定账单已更新');
    }
    setEditing(null);
  };

  const describeSchedule = (rule: RecurringRule): string => {
    if (rule.frequency === 'monthly') return `每月 ${rule.dayOfMonth ?? 1} 日`;
    if (rule.frequency === 'yearly')
      return `每年 ${rule.monthOfYear ?? 1}月${rule.dayOfMonth ?? 1}日`;
    const wd = WEEKDAY_OPTIONS.find((w) => w.value === rule.dayOfWeek)?.label || '周一';
    return `每${wd}`;
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        setEditing(null);
        onClose();
      }}
      title={editing === 'new' ? '新增周期账单' : editing ? '编辑周期账单' : '周期固定账单'}
      subtitle={editing ? undefined : '幂等入账，自动处理月末 28/29/30/31 日边界'}
      headerLeft={
        editing ? (
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="text-[14px] font-medium text-[#007AFF]"
          >
            返回
          </button>
        ) : undefined
      }
    >
      {editing ? (
        <div className="flex-1 ios-scroll px-4 py-4 space-y-4">
          <div className="ios-card p-4 space-y-3">
            <SegmentedControl
              value={type}
              onChange={(next) => {
                setType(next);
                const first = activeCategories.find((c) => c.type === next);
                if (first) setCategoryId(first.id);
              }}
              options={[
                { value: 'expense', label: '固定支出' },
                { value: 'income', label: '固定收入' },
              ]}
              className="w-full"
            />

            <label className="block">
              <span className="text-[12.5px] font-medium text-[#8E8E93] mb-1 block">名称</span>
              <input
                type="text"
                placeholder="例如：房租、iCloud+、每月工资"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>

            <label className="block">
              <span className="text-[12.5px] font-medium text-[#8E8E93] mb-1 block">
                金额（元）
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={amountYuan}
                onChange={(e) => setAmountYuan(e.target.value.replace(/[^\d.]/g, ''))}
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[18px] font-bold tabular-nums text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>
          </div>

          {/* Schedule Config */}
          <div className="ios-card p-4 space-y-3">
            <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
              重复频率
            </div>
            <SegmentedControl
              size="sm"
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: 'monthly', label: '每月' },
                { value: 'weekly', label: '每周' },
                { value: 'yearly', label: '每年' },
              ]}
              className="w-full"
            />

            {frequency === 'monthly' && (
              <label className="block">
                <span className="text-[12px] text-[#8E8E93] mb-1 block">
                  每月入账日（1–31，小月自动对齐当月最后一天）
                </span>
                <select
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(parseInt(e.target.value, 10))}
                  className="w-full h-11 px-3 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] text-[#1C1C1E] dark:text-white"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      每月 {d} 日
                    </option>
                  ))}
                </select>
              </label>
            )}

            {frequency === 'weekly' && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDayOfWeek(opt.value)}
                    className={`px-3 py-1.5 rounded-full text-[13px] font-medium ${
                      dayOfWeek === opt.value
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#3A3A3C] dark:text-[#D1D1D6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {frequency === 'yearly' && (
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={monthOfYear}
                  onChange={(e) => setMonthOfYear(parseInt(e.target.value, 10))}
                  className="h-11 px-3 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] text-[#1C1C1E] dark:text-white"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m} 月
                    </option>
                  ))}
                </select>
                <select
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(parseInt(e.target.value, 10))}
                  className="h-11 px-3 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] text-[#1C1C1E] dark:text-white"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d} 日
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[12px] text-[#8E8E93] mb-1 block">生效开始日期</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] tabular-nums text-[#1C1C1E] dark:text-white"
                />
              </label>
              <label className="block">
                <span className="text-[12px] text-[#8E8E93] mb-1 block">入账时间</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] tabular-nums text-[#1C1C1E] dark:text-white"
                />
              </label>
            </div>
          </div>

          {/* Category Picker */}
          <div className="ios-card p-4 space-y-2.5">
            <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
              选择分类
            </div>
            <div className="flex flex-wrap gap-2">
              {typeCategories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-[13px] font-medium ${
                      selected
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-[#E5E5EA]'
                    }`}
                  >
                    <CategoryIcon icon={cat.icon} color={cat.color} size="xs" active={selected} />
                    {cat.name}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              placeholder="备注（可选）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none mt-2"
            />
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15.5px] active:scale-[0.98] transition-transform"
          >
            保存周期账单
          </button>
        </div>
      ) : (
        <div className="flex-1 ios-scroll px-4 py-4 space-y-3.5">
          <button
            type="button"
            onClick={openNew}
            className="w-full h-11 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[14.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <Plus size={16} strokeWidth={2.4} />
            新增周期固定账单
          </button>

          {rules.length === 0 ? (
            <div className="ios-card px-5 py-10 text-center">
              <div className="w-11 h-11 mx-auto rounded-full bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mb-2.5">
                <Repeat size={20} />
              </div>
              <div className="text-[14.5px] font-semibold text-[#1C1C1E] dark:text-white">
                暂无周期固定账单
              </div>
              <p className="text-[12.5px] text-[#8E8E93] mt-1">
                可将房租、会员订阅、固定薪资等加入周期账单，到期自动幂等入账、绝不重复
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rules.map((rule) => {
                const cat = categoryMap.get(rule.categoryId);
                const nextDate = getNextOccurrenceDate(rule);
                return (
                  <div
                    key={rule.id}
                    className={`ios-card p-4 space-y-2.5 ${rule.paused ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <CategoryIcon
                        icon={cat?.icon || 'more-horizontal'}
                        color={cat?.color || '#636366'}
                        size="md"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[15px] font-semibold text-[#1C1C1E] dark:text-white truncate">
                            {rule.name}
                          </span>
                          {rule.paused && (
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[#FF9F0A]/15 text-[#FF9F0A]">
                              已暂停
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-[#8E8E93] mt-0.5 tabular-nums">
                          {describeSchedule(rule)} ·{' '}
                          {nextDate ? `下次 ${nextDate}` : '已暂停'}
                        </div>
                      </div>
                      <div
                        className={`text-[16px] font-bold tabular-nums shrink-0 ${
                          rule.type === 'income'
                            ? 'text-[#34C759]'
                            : 'text-[#1C1C1E] dark:text-white'
                        }`}
                      >
                        {rule.type === 'income' ? '+' : '-'}¥{formatCents(rule.amountCents)}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => {
                          updateRecurringRule(rule.id, { paused: !rule.paused });
                          showToast(rule.paused ? '已恢复周期入账' : '已暂停周期入账');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12px] font-medium text-[#3A3A3C] dark:text-[#E5E5EA]"
                      >
                        {rule.paused ? <Play size={12} /> : <Pause size={12} />}
                        {rule.paused ? '恢复' : '暂停'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(rule)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#007AFF]/10 text-[12px] font-medium text-[#007AFF]"
                      >
                        <Pencil size={12} />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`确定删除周期账单「${rule.name}」吗？`)) {
                            deleteRecurringRule(rule.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF3B30]/10 text-[12px] font-medium text-[#FF3B30]"
                      >
                        <Trash2 size={12} />
                        删除
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};
