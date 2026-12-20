import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EMPTY_FILTER, type FilterState } from '../../types/models';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';

interface FilterSheetProps {
  open: boolean;
  filter: FilterState;
  onApply: (next: FilterState) => void;
  onClose: () => void;
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  open,
  filter,
  onApply,
  onClose,
}) => {
  const { activeCategories } = useApp();
  const [draft, setDraft] = useState<FilterState>(filter);

  useEffect(() => {
    if (open) setDraft(filter);
  }, [open, filter]);

  const visibleCategories = activeCategories.filter(
    (c) => draft.type === 'all' || c.type === draft.type
  );

  const toggleCategory = (id: string) => {
    setDraft((prev) => {
      const exists = prev.categoryIds.includes(id);
      return {
        ...prev,
        categoryIds: exists
          ? prev.categoryIds.filter((c) => c !== id)
          : [...prev.categoryIds, id],
      };
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="组合筛选"
      headerLeft={
        <button
          type="button"
          onClick={() => setDraft({ ...EMPTY_FILTER, keyword: draft.keyword })}
          className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#007AFF] active:opacity-60"
        >
          <RotateCcw size={13.5} />
          重置
        </button>
      }
    >
      <div className="flex-1 ios-scroll px-4 py-4 space-y-4">
        {/* Type */}
        <div className="ios-card p-4 space-y-2.5">
          <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
            收支类型
          </div>
          <SegmentedControl
            value={draft.type}
            onChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                type: val,
                categoryIds:
                  val === 'all'
                    ? prev.categoryIds
                    : prev.categoryIds.filter((id) =>
                        activeCategories.some((c) => c.id === id && c.type === val)
                      ),
              }))
            }
            options={[
              { value: 'all', label: '全部' },
              { value: 'expense', label: '仅支出' },
              { value: 'income', label: '仅收入' },
            ]}
            className="w-full"
          />
        </div>

        {/* Date Range */}
        <div className="ios-card p-4 space-y-2.5">
          <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
            时间范围（留空则按当前条件全局筛选）
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11.5px] text-[#8E8E93] mb-1 block">开始日期</span>
              <input
                type="date"
                value={draft.startDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, startDate: e.target.value }))}
                className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] tabular-nums text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>
            <label className="block">
              <span className="text-[11.5px] text-[#8E8E93] mb-1 block">结束日期</span>
              <input
                type="date"
                value={draft.endDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, endDate: e.target.value }))}
                className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] tabular-nums text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>
          </div>
        </div>

        {/* Amount Range */}
        <div className="ios-card p-4 space-y-2.5">
          <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
            金额区间（元）
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              inputMode="decimal"
              placeholder="最低金额"
              value={draft.minAmountYuan}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  minAmountYuan: e.target.value.replace(/[^\d.]/g, ''),
                }))
              }
              className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] tabular-nums text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="最高金额"
              value={draft.maxAmountYuan}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  maxAmountYuan: e.target.value.replace(/[^\d.]/g, ''),
                }))
              }
              className="w-full h-10 px-3 rounded-[11px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] tabular-nums text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
          </div>
        </div>

        {/* Multi-select Categories */}
        <div className="ios-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
              多选分类
            </span>
            {draft.categoryIds.length > 0 && (
              <span className="text-[12px] font-medium text-[#007AFF]">
                已选 {draft.categoryIds.length} 项
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {visibleCategories.map((cat) => {
              const selected = draft.categoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full text-[13px] font-medium transition-all active:scale-[0.96] ${
                    selected
                      ? 'bg-[#007AFF] text-white shadow-sm'
                      : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-[#E5E5EA]'
                  }`}
                >
                  <CategoryIcon icon={cat.icon} color={cat.color} size="xs" active={selected} />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Apply */}
      <div className="p-4 bg-white dark:bg-[#1C1C1E] border-t border-black/[0.06] dark:border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => {
            onApply(draft);
            onClose();
          }}
          className="w-full h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15.5px] active:scale-[0.98] transition-transform"
        >
          应用筛选
        </button>
      </div>
    </BottomSheet>
  );
};
