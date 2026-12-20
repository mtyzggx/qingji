import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Eye,
  EyeOff,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH,
  DEFAULT_SYNC_REPO,
} from '../../config/version';
import { useApp } from '../../context/AppContext';
import {
  loadPreSyncSnapshotSync,
  serializeStoreToJSON,
  triggerFileDownload,
} from '../../services/storage';
import type { SyncConfig } from '../../types/models';
import { formatRelativeSyncTime } from '../../utils/date';
import { BottomSheet } from '../common/BottomSheet';

interface CloudSyncSheetProps {
  open: boolean;
  onClose: () => void;
}

export const CloudSyncSheet: React.FC<CloudSyncSheetProps> = ({ open, onClose }) => {
  const {
    settings,
    updateSyncConfig,
    testSyncConnection,
    triggerSync,
    restoreFromBackupJSON,
    showToast,
  } = useApp();

  const [form, setForm] = useState<SyncConfig>(settings.syncConfig);
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busyMode, setBusyMode] = useState<'sync' | 'pull' | 'push' | null>(null);

  useEffect(() => {
    if (open) {
      setForm({
        ...settings.syncConfig,
        repo: settings.syncConfig.repo || DEFAULT_SYNC_REPO,
        branch: settings.syncConfig.branch || DEFAULT_SYNC_BRANCH,
        path: settings.syncConfig.path || DEFAULT_SYNC_PATH,
      });
      setTestResult(null);
    }
  }, [open, settings.syncConfig]);

  const snapshot = open ? loadPreSyncSnapshotSync() : null;

  const persistForm = (next: SyncConfig) => {
    setForm(next);
    updateSyncConfig(next);
  };

  const handleTest = async () => {
    persistForm(form);
    setTesting(true);
    setTestResult(null);
    const res = await testSyncConnection(form);
    setTestResult(res);
    setTesting(false);
  };

  const handleAction = async (mode: 'sync' | 'pull' | 'push') => {
    const normalized: SyncConfig = { ...form, enabled: true };
    persistForm(normalized);
    setBusyMode(mode);
    await triggerSync(mode, false);
    setBusyMode(null);
  };

  const { syncMeta } = settings;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="GitHub 云端同步"
      subtitle="严格隔离读写 pwa-data/qingji/qingji.json"
    >
      <div className="flex-1 ios-scroll px-4 py-4 space-y-4">
        {/* Status Banner */}
        <div className="ios-card p-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  syncMeta.lastStatus === 'syncing'
                    ? 'bg-[#007AFF] animate-pulse'
                    : syncMeta.lastStatus === 'success'
                      ? 'bg-[#34C759]'
                      : syncMeta.lastStatus === 'error'
                        ? 'bg-[#FF3B30]'
                        : 'bg-[#AEAEB2]'
                }`}
              />
              <span className="text-[14.5px] font-semibold text-[#1C1C1E] dark:text-white">
                {syncMeta.lastStatus === 'syncing'
                  ? '正在同步'
                  : syncMeta.lastStatus === 'success'
                    ? '已同步'
                    : syncMeta.lastStatus === 'error'
                      ? '同步异常'
                      : '等待配置'}
              </span>
            </div>
            <p className="text-[12px] text-[#8E8E93] mt-1 leading-snug">
              最近同步：{formatRelativeSyncTime(syncMeta.lastSyncAt)}
              {syncMeta.lastMessage ? ` · ${syncMeta.lastMessage}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => persistForm({ ...form, enabled: !form.enabled })}
            role="switch"
            aria-checked={form.enabled}
            aria-label="开启后台自动同步"
            className={`w-[50px] h-[30px] rounded-full p-0.5 transition-colors shrink-0 ${
              form.enabled ? 'bg-[#34C759]' : 'bg-black/15 dark:bg-white/20'
            }`}
          >
            <span
              className={`block w-[26px] h-[26px] rounded-full bg-white shadow transition-transform ${
                form.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Config Fields */}
        <div className="ios-card p-4 space-y-3.5">
          <label className="block">
            <span className="text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] mb-1 block">
              GitHub 用户名
            </span>
            <input
              type="text"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="例如 mtyzggx"
              value={form.username}
              onChange={(e) => persistForm({ ...form, username: e.target.value })}
              className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] mb-1 block">
                私有仓库名
              </span>
              <input
                type="text"
                autoCapitalize="off"
                autoCorrect="off"
                value={form.repo}
                onChange={(e) => persistForm({ ...form, repo: e.target.value })}
                placeholder={DEFAULT_SYNC_REPO}
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>

            <label className="block">
              <span className="text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] mb-1 block">
                分支名
              </span>
              <input
                type="text"
                autoCapitalize="off"
                autoCorrect="off"
                value={form.branch}
                onChange={(e) => persistForm({ ...form, branch: e.target.value })}
                placeholder={DEFAULT_SYNC_BRANCH}
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] mb-1 block">
              专用数据文件路径（仅读写此文件，不影响仓库其他目录）
            </span>
            <input
              type="text"
              autoCapitalize="off"
              autoCorrect="off"
              value={form.path}
              onChange={(e) => persistForm({ ...form, path: e.target.value })}
              placeholder={DEFAULT_SYNC_PATH}
              className="w-full h-11 px-3.5 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[15px] font-mono text-[#1C1C1E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
            />
          </label>

          <label className="block">
            <span className="text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] mb-1 block">
              Personal Access Token (PAT)
            </span>
            <div className="relative flex items-center">
              <input
                type={showToken ? 'text' : 'password'}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="ghp_... 或 github_pat_..."
                value={form.token}
                onChange={(e) => persistForm({ ...form, token: e.target.value })}
                className="w-full h-11 pl-3.5 pr-11 rounded-[12px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[16px] text-[#1C1C1E] dark:text-white placeholder:text-[#AEAEB2] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? '隐藏 Token' : '显示 Token'}
                className="absolute right-1 w-9 h-9 rounded-full flex items-center justify-center text-[#8E8E93]"
              >
                {showToken ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          <div className="flex items-start gap-2 text-[12px] text-[#8E8E93] pt-0.5 leading-relaxed">
            <Lock size={14} className="shrink-0 mt-0.5 text-[#34C759]" />
            <span>
              Token 仅加密/保存在当前设备本地存储，绝不上传至除 GitHub API 以外的任何地方。建议使用 Fine-grained PAT 并仅授予{' '}
              <code className="text-[#1C1C1E] dark:text-[#E5E5EA]">pwa-data</code> 仓库 Contents 读写权限。
            </span>
          </div>
        </div>

        {/* Test Result Banner */}
        {testResult && (
          <div
            className={`px-4 py-3 rounded-[14px] text-[13px] leading-relaxed flex items-start gap-2 ${
              testResult.ok
                ? 'bg-[#34C759]/12 text-[#1D8F3A] dark:text-[#6EE787]'
                : 'bg-[#FF3B30]/12 text-[#D72C20] dark:text-[#FF7A73]'
            }`}
          >
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            <span>{testResult.message}</span>
          </div>
        )}

        {/* Sync Action Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={testing}
            onClick={handleTest}
            className="w-full h-11 rounded-[13px] bg-white dark:bg-[#2C2C2E] text-[#007AFF] font-semibold text-[14.5px] ring-1 ring-black/[0.06] dark:ring-white/[0.08] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Wifi size={16} />
            {testing ? '正在检测连接...' : '测试连接与权限'}
          </button>

          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => handleAction('sync')}
            className="w-full h-12 rounded-[14px] bg-[#007AFF] text-white font-semibold text-[15.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <RefreshCw size={16} className={busyMode === 'sync' ? 'animate-spin' : ''} />
            {busyMode === 'sync' ? '正在安全增量同步...' : '立即同步（增量合并）'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => handleAction('pull')}
              className="h-11 rounded-[13px] bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-[#F5F5F7] font-medium text-[14px] ring-1 ring-black/[0.06] dark:ring-white/[0.08] flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
            >
              <CloudDownload size={16} className="text-[#007AFF]" />
              {busyMode === 'pull' ? '拉取中...' : '拉取合并'}
            </button>

            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => handleAction('push')}
              className="h-11 rounded-[13px] bg-white dark:bg-[#2C2C2E] text-[#1C1C1E] dark:text-[#F5F5F7] font-medium text-[14px] ring-1 ring-black/[0.06] dark:ring-white/[0.08] flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
            >
              <CloudUpload size={16} className="text-[#34C759]" />
              {busyMode === 'push' ? '推送中...' : '推送至云端'}
            </button>
          </div>
        </div>

        {/* Local Pre-First-Merge Safety Snapshot */}
        {snapshot && (
          <div className="ios-card p-4 space-y-2">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white">
              <ShieldCheck size={16} className="text-[#34C759]" />
              首次同步前本地安全快照
            </div>
            <p className="text-[12px] text-[#8E8E93]">
              留存于 {new Date(snapshot.savedAt).toLocaleString()}，包含{' '}
              {snapshot.data.transactions.filter((t) => !t.deletedAt).length} 笔账单。
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  triggerFileDownload(
                    serializeStoreToJSON(snapshot.data),
                    `qingji-pre-sync-snapshot.json`,
                    'application/json'
                  );
                  showToast('已导出本地安全快照');
                }}
                className="px-3 py-1.5 rounded-full bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[12.5px] font-medium text-[#1C1C1E] dark:text-white active:opacity-70"
              >
                导出快照
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('确定恢复到首次云端合并前的本地快照吗？')) {
                    restoreFromBackupJSON(snapshot.data);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FF9F0A]/12 text-[12.5px] font-medium text-[#FF9F0A] active:opacity-70"
              >
                <History size={13} />
                恢复快照
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
