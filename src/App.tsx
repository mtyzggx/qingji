import React, { useCallback, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { CalendarView } from './components/calendar/CalendarView';
import { Toast } from './components/common/Toast';
import { QuickEntrySheet } from './components/entry/QuickEntrySheet';
import { LedgerView } from './components/ledger/LedgerView';
import { SettingsView } from './components/settings/SettingsView';
import { BudgetEditorSheet } from './components/stats/BudgetEditorSheet';
import { StatsView } from './components/stats/StatsView';
import { TabBar } from './components/TabBar';
import type { TabKey, Transaction } from './types/models';

const AppShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('ledger');
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryInitialDate, setEntryInitialDate] = useState<string | undefined>(undefined);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  const openQuickEntry = useCallback(
    (options?: { initialDate?: string; editing?: Transaction | null }) => {
      setEditingTx(options?.editing ?? null);
      setEntryInitialDate(options?.initialDate);
      setEntryOpen(true);
    },
    []
  );

  const closeQuickEntry = useCallback(() => {
    setEntryOpen(false);
    setEditingTx(null);
    setEntryInitialDate(undefined);
  }, []);

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-[#F5F5F7]">
      {/* Active View Container */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'ledger' && (
          <LedgerView
            onOpenQuickEntry={openQuickEntry}
            onOpenBudgetSettings={() => setBudgetEditorOpen(true)}
          />
        )}
        {activeTab === 'calendar' && <CalendarView onOpenQuickEntry={openQuickEntry} />}
        {activeTab === 'stats' && (
          <StatsView
            onOpenBudgetSettings={() => setBudgetEditorOpen(true)}
            onOpenQuickEntry={openQuickEntry}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsView onOpenBudgetSettings={() => setBudgetEditorOpen(true)} />
        )}
      </div>

      {/* Frosted Bottom Tab Bar */}
      <TabBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onPressQuickEntry={() => openQuickEntry()}
      />

      {/* Flagship Quick Entry & Backdate Sheet */}
      <QuickEntrySheet
        open={entryOpen}
        onClose={closeQuickEntry}
        initialDate={entryInitialDate}
        editingTransaction={editingTx}
      />

      {/* Shared Budget Editor Sheet */}
      <BudgetEditorSheet open={budgetEditorOpen} onClose={() => setBudgetEditorOpen(false)} />

      {/* Global Toast with Undo Support */}
      <Toast />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
};

export default App;
