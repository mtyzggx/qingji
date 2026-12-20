import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CATEGORY_COLOR_PALETTE,
  CURATED_ICON_KEYS,
} from '../../config/defaultCategories';
import { useApp } from '../../context/AppContext';
import type { Category, CategoryIconKey, TransactionType } from '../../types/models';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';

interface CategoryManagerSheetProps {
  open: boolean;
  onClose: () => void;
}

export const CategoryManagerSheet: React.FC<CategoryManagerSheetProps> = ({ open, onClose }) => {
  const {
    activeCategories,
    addCategory,
    updateCategory,
    reorderCategory,
    deleteCategory,
    showToast,
  } = useApp();

  const [type, setType] = useState<TransactionType>('expense');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<CategoryIconKey>('utensils');
  const [color, setColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);

  const list = activeCategories.filter((c) => c.type === type);

  const openNew = () => {
    setEditing('new');
    setName('');
    setIcon(type === 'expense' ? 'shopping-bag' : 'coins');
    setColor(type === 'expense' ? '#007AFF' : '#34C759');
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
  };

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('请输入分类名称');
      return;
    }
    if (editing === 'new') {
      addCategory({ type, name: trimmed, icon, color });
      showToast(`已新增分类「${trimmed}」`);
    } else if (editing) {
      updateCategory(editing.id, { name: trimmed, icon, color });
      showToast(`已更新分类「${trimmed}」`);
    }
    setEditing(null);
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        setEditing(null);
        onClose();
      }}
      title={editing === 'new' ? '新建分类' : editing ? '编辑分类' : '自定义分类'}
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
          {/* Live Preview + Name */}
          <div className="ios-card p-4 flex items-center gap-3.5">
            <CategoryIcon icon={icon} color={color} size="lg" />
            <input
              type="text"
              maxLength={8}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入分类名称（最多8字）"
              className="flex-1 h-11 px-3 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] font-medium text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
          </div>

          {/* Color Palette */}
          <div className="ios-card p-4 space-y-3">
            <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
              柔和主题色
            </div>
            <div className="grid grid-cols-6 gap-3">
              {CATEGORY_COLOR_PALETTE.map((c) => {
                const active = c === color;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="w-10 h-10 mx-auto rounded-full flex items-center justify-center active:scale-[0.92] transition-transform"
                    style={{ backgroundColor: c }}
                  >
                    {active && <Check size={18} color="#FFFFFF" strokeWidth={2.6} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Curated Linear Vector Icons */}
          <div className="ios-card p-4 space-y-3">
            <div className="text-[13px] font-semibold text-[#636366] dark:text-[#AEAEB2]">
              选择矢量图标
            </div>
            <div className="grid grid-cols-6 gap-2.5">
              {CURATED_ICON_KEYS.map((item) => {
                const selected = item.key === icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setIcon(item.key)}
                    title={item.label}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-[12px] active:scale-[0.93] transition-transform ${
                      selected ? 'bg-[#007AFF]/10 ring-1 ring-[#007AFF]/40' : ''
                    }`}
                  >
                    <CategoryIcon icon={item.key} color={color} size="sm" active={selected} />
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15.5px] active:scale-[0.98] transition-transform"
          >
            保存分类
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-3 shrink-0">
            <SegmentedControl
              size="sm"
              value={type}
              onChange={setType}
              options={[
                { value: 'expense', label: '支出分类' },
                { value: 'income', label: '收入分类' },
              ]}
              className="flex-1"
            />
            <button
              type="button"
              onClick={openNew}
              className="h-8 px-3 rounded-full bg-[#007AFF] text-white text-[13px] font-semibold inline-flex items-center gap-1 active:scale-[0.95] transition-transform shrink-0"
            >
              <Plus size={14} strokeWidth={2.5} />
              新增
            </button>
          </div>

          <div className="flex-1 ios-scroll px-4 pt-2 pb-5">
            <div className="ios-group overflow-hidden">
              {list.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-3 px-3.5 py-2.5 relative"
                >
                  {idx > 0 && (
                    <span className="absolute top-0 left-[60px] right-4 h-[0.5px] bg-black/[0.06] dark:bg-white/[0.07]" />
                  )}
                  <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
                  <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7] truncate">
                    {cat.name}
                  </span>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => reorderCategory(cat.id, 'up')}
                      aria-label="上移"
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        idx === 0
                          ? 'text-[#D1D1D6] dark:text-[#3A3A3C]'
                          : 'text-[#8E8E93] active:bg-black/[0.05]'
                      }`}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === list.length - 1}
                      onClick={() => reorderCategory(cat.id, 'down')}
                      aria-label="下移"
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        idx === list.length - 1
                          ? 'text-[#D1D1D6] dark:text-[#3A3A3C]'
                          : 'text-[#8E8E93] active:bg-black/[0.05]'
                      }`}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      aria-label="编辑"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[#007AFF] active:bg-[#007AFF]/10"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      disabled={list.length <= 1}
                      onClick={() => {
                        if (
                          window.confirm(
                            `确定删除分类「${cat.name}」吗？历史账单中的分类名称和图标会完整保留。`
                          )
                        ) {
                          deleteCategory(cat.id);
                        }
                      }}
                      aria-label="删除"
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        list.length <= 1
                          ? 'text-[#D1D1D6] dark:text-[#3A3A3C]'
                          : 'text-[#FF3B30] active:bg-[#FF3B30]/10'
                      }`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[12px] text-[#8E8E93] px-2 mt-2.5 leading-relaxed">
              删除或归档分类后，已有历史账单会自动保留当时的分类快照，绝不丢失或错乱。
            </p>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};
