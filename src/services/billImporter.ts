import type {
  Category,
  ImportBatch,
  Transaction,
  TransactionSource,
  TransactionType,
} from '../types/models';
import { pad2, toOccurredAtMs } from '../utils/date';
import { createId } from '../utils/id';
import { parseYuanToCents } from '../utils/money';
import { autoCategorize } from './autoCategorizer';

export interface ParsedImportCandidate {
  tempId: string;
  type: TransactionType;
  amountCents: number;
  date: string;
  time: string;
  merchant: string;
  note: string;
  sourceCategory: string;
  suggestedCategoryId: string;
  matchedBy: 'exact' | 'synonym' | 'keyword' | 'fallback';
  externalId?: string;
  fingerprint: string;
  isDuplicate: boolean;
  isNeutral: boolean;
  neutralReason?: string;
  /** User toggle in preview: defaults to !isDuplicate && !isNeutral */
  selected: boolean;
}

export interface UnmatchedSourceCategory {
  sourceName: string;
  type: TransactionType;
  count: number;
  mappedCategoryId: string;
  createNew: boolean;
}

export interface ImportParsePreview {
  fileName: string;
  detectedSource: TransactionSource;
  sourceLabel: string;
  encoding: string;
  totalRowsScanned: number;
  candidates: ParsedImportCandidate[];
  unmatchedCategories: UnmatchedSourceCategory[];
  duplicateCount: number;
  neutralCount: number;
  readyCount: number;
}

const SOURCE_LABELS: Record<TransactionSource, string> = {
  manual: '手动记账',
  recurring: '周期固定',
  wechat: '微信支付账单',
  alipay: '支付宝账单',
  qianji: '钱迹账单',
  shark: '鲨鱼记账',
  yimu: '一木记账',
  timi: 'Timi 记账',
  csv: '通用 CSV 表格',
  excel: '通用 Excel 表格',
  json: 'JSON 账单文件',
};

/**
 * Decode raw file bytes with strict UTF-8 detection falling back to GB18030 (superset of GBK).
 * Solves Alipay CSV Chinese mojibake cleanly in browser & Node.
 */
export function decodeBytesWithAutoEncoding(buffer: ArrayBuffer): {
  text: string;
  encoding: string;
} {
  const bytes = new Uint8Array(buffer);

  // Check UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const text = new TextDecoder('utf-8').decode(bytes.subarray(3));
    return { text, encoding: 'UTF-8 (BOM)' };
  }

  // Try strict UTF-8 decoding first
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, encoding: 'UTF-8' };
  } catch {
    // Fall back to GB18030 (handles GBK / GB2312 / GB18030 seamlessly)
    try {
      const text = new TextDecoder('gb18030').decode(bytes);
      return { text, encoding: 'GB18030 / GBK' };
    } catch {
      const text = new TextDecoder('utf-8').decode(bytes);
      return { text, encoding: 'UTF-8 (宽松)' };
    }
  }
}

/**
 * RFC-4180 compliant CSV parser supporting quotes, escaped quotes, embedded commas & CRLF/LF.
 */
export function parseCSVRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.length > 0));
}

