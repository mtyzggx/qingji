import React from 'react';
import { CalendarDays, PieChart, Plus, ReceiptText, Settings, type LucideIcon } from 'lucide-react';
import type { TabKey } from '../types/models';

interface TabBarProps {
  activeTab: TabKey;
  onChangeTab: (tab: TabKey) => void;
  onPressQuickEntry: () => void;
}

const LEFT_TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'ledger', label: '明细', icon: ReceiptText },
  { key: 'calendar', label: '日历', icon: CalendarDays },
];

const RIGHT_TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'stats', label: '统计', icon: PieChart },
  { key: 'settings', label: '设置', icon: Settings },
];

export const TabBar: React.FC<TabBarProps> = ({
  activeTab,
  onChangeTab,
  onPressQuickEntry,
}) => {
  const renderTab = (tab: { key: TabKey; label: string; icon: LucideIcon }) => {
    const active = activeTab === tab.key;
    const Icon = tab.icon;
    return (
      <button
        key={tab.key}
        type="button"
        onClick={() => onChangeTab(tab.key)}
        aria-current={active ? 'page' : undefined}
        className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.93] ${
          active
            ? 'text-[#007AFF]'
            : 'text-[#8E8E93] dark:text-[#8E8E93]'
        }`}
      >
        <Icon size={21} strokeWidth={active ? 2.2 : 1.75} />
        <span className={`text-[10.5px] leading-tight ${active ? 'font-semibold' : 'font-medium'}`}>
          {tab.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="主导航"
      className="ios-tabbar-glass shrink-0 z-30 w-full"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)' }}
    >
      <div className="max-w-[540px] mx-auto h-[58px] px-2 flex items-center justify-between">
        {LEFT_TABS.map(renderTab)}

        {/* Prominent Ergonomic Center Quick Entry Button */}
        <div className="flex-1 flex items-center justify-center">
          <button
            type="button"
            onClick={onPressQuickEntry}
            aria-label="记一笔"
            className="w-[50px] h-[50px] -mt-3 rounded-full bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-fab flex items-center justify-center active:scale-[0.92] transition-transform ring-[3px] ring-white/90 dark:ring-[#1C1C1E]"
          >
            <Plus size={25} strokeWidth={2.5} />
          </button>
        </div>

        {RIGHT_TABS.map(renderTab)}
      </div>
    </nav>
  );
};
