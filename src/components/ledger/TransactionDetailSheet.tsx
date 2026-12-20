import React from 'react';
import { Calendar, Clock, Pencil, Store, Tag, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { resolveCategoryInfo } from '../../services/analytics';
import type { Transaction, TransactionSource } from '../../types/models';
import { formatDateGroupHeader } from '../../utils/date';
import { AmountText } from '../common/AmountText';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';

const SOURCE_NAME: Record<TransactionSource, string> = {
  manual: '手动记账',
  recurring: '周期固定入账',
  wechat: '微信支付导入',
  alipay: '支付宝导入',
  qianji: '钱迹导入',
  shark: '鲨鱼记账导入',
  yimu: '一木记账导入',
  timi: 'Timi 导入',
  csv: 'CSV 导入',
  excel: 'Excel 导入',
  json: 'JSON 导入',
};

interface TransactionDetailSheetProps {
  transaction: Transaction | null;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
}

export const TransactionDetailSheet: React.FC<TransactionDetailSheetProps> = ({
  transaction,
  onClose,
  onEdit,
  onDelete,
}) => {
  const { categoryMap } = useApp();

  if (!transaction) return null;

  const catInfo = resolveCategoryInfo(transaction, categoryMap);
  const dateInfo = formatDateGroupHeader(transaction.date);

  return (
    <BottomSheet open={Boolean(transaction)} onClose={onClose} title="账单详情">
      <div className="px-4 pt-4 pb-5 ios-scroll space-y-4">
        {/* Hero Amount + Category */}
        <div className="ios-card px-5 py-5 flex flex-col items-center text-center">
          <CategoryIcon icon={catInfo.icon} color={catInfo.color} size="lg" />
          <div className="mt-2.5 text-[15px] font-medium text-[#636366] dark:text-[#AEAEB2]">
            {catInfo.name}
          </div>
          <div
            className={`mt-1.5 text-[34px] font-bold leading-tight ${
              transaction.type === 'income'
                ? 'text-[#34C759]'
                : 'text-[#1C1C1E] dark:text-white'
            }`}
          >
            <AmountText
              cents={transaction.amountCents}
              prefix={transaction.type === 'income' ? '+' : '-'}
            />
          </div>
          {transaction.note && (
            <p className="mt-2 text-[14px] text-[#3A3A3C] dark:text-[#D1D1D6] leading-relaxed max-w-[280px]">
              {transaction.note}
            </p>
          )}
        </div>

        {/* Metadata Rows */}
        <div className="ios-group divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="flex items-center gap-2 text-[#8E8E93]">
              <Calendar size={16} strokeWidth={1.85} />
              记账日期
            </span>
            <span className="font-medium tabular-nums text-[#1C1C1E] dark:text-[#F5F5F7]">
              {transaction.date}（{dateInfo.tag}）
            </span>
          </div>

          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="flex items-center gap-2 text-[#8E8E93]">
              <Clock size={16} strokeWidth={1.85} />
              记录时间
            </span>
            <span className="font-medium tabular-nums text-[#1C1C1E] dark:text-[#F5F5F7]">
              {transaction.time || '00:00'}
            </span>
          </div>

          {transaction.merchant && (
            <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px] gap-4">
              <span className="flex items-center gap-2 text-[#8E8E93] shrink-0">
                <Store size={16} strokeWidth={1.85} />
                商户 / 对方
              </span>
              <span className="font-medium text-[#1C1C1E] dark:text-[#F5F5F7] truncate text-right">
                {transaction.merchant}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="flex items-center gap-2 text-[#8E8E93]">
              <Tag size={16} strokeWidth={1.85} />
              数据来源
            </span>
            <span className="font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
              {SOURCE_NAME[transaction.source || 'manual']}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(transaction);
            }}
            className="h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15px] flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
          >
            <Pencil size={16} strokeWidth={2} />
            编辑账单
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(transaction);
            }}
            className="h-12 rounded-[14px] bg-[#FF3B30]/12 dark:bg-[#FF3B30]/18 text-[#FF3B30] font-semibold text-[15px] flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
          >
            <Trash2 size={16} strokeWidth={2} />
            删除账单
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