function normalizeHeader(cell: string): string {
  return cell.replace(/[\s\uFEFF\u3000"'`]/g, '').toLowerCase();
}

export function buildTransactionFingerprint(params: {
  date: string;
  time: string;
  type: TransactionType;
  amountCents: number;
  merchant?: string;
  note?: string;
}): string {
  const normText = `${params.merchant || ''}|${params.note || ''}`
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, '')
    .slice(0, 48);
  return `${params.date}|${params.time}|${params.type}|${params.amountCents}|${normText}`;
}

/**
 * Parse diverse date/time formats into { date: 'YYYY-MM-DD', time: 'HH:mm' }.
 */
export function parseFlexibleDateTime(raw: unknown): { date: string; time: string } | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return {
      date: `${raw.getFullYear()}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`,
      time: `${pad2(raw.getHours())}:${pad2(raw.getMinutes())}`,
    };
  }

  // Excel serial date number
  if (typeof raw === 'number' && raw > 25569 && raw < 80000) {
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    // Adjust Excel local serial to avoid timezone drift by reading UTC components
    return {
      date: `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`,
      time: `${pad2(dt.getUTCHours())}:${pad2(dt.getUTCMinutes())}`,
    };
  }

  const str = String(raw ?? '').trim();
  if (!str) return null;

  // Pattern: YYYY-MM-DD HH:mm(:ss) or YYYY/M/D H:m(:s) or YYYY年M月D日 HH:mm
  const match = str.match(
    /(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})[日\sT]*?(?:(\d{1,2}):(\d{1,2})(?::\d{1,2})?)?/
  );
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);
    const hour = match[4] ? Math.min(23, parseInt(match[4], 10)) : 12;
    const min = match[5] ? Math.min(59, parseInt(match[5], 10)) : 0;
    if (year >= 1990 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        date: `${year}-${pad2(month)}-${pad2(day)}`,
        time: `${pad2(hour)}:${pad2(min)}`,
      };
    }
  }

  // Fallback native Date parse
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return {
      date: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
      time: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`,
    };
  }

  return null;
}

interface DetectedTableSpec {
  source: TransactionSource;
  headerRowIndex: number;
  columns: {
    date: number;
    time?: number;
    type?: number;
    amount: number;
    category?: number;
    merchant?: number;
    note?: number;
    status?: number;
    externalId?: number;
    txTypeText?: number;
  };
}

function findColumn(headers: string[], patterns: RegExp[]): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h) => pat.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

function detectTableStructure(
  rows: string[][],
  fileName: string,
  fallbackSource: TransactionSource
): DetectedTableSpec | null {
  const maxScan = Math.min(rows.length, 45);
  const fullPreamble = rows
    .slice(0, Math.min(rows.length, 25))
    .map((r) => r.join(' '))
    .join('\n');

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i];
    if (row.length < 3) continue;
    const norm = row.map(normalizeHeader);

    // 1. Alipay CSV (check before WeChat because modern Alipay also includes 交易时间/交易对方/收/支/金额)
    if (
      norm.some((h) => h === '交易时间' || h === '交易创建时间' || h === '付款时间') &&
      (norm.includes('交易分类') ||
        norm.includes('商品说明') ||
        norm.includes('商品名称') ||
        norm.includes('交易订单号') ||
        fullPreamble.includes('支付宝')) &&
      norm.some((h) => h.startsWith('金额') || h === '金额（元）')
    ) {
      return {
        source: 'alipay',
        headerRowIndex: i,
        columns: {
          date: findColumn(norm, [/^交易时间$/, /^付款时间$/, /^交易创建时间$/]),
          category: findColumn(norm, [/^交易分类$/]),
          merchant: findColumn(norm, [/^交易对方$/]),
          note: findColumn(norm, [/^商品说明$/, /^商品名称$/, /^备注$/]),
          type: findColumn(norm, [/^收\/支$/, /^收支$/, /^资金状态$/]),
          amount: findColumn(norm, [/^金额/, /^金额（元）$/, /^金额\(元\)$/]),
          status: findColumn(norm, [/^交易状态$/]),
          externalId: findColumn(norm, [/交易订单号/, /交易号/, /商家订单号/]),
        },
      };
    }

    // 2. WeChat Pay CSV/XLSX
    if (
      norm.includes('交易时间') &&
      norm.includes('交易对方') &&
      (norm.includes('交易类型') || norm.includes('支付方式') || fullPreamble.includes('微信支付')) &&
      (norm.includes('收/支') || norm.includes('收支')) &&
      norm.some((h) => h.startsWith('金额'))
    ) {
      return {
        source: 'wechat',
        headerRowIndex: i,
        columns: {
          date: norm.indexOf('交易时间'),
          txTypeText: norm.indexOf('交易类型'),
          merchant: norm.indexOf('交易对方'),
          note: findColumn(norm, [/^商品$/, /商品说明/, /备注/]),
          type: findColumn(norm, [/^收\/支$/, /^收支$/]),
          amount: findColumn(norm, [/^金额/]),
          status: findColumn(norm, [/当前状态/, /交易状态/]),
          externalId: findColumn(norm, [/交易单号/, /商户单号/]),
        },
      };
    }

    // 3. Popular Chinese bookkeeping apps (钱迹 / 鲨鱼记账 / 一木记账 / Timi) & Generic CSV/Excel
    const dateCol = findColumn(norm, [
      /^时间$/,
      /^日期$/,
      /^记账时间$/,
      /^交易时间$/,
      /^消费日期$/,
      /^date$/,
      /^datetime$/,
      /^occurredat$/,
    ]);
    const amountCol = findColumn(norm, [
      /^金额$/,
      /^金额\(元\)$/,
      /^金额（元）$/,
      /^收支金额$/,
      /^消费金额$/,
      /^amount$/,
      /^money$/,
      /^value$/,
    ]);

    if (dateCol >= 0 && amountCol >= 0) {
      let detected: TransactionSource = fallbackSource;
      const lowerName = fileName.toLowerCase();
      if (lowerName.includes('qianji') || lowerName.includes('钱迹') || norm.includes('账单图片')) {
        detected = 'qianji';
      } else if (lowerName.includes('shark') || lowerName.includes('鲨鱼')) {
        detected = 'shark';
      } else if (lowerName.includes('yimu') || lowerName.includes('一木') || norm.includes('来源账本')) {
        detected = 'yimu';
      } else if (lowerName.includes('timi') || fullPreamble.includes('Timi')) {
        detected = 'timi';
      } else if (fullPreamble.includes('微信支付')) {
        detected = 'wechat';
      } else if (fullPreamble.includes('支付宝')) {
        detected = 'alipay';
      }

      return {
        source: detected,
        headerRowIndex: i,
        columns: {
          date: dateCol,
          time: findColumn(norm, [/^具体时间$/, /^时分$/, /^time$/]),
          type: findColumn(norm, [/^类型$/, /^收支类型$/, /^收\/支$/, /^收支$/, /^方向$/, /^type$/]),
          amount: amountCol,
          category: findColumn(norm, [
            /^分类$/,
            /^类别$/,
            /^一级分类$/,
            /^账单分类$/,
            /^交易分类$/,
            /^category$/,
          ]),
          merchant: findColumn(norm, [/^商户$/, /^商家$/, /^交易对方$/, /^merchant$/]),
          note: findColumn(norm, [/^备注$/, /^说明$/, /^描述$/, /^商品$/, /^商品说明$/, /^note$/, /^remark$/]),
          status: findColumn(norm, [/^状态$/, /^交易状态$/, /^当前状态$/]),
          externalId: findColumn(norm, [/^单号$/, /^订单号$/, /^交易单号$/, /^externalid$/, /^id$/]),
        },
      };
    }
  }

  return null;
}

const NEUTRAL_KEYWORDS =
  /不计收支|中性交易|内部转账|账户互转|余额宝|零钱通|零钱提现|零钱充值|信用卡还款|花呗还款|白条还款|借呗|还借款|提现|转入余额宝|转出余额宝|亲属卡还款|理财买入|理财赎回|基金申购|基金赎回|定期转入|储蓄转入/i;

const CLOSED_STATUS_KEYWORDS = /交易关闭|已关闭|已撤回|已全额退款|支付失败|失败/i;

function evaluateRowDirectionAndNeutrality(params: {
  rawTypeText: string;
  rawAmountText: string;
  statusText: string;
  txTypeText: string;
  merchant: string;
  note: string;
  sourceCategory: string;
}): {
  type: TransactionType;
  isNeutral: boolean;
  neutralReason?: string;
} {
  const { rawTypeText, rawAmountText, statusText, txTypeText, merchant, note, sourceCategory } =
    params;

  const combined = `${rawTypeText} ${txTypeText} ${sourceCategory} ${merchant} ${note}`;

  if (statusText && CLOSED_STATUS_KEYWORDS.test(statusText)) {
    return {
      type: 'expense',
      isNeutral: true,
      neutralReason: `状态：${statusText}`,
    };
  }

  const trimmedType = rawTypeText.trim();
  if (
    trimmedType === '/' ||
    trimmedType === '不计收支' ||
    trimmedType === '中性交易' ||
    trimmedType === '转账' ||
    trimmedType === '其他' ||
    /不计收支|中性|内部转账|还款|提现|充值/.test(trimmedType)
  ) {
    return {
      type: 'expense',
      isNeutral: true,
      neutralReason: trimmedType === '/' ? '微信中性/内部流转' : trimmedType,
    };
  }

  let type: TransactionType = 'expense';
  if (/收入|转入|收款|income|\+/i.test(trimmedType)) {
    type = 'income';
  } else if (/支出|付款|消费|expense/i.test(trimmedType)) {
    type = 'expense';
  } else if (rawAmountText.trim().startsWith('+')) {
    type = 'income';
  } else if (rawAmountText.trim().startsWith('-')) {
    type = 'expense';
  }

  if (NEUTRAL_KEYWORDS.test(combined)) {
    const match = combined.match(NEUTRAL_KEYWORDS);
    return {
      type,
      isNeutral: true,
      neutralReason: match ? `中性交易（${match[0]}）` : '不计收支',
    };
  }

  return { type, isNeutral: false };
}

function buildExistingDedupSets(existingTransactions: Transaction[]): {
  externalIds: Set<string>;
  fingerprints: Set<string>;
} {
  const externalIds = new Set<string>();
  const fingerprints = new Set<string>();
  for (const tx of existingTransactions) {
    if (tx.deletedAt) continue;
    if (tx.externalId) externalIds.add(tx.externalId.trim());
    if (tx.fingerprint) {
      fingerprints.add(tx.fingerprint);
    } else {
      fingerprints.add(
        buildTransactionFingerprint({
          date: tx.date,
          time: tx.time,
          type: tx.type,
          amountCents: tx.amountCents,
          merchant: tx.merchant,
          note: tx.note,
        })
      );
    }
  }
  return { externalIds, fingerprints };
}

function buildPreviewFromRows(params: {
  rows: string[][];
  fileName: string;
  encoding: string;
  fallbackSource: TransactionSource;
  existingTransactions: Transaction[];
  categories: Category[];
}): ImportParsePreview {
  const { rows, fileName, encoding, fallbackSource, existingTransactions, categories } = params;

  const spec = detectTableStructure(rows, fileName, fallbackSource);
  if (!spec) {
    throw new Error(
      '未能识别表头列，请确认文件包含「日期/时间」与「金额」列（支持微信、支付宝、钱迹、鲨鱼、一木、Timi 及通用表格）'
    );
  }

  const dedup = buildExistingDedupSets(existingTransactions);
  const seenExternalIds = new Set<string>();
  const seenFingerprints = new Set<string>();

  const candidates: ParsedImportCandidate[] = [];
  const unmatchedMap = new Map<string, UnmatchedSourceCategory>();
  const dataRows = rows.slice(spec.headerRowIndex + 1);

  for (const row of dataRows) {
    if (!row || row.length < 2) continue;

    const rawDateCell = row[spec.columns.date] ?? '';
    const rawTimeCell =
      spec.columns.time !== undefined && spec.columns.time >= 0 ? row[spec.columns.time] ?? '' : '';
    const dt = parseFlexibleDateTime(rawTimeCell ? `${rawDateCell} ${rawTimeCell}` : rawDateCell);
    if (!dt) continue;

    const rawAmountText = (row[spec.columns.amount] ?? '').trim();
    const parsedCents = Math.abs(parseYuanToCents(rawAmountText));
    if (parsedCents <= 0) continue;

    const rawTypeText =
      spec.columns.type !== undefined && spec.columns.type >= 0 ? row[spec.columns.type] ?? '' : '';
    const sourceCategory =
      spec.columns.category !== undefined && spec.columns.category >= 0
        ? (row[spec.columns.category] ?? '').trim()
        : '';
    const merchant =
      spec.columns.merchant !== undefined && spec.columns.merchant >= 0
        ? (row[spec.columns.merchant] ?? '').trim()
        : '';
    const rawNote =
      spec.columns.note !== undefined && spec.columns.note >= 0
        ? (row[spec.columns.note] ?? '').trim()
        : '';
    const txTypeText =
      spec.columns.txTypeText !== undefined && spec.columns.txTypeText >= 0
        ? (row[spec.columns.txTypeText] ?? '').trim()
        : '';
    const statusText =
      spec.columns.status !== undefined && spec.columns.status >= 0
        ? (row[spec.columns.status] ?? '').trim()
        : '';
    const externalIdRaw =
      spec.columns.externalId !== undefined && spec.columns.externalId >= 0
        ? (row[spec.columns.externalId] ?? '').replace(/^[\t'"`]+|[\t'"`]+$/g, '').trim()
        : '';

    const { type, isNeutral, neutralReason } = evaluateRowDirectionAndNeutrality({
      rawTypeText,
      rawAmountText,
      statusText,
      txTypeText,
      merchant,
      note: rawNote,
      sourceCategory,
    });

    // Build clean human-readable note
    let cleanNote = rawNote === '/' ? '' : rawNote;
    if (!cleanNote && merchant && merchant !== '/') {
      cleanNote = merchant;
    } else if (cleanNote && merchant && merchant !== '/' && !cleanNote.includes(merchant)) {
      cleanNote = `${merchant} · ${cleanNote}`;
    }

    const catResult = autoCategorize({
      type,
      sourceCategory,
      merchant,
      note: cleanNote,
      categories,
    });

    const fingerprint = buildTransactionFingerprint({
      date: dt.date,
      time: dt.time,
      type,
      amountCents: parsedCents,
      merchant,
      note: cleanNote,
    });

    const isDuplicate =
      (Boolean(externalIdRaw) &&
        (dedup.externalIds.has(externalIdRaw) || seenExternalIds.has(externalIdRaw))) ||
      dedup.fingerprints.has(fingerprint) ||
      seenFingerprints.has(fingerprint);

    if (externalIdRaw) seenExternalIds.add(externalIdRaw);
    seenFingerprints.add(fingerprint);

    if (
      sourceCategory &&
      sourceCategory !== '/' &&
      catResult.matchedBy === 'fallback' &&
      !isNeutral
    ) {
      const key = `${type}:${sourceCategory}`;
      const existingUnmatched = unmatchedMap.get(key);
      if (existingUnmatched) {
        existingUnmatched.count++;
      } else {
        unmatchedMap.set(key, {
          sourceName: sourceCategory,
          type,
          count: 1,
          mappedCategoryId: catResult.categoryId,
          createNew: false,
        });
      }
    }

    candidates.push({
      tempId: createId('imp'),
      type,
      amountCents: parsedCents,
      date: dt.date,
      time: dt.time,
      merchant: merchant === '/' ? '' : merchant,
      note: cleanNote,
      sourceCategory,
      suggestedCategoryId: catResult.categoryId,
      matchedBy: catResult.matchedBy,
      externalId: externalIdRaw || undefined,
      fingerprint,
      isDuplicate,
      isNeutral,
      neutralReason,
      selected: !isDuplicate && !isNeutral,
    });
  }

  return summarizePreview({
    fileName,
    detectedSource: spec.source,
    encoding,
    totalRowsScanned: dataRows.length,
    candidates,
    unmatchedCategories: Array.from(unmatchedMap.values()),
  });
}

