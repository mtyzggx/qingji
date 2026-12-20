import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  History,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { CATEGORY_COLOR_PALETTE } from '../../config/defaultCategories';
import { useApp } from '../../context/AppContext';
import {
  buildImportCommitPayload,
  parseExternalBillFile,
  type ImportParsePreview,
  type ParsedImportCandidate,
  type UnmatchedSourceCategory,
} from '../../services/billImporter';
import type { Category } from '../../types/models';
import { createId } from '../../utils/id';
import { formatCents } from '../../utils/money';
import { BottomSheet } from '../common/BottomSheet';
import { CategoryIcon } from '../common/CategoryIcon';
import { SegmentedControl } from '../common/SegmentedControl';

interface ImportWizardSheetProps {
  open: boolean;
  onClose: () => void;
}

export const ImportWizardSheet: React.FC<ImportWizardSheetProps> = ({ open, onClose }) => {
  const {
    data,
    activeTransactions,
    activeCategories,
    categoryMap,
    commitImportBatch,
    undoImportBatch,
    showToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'import' | 'history'>('import');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string>('');
  const [preview, setPreview] = useState<ImportParsePreview | null>(null);
  const [candidates, setCandidates] = useState<ParsedImportCandidate[]>([]);
  const [unmatched, setUnmatched] = useState<UnmatchedSourceCategory[]>([]);
  const [showNeutrals, setShowNeutrals] = useState(false);

  const resetWizard = () => {
    setPreview(null);
    setCandidates([]);
    setUnmatched([]);
    setError('');
    setShowNeutrals(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setError('');
    try {
      const result = await parseExternalBillFile({
        file,
        existingTransactions: activeTransactions,
        categories: activeCategories,
      });
      setPreview(result);
      setCandidates(result.candidates);
      setUnmatched(result.unmatchedCategories);
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析文件失败，请检查文件格式');
    } finally {
      setParsing(false);
    }
  };

  const selectedCount = useMemo(
    () => candidates.filter((c) => c.selected).length,
    [candidates]
  );

  const neutralCount = useMemo(
    () => candidates.filter((c) => c.isNeutral && !c.isDuplicate).length,
    [candidates]
  );

  const duplicateCount = useMemo(
    () => candidates.filter((c) => c.isDuplicate).length,
    [candidates]
  );

  const handleUpdateUnmatched = (
    idx: number,
    patch: Partial<Pick<UnmatchedSourceCategory, 'mappedCategoryId' | 'createNew'>>
  ) => {
    const target = unmatched[idx];
    if (!target) return;
    const nextItem = { ...target, ...patch };
    setUnmatched((prev) => prev.map((u, i) => (i === idx ? nextItem : u)));

    if (patch.mappedCategoryId) {
      setCandidates((prev) =>
        prev.map((c) =>
          c.type === target.type && c.sourceCategory === target.sourceName
            ? { ...c, suggestedCategoryId: patch.mappedCategoryId! }
            : c
        )
      );
    }
  };

  const handleToggleAllNeutrals = (include: boolean) => {
    setCandidates((prev) =>
      prev.map((c) => (c.isNeutral && !c.isDuplicate ? { ...c, selected: include } : c))
    );
  };

  const handleConfirmImport = () => {
    if (!preview) return;

    // Create any newly requested categories from unmatched source categories
    const now = Date.now();
    const newCategories: Category[] = [];
    const newCatIdByKey = new Map<string, string>();
    let orderCursor = activeCategories.length + 1;

    for (const item of unmatched) {
      if (!item.createNew) continue;
      const newId = createId('cat');
      const color =
        CATEGORY_COLOR_PALETTE[(orderCursor + newCategories.length) % CATEGORY_COLOR_PALETTE.length];
      newCategories.push({
        id: newId,
        type: item.type,
        name: item.sourceName.slice(0, 8),
        icon: item.type === 'income' ? 'coins' : 'shopping-bag',
        color,
        sortOrder: orderCursor++,
        isDefault: false,
        archived: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
      newCatIdByKey.set(`${item.type}:${item.sourceName}`, newId);
    }

    const finalCandidates = candidates.map((c) => {
      const overrideId = newCatIdByKey.get(`${c.type}:${c.sourceCategory}`);
      return overrideId ? { ...c, suggestedCategoryId: overrideId } : c;
    });

    const allCats = [...activeCategories, ...newCategories];
    const payload = buildImportCommitPayload({
      preview,
      candidates: finalCandidates,
      categories: allCats,
    });

    if (payload.transactions.length === 0) {
      showToast('没有可写入的选中账单');
      return;
    }

    commitImportBatch({
      batch: payload.batch,
      transactions: payload.transactions,
      newCategories,
    });

    resetWizard();
    setTab('history');
  };

  const displayRows = useMemo(() => {
    return candidates
      .filter((c) => (showNeutrals ? true : !c.isNeutral || c.selected))
      .slice(0, 80);
  }, [candidates, showNeutrals]);

  const batches = data.importBatches;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        resetWizard();
        onClose();
      }}
      title="一键导入外部账单"
      subtitle="支持微信、支付宝、钱迹、鲨鱼、一木、Timi 及通用表格"
      maxHeightClass="max-h-[92dvh]"
    >
      <div className="px-4 pt-3 pb-2 shrink-0">
        <SegmentedControl
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'import', label: '智能导入向导' },
            { value: 'history', label: `导入批次（${batches.length}）` },
          ]}
          className="w-full"
        />
      </div>

      {tab === 'history' ? (
        <div className="flex-1 ios-scroll px-4 py-3 space-y-3">
          {batches.length === 0 ? (
            <div className="ios-card px-5 py-10 text-center text-[13.5px] text-[#8E8E93]">
              <History size={24} className="mx-auto mb-2 opacity-50" />
              暂无外部导入记录
            </div>
          ) : (
            batches.map((batch) => {
              const isUndone = Boolean(batch.undoneAt);
              return (
                <div
                  key={batch.id}
                  className={`ios-card p-4 space-y-2 ${isUndone ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14.5px] font-semibold text-[#1C1C1E] dark:text-white">
                          {batch.sourceLabel}
                        </span>
                        {isUndone && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/[0.06] dark:bg-white/[0.1] text-[#8E8E93]">
                            已撤销
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#8E8E93] truncate mt-0.5">
                        {batch.fileName}
                      </div>
                      <div className="text-[11.5px] text-[#AEAEB2] tabular-nums mt-0.5">
                        {new Date(batch.createdAt).toLocaleString()} · 导入 {batch.importedCount} 笔
                        {batch.skippedDuplicateCount > 0
                          ? ` · 去重 ${batch.skippedDuplicateCount} 笔`
                          : ''}
                        {batch.skippedNeutralCount > 0
                          ? ` · 过滤中性 ${batch.skippedNeutralCount} 笔`
                          : ''}
                      </div>
                    </div>

                    {!isUndone && (
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `确定一键撤销这批导入的 ${batch.importedCount} 笔账单吗？`
                            )
                          ) {
                            undoImportBatch(batch.id);
                          }
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FF3B30]/12 text-[#FF3B30] text-[12px] font-semibold active:scale-[0.95] transition-transform"
                      >
                        <RotateCcw size={12.5} />
                        撤销整批
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : !preview ? (
        /* Step 1: File Picker */
        <div className="flex-1 ios-scroll px-4 py-4 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.json,text/csv,application/json"
            onChange={handleFileSelected}
            className="hidden"
          />

          <button
            type="button"
            disabled={parsing}
            onClick={() => fileInputRef.current?.click()}
            className="w-full ios-card px-5 py-9 border-2 border-dashed border-[#007AFF]/30 flex flex-col items-center justify-center text-center active:scale-[0.99] transition-transform"
          >
            <div className="w-14 h-14 rounded-full bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center mb-3">
              {parsing ? <Sparkles size={24} className="animate-pulse" /> : <Upload size={24} />}
            </div>
            <div className="text-[16px] font-semibold text-[#1C1C1E] dark:text-white">
              {parsing ? '正在智能识别格式与分类...' : '点击选择账单文件'}
            </div>
            <p className="text-[12.5px] text-[#8E8E93] mt-1.5 max-w-[280px] leading-relaxed">
              支持 <strong className="text-[#3A3A3C] dark:text-[#D1D1D6]">.csv / .xlsx / .xls / .json</strong>，自动解决支付宝 GBK 乱码与跳过顶部汇总行
            </p>
          </button>

          {error && (
            <div className="px-4 py-3 rounded-[14px] bg-[#FF3B30]/12 text-[#FF3B30] text-[13px]">
              {error}
            </div>
          )}

          <div className="ios-card p-4 space-y-2.5 text-[12.5px] text-[#636366] dark:text-[#AEAEB2]">
            <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white">
              <FileSpreadsheet size={16} className="text-[#007AFF]" />
              智能识别能力
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>自动识别微信支付、支付宝、钱迹、鲨鱼记账、一木记账、Timi 及通用表格。</li>
              <li>自动检测 UTF-8 / GB18030(GBK) 编码，彻底告别中文乱码。</li>
              <li>内置高频中文商户关键词引擎，无分类的微信/支付宝流水也能自动归类。</li>
              <li>自动排除余额宝转入、零钱提现、信用卡还款等中性交易（预览页可手动恢复）。</li>
              <li>交易单号 + 交易指纹双重防重复，并支持导入后整批一键撤销。</li>
            </ul>
          </div>
        </div>
      ) : (
        /* Step 2: Preview + Mapping + Confirm */
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 ios-scroll px-4 py-3 space-y-3.5">
            {/* Recognition Summary Card */}
            <div className="ios-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[#007AFF]/12 text-[#007AFF]">
                      {preview.sourceLabel}
                    </span>
                    <span className="text-[11.5px] text-[#8E8E93]">{preview.encoding}</span>
                  </div>
                  <div className="text-[12px] text-[#8E8E93] mt-1 truncate max-w-[230px]">
                    {preview.fileName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="text-[12.5px] font-medium text-[#007AFF] active:opacity-70"
                >
                  重选文件
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.07] text-center">
                <div>
                  <div className="text-[20px] font-bold tabular-nums text-[#007AFF]">
                    {selectedCount}
                  </div>
                  <div className="text-[11px] text-[#8E8E93]">待导入笔数</div>
                </div>
                <div>
                  <div className="text-[20px] font-bold tabular-nums text-[#FF9F0A]">
                    {duplicateCount}
                  </div>
                  <div className="text-[11px] text-[#8E8E93]">自动去重</div>
                </div>
                <div>
                  <div className="text-[20px] font-bold tabular-nums text-[#8E8E93]">
                    {neutralCount}
                  </div>
                  <div className="text-[11px] text-[#8E8E93]">中性已排除</div>
                </div>
              </div>

              {neutralCount > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-black/[0.05] dark:border-white/[0.07] text-[12px]">
                  <button
                    type="button"
                    onClick={() => setShowNeutrals((v) => !v)}
                    className="text-[#007AFF] font-medium"
                  >
                    {showNeutrals ? '隐藏中性/不计收支记录' : `查看 ${neutralCount} 笔已排除的中性记录`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const anyUnselected = candidates.some((c) => c.isNeutral && !c.isDuplicate && !c.selected);
                      handleToggleAllNeutrals(anyUnselected);
                      setShowNeutrals(true);
                    }}
                    className="text-[#8E8E93] underline"
                  >
                    全部恢复/排除
                  </button>
                </div>
              )}
            </div>

            {/* Unmatched Source Categories Quick Mapper */}
            {unmatched.length > 0 && (
              <div className="ios-card p-4 space-y-2.5">
                <div className="text-[13.5px] font-semibold text-[#1C1C1E] dark:text-white">
                  未匹配分类快速归类（{unmatched.length}）
                </div>
                <div className="space-y-2.5">
                  {unmatched.map((item, idx) => {
                    const typeCats = activeCategories.filter((c) => c.type === item.type);
                    return (
                      <div
                        key={`${item.type}:${item.sourceName}`}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[12px] bg-[#F8F8FA] dark:bg-[#242426]"
                      >
                        <div className="text-[13px] font-medium text-[#1C1C1E] dark:text-white">
                          {item.sourceName}{' '}
                          <span className="text-[11.5px] text-[#8E8E93]">({item.count}笔)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            disabled={item.createNew}
                            value={item.mappedCategoryId}
                            onChange={(e) =>
                              handleUpdateUnmatched(idx, {
                                mappedCategoryId: e.target.value,
                                createNew: false,
                              })
                            }
                            className="h-8 px-2 rounded-[9px] bg-white dark:bg-[#1C1C1E] text-[12.5px] text-[#1C1C1E] dark:text-white ring-1 ring-black/[0.08] dark:ring-white/[0.1]"
                          >
                            {typeCats.map((c) => (
                              <option key={c.id} value={c.id}>
                                → {c.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateUnmatched(idx, { createNew: !item.createNew })
                            }
                            className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium ${
                              item.createNew
                                ? 'bg-[#34C759] text-white'
                                : 'bg-[#007AFF]/10 text-[#007AFF]'
                            }`}
                          >
                            {item.createNew ? '将新建分类' : '+ 新建'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Preview Row List */}
            <div className="ios-card overflow-hidden">
              <div className="px-4 py-2.5 border-b border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#1C1C1E] dark:text-white">
                  预览明细{candidates.length > 80 ? `（展示前 80 / 共 ${candidates.length} 笔）` : ''}
                </span>
                <span className="text-[11.5px] text-[#8E8E93]">可勾选或改分类</span>
              </div>

              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                {displayRows.map((row) => {
                  const cat = categoryMap.get(row.suggestedCategoryId);
                  const typeCats = activeCategories.filter((c) => c.type === row.type);
                  return (
                    <div
                      key={row.tempId}
                      className={`px-3.5 py-2.5 flex items-center gap-2.5 ${
                        !row.selected ? 'opacity-50' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCandidates((prev) =>
                            prev.map((c) =>
                              c.tempId === row.tempId ? { ...c, selected: !c.selected } : c
                            )
                          )
                        }
                        aria-label="切换选中"
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          row.selected
                            ? 'bg-[#007AFF] text-white'
                            : 'ring-1 ring-black/20 dark:ring-white/25'
                        }`}
                      >
                        {row.selected && <Check size={12} strokeWidth={3} />}
                      </button>

                      <CategoryIcon
                        icon={cat?.icon || 'more-horizontal'}
                        color={cat?.color || '#636366'}
                        size="xs"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-medium text-[#1C1C1E] dark:text-white truncate">
                            {row.note || row.merchant || cat?.name || '未命名'}
                          </span>
                          {row.isDuplicate && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#FF9F0A]/15 text-[#FF9F0A] shrink-0">
                              重复
                            </span>
                          )}
                          {row.isNeutral && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-black/[0.07] dark:bg-white/[0.12] text-[#8E8E93] shrink-0">
                              {row.neutralReason || '中性'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] tabular-nums text-[#8E8E93]">
                            {row.date} {row.time}
                          </span>
                          <select
                            value={row.suggestedCategoryId}
                            onChange={(e) =>
                              setCandidates((prev) =>
                                prev.map((c) =>
                                  c.tempId === row.tempId
                                    ? { ...c, suggestedCategoryId: e.target.value }
                                    : c
                                )
                              )
                            }
                            className="text-[11px] bg-transparent text-[#007AFF] font-medium focus:outline-none"
                          >
                            {typeCats.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div
                        className={`text-[13.5px] font-semibold tabular-nums shrink-0 ${
                          row.type === 'income'
                            ? 'text-[#34C759]'
                            : 'text-[#1C1C1E] dark:text-white'
                        }`}
                      >
                        {row.type === 'income' ? '+' : '-'}¥{formatCents(row.amountCents)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-[#1C1C1E] border-t border-black/[0.06] dark:border-white/[0.08] shrink-0">
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirmImport}
              className={`w-full h-12 rounded-[14px] font-semibold text-[15.5px] transition-transform ${
                selectedCount > 0
                  ? 'bg-[#007AFF] text-white active:scale-[0.98]'
                  : 'bg-black/10 dark:bg-white/10 text-[#8E8E93] cursor-not-allowed'
              }`}
            >
              确认导入 {selectedCount} 笔账单
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};
