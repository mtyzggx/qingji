import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { centsToEditableString, parseYuanToCents } from '../../utils/money';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';

interface BudgetEditorSheetProps {
  open: boolean;
  onClose: () => void;
}

export const BudgetEditorSheet: React.FC<BudgetEditorSheetProps> = ({ open, onClose }) => {
  const { data, activeCategories, updateBudgets } = useApp();

  const expenseCategories = activeCategories.filter((c) => c.type === 'expense');

  const [totalYuan, setTotalYuan] = useState<string>('');
  const [catBudgetMap, setCatBudgetMap] = useState<Record<string, string>>({});
  const [addingCat, setAddingCat] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setTotalYuan(
      data.budgets.monthlyTotalCents > 0
        ? centsToEditableString(data.budgets.monthlyTotalCents)
        : ''
    );
    const nextMap: Record<string, string> = {};
    for (const [catId, cents] of Object.entries(data.budgets.categoryBudgets || {})) {
      if (cents > 0) {
        nextMap[catId] = centsToEditableString(cents);
      }
    }
    setCatBudgetMap(nextMap);
    setAddingCat(false);
  }, [open, data.budgets]);

  const configuredCatIds = Object.keys(catBudgetMap);
  const availableToAdd = expenseCategories.filter((c) => !(c.id in catBudgetMap));

  const handleSave = () => {
    const monthlyTotalCents = Math.max(0, parseYuanToCents(totalYuan));
    const categoryBudgets: Record<string, number> = {};
    for (const [catId, val] of Object.entries(catBudgetMap)) {
      const c = parseYuanToCents(val);
      if (c > 0) categoryBudgets[catId] = c;
    }
    updateBudgets({ monthlyTotalCents, categoryBudgets });
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="月度预算设置">
      <div className="flex-1 ios-scroll px-4 py-4 space-y-4">
        {/* Monthly Total Budget */}
        <div className="ios-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
              月度总预算
            </span>
            <span className="text-[12px] text-[#8E8E93]">填 0 或留空则关闭</span>
          </div>
          <div className="flex items-center gap-2 h-12 px-3.5 rounded-[13px] bg-[#F2F2F7] dark:bg-[#2C2C2E]">
            <span className="text-[18px] font-semibold text-[#8E8E93]">¥</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="例如 5000"
              value={totalYuan}
              onChange={(e) => setTotalYuan(e.target.value.replace(/[^\d.]/g, ''))}
              className="flex-1 bg-transparent text-[20px] font-bold tabular-nums text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            {['2000', '3000', '5000', '8000', '10000'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTotalYuan(preset)}
                className="px-2.5 py-1 rounded-full text-[12px] font-medium tabular-nums bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#636366] dark:text-[#AEAEB2] active:bg-[#007AFF] active:text-white transition-colors"
              >
                ¥{preset}
              </button>
            ))}
          </div>
        </div>

        {/* Category Sub-budgets */}
        <div className="ios-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[14px] font-semibold text-[#1C1C1E] dark:text-white">
                分类子预算（可选）
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">
                为餐饮、购物等重点消费分类单独设定每月上限
              </div>
            </div>
            {availableToAdd.length > 0 && (
              <button
                type="button"
                onClick={() => setAddingCat((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#007AFF]/10 text-[#007AFF] text-[12.5px] font-semibold active:scale-[0.96] transition-transform shrink-0"
              >
                <Plus size={14} strokeWidth={2.4} />
                添加
              </button>
            )}
          </div>

          {/* Quick Category Picker when adding */}
          {addingCat && availableToAdd.length > 0 && (
            <div className="p-2.5 rounded-[14px] bg-[#F2F2F7] dark:bg-[#2C2C2E] flex flex-wrap gap-2">
              {availableToAdd.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCatBudgetMap((prev) => ({ ...prev, [cat.id]: '' }));
                    setAddingCat(false);
                  }}
                  className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-white dark:bg-[#1C1C1E] text-[12.5px] font-medium text-[#1C1C1E] dark:text-white shadow-sm active:scale-[0.95] transition-transform"
                >
                  <CategoryIcon icon={cat.icon} color={cat.color} size="xs" />
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {configuredCatIds.length === 0 ? (
            <p className="text-[13px] text-[#8E8E93] py-2 text-center">
              暂未设置分类子预算
            </p>
          ) : (
            <div className="space-y-2.5">
              {configuredCatIds.map((catId) => {
                const cat = expenseCategories.find((c) => c.id === catId);
                if (!cat) return null;
                return (
                  <div
                    key={catId}
                    className="flex items-center gap-2.5 p-2 rounded-[14px] bg-[#F8F8FA] dark:bg-[#242426]"
                  >
                    <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
                    <span className="text-[14px] font-medium text-[#1C1C1E] dark:text-white w-14 truncate">
                      {cat.name}
                    </span>
                    <div className="flex-1 flex items-center gap-1 h-9 px-2.5 rounded-[10px] bg-white dark:bg-[#1C1C1E] ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
                      <span className="text-[13px] text-[#8E8E93]">¥</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="预算金额"
                        value={catBudgetMap[catId]}
                        onChange={(e) =>
                          setCatBudgetMap((prev) => ({
                            ...prev,
                            [catId]: e.target.value.replace(/[^\d.]/g, ''),
                          }))
                        }
                        className="w-full bg-transparent text-[16px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`移除${cat.name}子预算`}
                      onClick={() =>
                        setCatBudgetMap((prev) => {
                          const next = { ...prev };
                          delete next[catId];
                          return next;
                        })
                      }
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-[#FF3B30] active:scale-[0.93]"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-white dark:bg-[#1C1C1E] border-t border-black/[0.06] dark:border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={handleSave}
          className="w-full h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15.5px] active:scale-[0.98] transition-transform"
        >
          保存预算设置
        </button>
      </div>
    </BottomSheet>
  );
};