function summarizePreview(params: {
  fileName: string;
  detectedSource: TransactionSource;
  encoding: string;
  totalRowsScanned: number;
  candidates: ParsedImportCandidate[];
  unmatchedCategories: UnmatchedSourceCategory[];
}): ImportParsePreview {
  const duplicateCount = params.candidates.filter((c) => c.isDuplicate).length;
  const neutralCount = params.candidates.filter((c) => c.isNeutral && !c.isDuplicate).length;
  const readyCount = params.candidates.filter((c) => c.selected).length;

  return {
    fileName: params.fileName,
    detectedSource: params.detectedSource,
    sourceLabel: SOURCE_LABELS[params.detectedSource] || '外部账单',
    encoding: params.encoding,
    totalRowsScanned: params.totalRowsScanned,
    candidates: params.candidates,
    unmatchedCategories: params.unmatchedCategories,
    duplicateCount,
    neutralCount,
    readyCount,
  };
}

/**
 * Parse a JSON external bill file (supports 轻记 JSON export or generic JSON array of records).
 */
export function parseJSONBillText(params: {
  text: string;
  fileName: string;
  existingTransactions: Transaction[];
  categories: Category[];
}): ImportParsePreview {
  const parsed = JSON.parse(params.text);
  const rawItems: Record<string, unknown>[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.transactions)
      ? parsed.transactions
      : Array.isArray(parsed?.records)
        ? parsed.records
        : Array.isArray(parsed?.data)
          ? parsed.data
          : [];

  if (rawItems.length === 0) {
    throw new Error('JSON 文件中未找到可导入的账单记录');
  }

  const dedup = buildExistingDedupSets(params.existingTransactions);
  const seenExternalIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const candidates: ParsedImportCandidate[] = [];
  const unmatchedMap = new Map<string, UnmatchedSourceCategory>();

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    if ((item as { deletedAt?: number | null }).deletedAt) continue;

    const rawAmountCents =
      typeof item.amountCents === 'number'
        ? Math.abs(Math.round(item.amountCents))
        : Math.abs(parseYuanToCents(String(item.amount ?? item.money ?? item.value ?? '0')));
    if (rawAmountCents <= 0) continue;

    const dt =
      typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
        ? {
            date: item.date,
            time:
              typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time)
                ? item.time
                : '12:00',
          }
        : parseFlexibleDateTime(item.occurredAt ?? item.date ?? item.datetime ?? item.time);
    if (!dt) continue;

    const rawTypeStr = String(item.type ?? item.direction ?? 'expense');
    const type: TransactionType = /income|收入/i.test(rawTypeStr) ? 'income' : 'expense';
    const merchant = String(item.merchant ?? '').trim();
    const note = String(item.note ?? item.remark ?? item.description ?? '').trim();
    const sourceCategory = String(
      item.categoryName ??
        (item.categorySnapshot as { name?: string } | undefined)?.name ??
        item.category ??
        ''
    ).trim();

    let suggestedCategoryId: string;
    let matchedBy: 'exact' | 'synonym' | 'keyword' | 'fallback' = 'fallback';

    if (
      typeof item.categoryId === 'string' &&
      params.categories.some((c) => c.id === item.categoryId && !c.deletedAt)
    ) {
      suggestedCategoryId = item.categoryId;
      matchedBy = 'exact';
    } else {
      const catRes = autoCategorize({
        type,
        sourceCategory,
        merchant,
        note,
        categories: params.categories,
      });
      suggestedCategoryId = catRes.categoryId;
      matchedBy = catRes.matchedBy;
    }

    const externalId = item.externalId ? String(item.externalId).trim() : undefined;
    const fingerprint = buildTransactionFingerprint({
      date: dt.date,
      time: dt.time,
      type,
      amountCents: rawAmountCents,
      merchant,
      note,
    });

    const isDuplicate =
      (Boolean(externalId) &&
        (dedup.externalIds.has(externalId!) || seenExternalIds.has(externalId!))) ||
      dedup.fingerprints.has(fingerprint) ||
      seenFingerprints.has(fingerprint);

    if (externalId) seenExternalIds.add(externalId);
    seenFingerprints.add(fingerprint);

    if (sourceCategory && matchedBy === 'fallback') {
      const key = `${type}:${sourceCategory}`;
      const existing = unmatchedMap.get(key);
      if (existing) existing.count++;
      else {
        unmatchedMap.set(key, {
          sourceName: sourceCategory,
          type,
          count: 1,
          mappedCategoryId: suggestedCategoryId,
          createNew: false,
        });
      }
    }

    candidates.push({
      tempId: createId('imp'),
      type,
      amountCents: rawAmountCents,
      date: dt.date,
      time: dt.time,
      merchant,
      note,
      sourceCategory,
      suggestedCategoryId,
      matchedBy,
      externalId,
      fingerprint,
      isDuplicate,
      isNeutral: false,
      selected: !isDuplicate,
    });
  }

  return summarizePreview({
    fileName: params.fileName,
    detectedSource: 'json',
    encoding: 'UTF-8 (JSON)',
    totalRowsScanned: rawItems.length,
    candidates,
    unmatchedCategories: Array.from(unmatchedMap.values()),
  });
}

