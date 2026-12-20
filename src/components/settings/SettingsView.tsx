import React, { useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  Download,
  FileSpreadsheet,
  FolderUp,
  Layers,
  Moon,
  PieChart,
  RefreshCw,
  Repeat,
  Sun,
  Monitor,
  Upload,
} from 'lucide-react';
import { APP_NAME, APP_VERSION } from '../../config/version';
import { useApp } from '../../context/AppContext';
import {
  serializeStoreToJSON,
  serializeTransactionsToCSV,
  triggerFileDownload,
} from '../../services/storage';
import type { ThemeMode } from '../../types/models';
import { formatRelativeSyncTime, getTodayYMD } from '../../utils/date';
import { CategoryManagerSheet } from './CategoryManagerSheet';
import { CloudSyncSheet } from './CloudSyncSheet';
import { ImportWizardSheet } from './ImportWizardSheet';
import { RecurringManagerSheet } from './RecurringManagerSheet';

interface SettingsViewProps {
  onOpenBudgetSettings: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenBudgetSettings }) => {
  const {
    data,
    activeTransactions,
    settings,
    setTheme,
    restoreFromBackupJSON,
    showToast,
  } = useApp();

  const [cloudSheetOpen, setCloudSheetOpen] = useState(false);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [recurringSheetOpen, setRecurringSheetOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);

  const jsonRestoreInputRef = useRef<HTMLInputElement>(null);

  const handleExportJSON = () => {
    const json = serializeStoreToJSON(data);
    triggerFileDownload(json, `qingji-backup-${getTodayYMD()}.json`, 'application/json');
    showToast('已导出完整 JSON 备份');
  };

  const handleExportCSV = () => {
    const csv = serializeTransactionsToCSV(data.transactions, data.categories);
    triggerFileDownload(csv, `qingji-bills-${getTodayYMD()}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出 CSV 账单（兼容 Excel 中文）');
  };

  const handleRestoreJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
        showToast('这不是有效的轻记 JSON 备份文件');
        return;
      }
      if (
        window.confirm(
          `确定用该备份覆盖恢复本地数据吗？（共 ${parsed.transactions.filter((t: { deletedAt?: unknown }) => !t.deletedAt).length} 笔账单，恢复前会自动保存当前快照）`
        )
      ) {
        restoreFromBackupJSON(parsed);
      }
    } catch {
      showToast('解析 JSON 备份文件失败');
    } finally {
      if (jsonRestoreInputRef.current) jsonRestoreInputRef.current.value = '';
    }
  };

  const handleCheckUpdate = async () => {
    setUpdatingApp(true);
    showToast('正在清理旧缓存并检查新版...');
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map(async (reg) => {
            await reg.update().catch(() => undefined);
            await reg.unregister().catch(() => undefined);
          })
        );
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.setTimeout(() => {
        window.location.reload();
      }, 400);
    } catch {
      setUpdatingApp(false);
      showToast('检查更新失败，请手动刷新页面');
    }
  };

  const themeOptions: { value: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { value: 'system', label: '跟随系统', icon: <Monitor size={15} /> },
    { value: 'light', label: '浅色', icon: <Sun size={15} /> },
    { value: 'dark', label: '深色', icon: <Moon size={15} /> },
  ];

  const activeRuleCount = data.recurringRules.filter((r) => !r.deletedAt && !r.paused).length;

  return (
    <div className="flex flex-col h-full">
      {/* Fixed Frosted Header */}
      <header
        className="ios-header-glass shrink-0 z-20 px-4"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="h-[52px] flex items-center justify-between max-w-[540px] mx-auto">
          <h1 className="text-[19px] font-bold tracking-tight text-[#1C1C1E] dark:text-white">
            设置
          </h1>
          <span className="text-[12.5px] tabular-nums text-[#8E8E93]">
            本地共 {activeTransactions.length} 笔账单
          </span>
        </div>
      </header>

      <main className="flex-1 ios-scroll">
        <div className="max-w-[540px] mx-auto px-4 pt-4 pb-28 space-y-5">
          {/* Theme Selection */}
          <section className="space-y-1.5">
            <div className="px-2 text-[12.5px] font-medium text-[#8E8E93]">外观与显示</div>
            <div className="ios-card p-3">
              <div className="grid grid-cols-3 gap-2">
                {themeOptions.map((opt) => {
                  const active = settings.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      className={`h-11 rounded-[13px] flex items-center justify-center gap-1.5 text-[13.5px] font-medium transition-all active:scale-[0.96] ${
                        active
                          ? 'bg-[#007AFF] text-white shadow-sm'
                          : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#3A3A3C] dark:text-[#D1D1D6]'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bookkeeping Management */}
          <section className="space-y-1.5">
            <div className="px-2 text-[12.5px] font-medium text-[#8E8E93]">记账管理</div>
            <div className="ios-group overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              <button
                type="button"
                onClick={onOpenBudgetSettings}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#FF9500]/15 text-[#FF9500] flex items-center justify-center shrink-0">
                  <PieChart size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  预算管理
                </span>
                <span className="text-[13px] text-[#8E8E93]">
                  {data.budgets.monthlyTotalCents > 0 ? '已开启' : '未设置'}
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>

              <button
                type="button"
                onClick={() => setCatSheetOpen(true)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#AF52DE]/15 text-[#AF52DE] flex items-center justify-center shrink-0">
                  <Layers size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  自定义分类
                </span>
                <span className="text-[13px] text-[#8E8E93]">图标 / 配色 / 排序</span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>

              <button
                type="button"
                onClick={() => setRecurringSheetOpen(true)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#5856D6]/15 text-[#5856D6] flex items-center justify-center shrink-0">
                  <Repeat size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  周期固定账单
                </span>
                <span className="text-[13px] text-[#8E8E93] tabular-nums">
                  {activeRuleCount > 0 ? `${activeRuleCount} 项生效` : '房租 / 订阅'}
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>
            </div>
          </section>

          {/* Cloud Sync */}
          <section className="space-y-1.5">
            <div className="px-2 text-[12.5px] font-medium text-[#8E8E93]">云端同步</div>
            <div className="ios-group overflow-hidden">
              <button
                type="button"
                onClick={() => setCloudSheetOpen(true)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center shrink-0">
                  <Cloud size={17} strokeWidth={1.9} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                    GitHub 私有仓库同步
                  </div>
                  <div className="text-[12px] text-[#8E8E93] truncate mt-0.5">
                    {settings.syncConfig.enabled
                      ? `${settings.syncConfig.repo}/${settings.syncConfig.path} · ${formatRelativeSyncTime(
                          settings.syncMeta.lastSyncAt
                        )}`
                      : '本地秒开 + 后台增量同步至 pwa-data/qingji/qingji.json'}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11.5px] font-medium shrink-0 ${
                    settings.syncConfig.enabled
                      ? settings.syncMeta.lastStatus === 'error'
                        ? 'bg-[#FF3B30]/12 text-[#FF3B30]'
                        : 'bg-[#34C759]/12 text-[#34C759]'
                      : 'bg-black/[0.05] dark:bg-white/[0.09] text-[#8E8E93]'
                  }`}
                >
                  {settings.syncConfig.enabled
                    ? settings.syncMeta.lastStatus === 'error'
                      ? '异常'
                      : '已开启'
                    : '未开启'}
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A] shrink-0" />
              </button>
            </div>
          </section>

          {/* Data Import & Export */}
          <section className="space-y-1.5">
            <div className="px-2 text-[12.5px] font-medium text-[#8E8E93]">数据导入导出</div>
            <div className="ios-group overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              <button
                type="button"
                onClick={() => setImportSheetOpen(true)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#34C759]/15 text-[#34C759] flex items-center justify-center shrink-0">
                  <FolderUp size={17} strokeWidth={1.9} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                    一键导入外部账单
                  </div>
                  <div className="text-[12px] text-[#8E8E93] mt-0.5">
                    微信 / 支付宝 / 钱迹 / 鲨鱼 / 一木 / Timi / Excel
                  </div>
                </div>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>

              <button
                type="button"
                onClick={handleExportJSON}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#32ADE6]/15 text-[#32ADE6] flex items-center justify-center shrink-0">
                  <Download size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  导出 JSON 完整备份
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>

              <button
                type="button"
                onClick={() => jsonRestoreInputRef.current?.click()}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#00C7BE]/15 text-[#00C7BE] flex items-center justify-center shrink-0">
                  <Upload size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  导入 JSON 恢复备份
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>
              <input
                ref={jsonRestoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreJSON}
                className="hidden"
              />

              <button
                type="button"
                onClick={handleExportCSV}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#636366]/15 text-[#636366] dark:text-[#AEAEB2] flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={17} strokeWidth={1.9} />
                </span>
                <span className="flex-1 text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                  导出 CSV 账单
                </span>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>
            </div>
          </section>

          {/* App & Update */}
          <section className="space-y-1.5">
            <div className="px-2 text-[12.5px] font-medium text-[#8E8E93]">应用与更新</div>
            <div className="ios-group overflow-hidden">
              <button
                type="button"
                disabled={updatingApp}
                onClick={handleCheckUpdate}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-black/[0.03] dark:active:bg-white/[0.05]"
              >
                <span className="w-8 h-8 rounded-[9px] bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center shrink-0">
                  <RefreshCw
                    size={16}
                    strokeWidth={2}
                    className={updatingApp ? 'animate-spin' : ''}
                  />
                </span>
                <div className="flex-1">
                  <div className="text-[15px] font-medium text-[#1C1C1E] dark:text-[#F5F5F7]">
                    检查更新
                  </div>
                  <div className="text-[12px] text-[#8E8E93] mt-0.5">
                    清理旧 Service Worker 缓存并重新加载最新版本
                  </div>
                </div>
                <ChevronRight size={17} className="text-[#C7C7CC] dark:text-[#48484A]" />
              </button>
            </div>
          </section>

          {/* Low-contrast Version Footer */}
          <footer className="pt-3 pb-4 text-center">
            <p className="text-[12px] text-[#AEAEB2] dark:text-[#636366] tracking-wide">
              {APP_NAME} v{APP_VERSION}
            </p>
          </footer>
        </div>
      </main>

      <CloudSyncSheet open={cloudSheetOpen} onClose={() => setCloudSheetOpen(false)} />
      <CategoryManagerSheet open={catSheetOpen} onClose={() => setCatSheetOpen(false)} />
      <RecurringManagerSheet
        open={recurringSheetOpen}
        onClose={() => setRecurringSheetOpen(false)}
      />
      <ImportWizardSheet open={importSheetOpen} onClose={() => setImportSheetOpen(false)} />
    </div>
  );
};