/**
 * Parse a CSV ArrayBuffer directly (exported for unit tests as well as UI).
 */
export function parseCSVBuffer(params: {
  buffer: ArrayBuffer;
  fileName: string;
  existingTransactions: Transaction[];
  categories: Category[];
}): ImportParsePreview {
  const { text, encoding } = decodeBytesWithAutoEncoding(params.buffer);
  const rows = parseCSVRows(text);
  return buildPreviewFromRows({
    rows,
    fileName: params.fileName,
    encoding,
    fallbackSource: 'csv',
    existingTransactions: params.existingTransactions,
    categories: params.categories,
  });
}

/**
 * Main entry point for importing .csv, .xlsx, .xls, or .json files in the browser.
 * Lazily imports SheetJS (`xlsx`) ONLY when an Excel file is chosen to keep main bundle tiny.
 */
export async function parseExternalBillFile(params: {
  file: File;
  existingTransactions: Transaction[];
  categories: Category[];
}): Promise<ImportParsePreview> {
  const { file, existingTransactions, categories } = params;
  const lower = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (lower.endsWith('.json')) {
    const { text } = decodeBytesWithAutoEncoding(buffer);
    return parseJSONBillText({
      text,
      fileName: file.name,
      existingTransactions,
      categories,
    });
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, { type: 'array', raw: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Excel 文件中没有读取到工作表');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    const rows = rawRows.map((r) => r.map((cell) => String(cell ?? '').trim()));
    return buildPreviewFromRows({
      rows,
      fileName: file.name,
      encoding: 'Excel 工作表',
      fallbackSource: 'excel',
      existingTransactions,
      categories,
    });
  }

  // Default: CSV / TXT
  return parseCSVBuffer({
    buffer,
    fileName: file.name,
    existingTransactions,
    categories,
  });
}

/**
 * Build finalized Transaction objects and ImportBatch metadata ready for committing to store.
 */
export function buildImportCommitPayload(params: {
  preview: ImportParsePreview;
  candidates: ParsedImportCandidate[];
  categories: Category[];
}): {
  batch: ImportBatch;
  transactions: Transaction[];
} {
  const { preview, candidates, categories } = params;
  const batchId = createId('batch');
  const now = Date.now();
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const selectedRows = candidates.filter((c) => c.selected);
  const transactions: Transaction[] = selectedRows.map((row, idx) => {
    const cat = catMap.get(row.suggestedCategoryId);
    return {
      id: createId('tx'),
      type: row.type,
      amountCents: row.amountCents,
      categoryId: row.suggestedCategoryId,
      categorySnapshot: cat
        ? { name: cat.name, icon: cat.icon, color: cat.color }
        : undefined,
      date: row.date,
      time: row.time,
      occurredAt: toOccurredAtMs(row.date, row.time),
      note: row.note,
      merchant: row.merchant || undefined,
      source: preview.detectedSource,
      externalId: row.externalId,
      fingerprint: row.fingerprint,
      importBatchId: batchId,
      createdAt: now + idx,
      updatedAt: now + idx,
      deletedAt: null,
    };
  });

  const batch: ImportBatch = {
    id: batchId,
    source: preview.detectedSource,
    sourceLabel: preview.sourceLabel,
    fileName: preview.fileName,
    importedCount: transactions.length,
    skippedDuplicateCount: candidates.filter((c) => c.isDuplicate && !c.selected).length,
    skippedNeutralCount: candidates.filter((c) => c.isNeutral && !c.selected).length,
    createdAt: now,
    undoneAt: null,
    updatedAt: now,
  };

  return { batch, transactions };
}
