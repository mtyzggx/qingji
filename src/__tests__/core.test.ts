import { describe, expect, it } from 'vitest';
import { createDefaultCategories } from '../config/defaultCategories';
import {
  computeMonthlyBudgetStatus,
  groupTransactionsByDay,
  sortTransactionsChronologically,
} from '../services/analytics';
import { autoCategorize } from '../services/autoCategorizer';
import {
  buildImportCommitPayload,
  buildTransactionFingerprint,
  parseCSVBuffer,
} from '../services/billImporter';
import { decodeBase64ToUtf8, encodeUtf8ToBase64 } from '../services/githubSync';
import { mergeStoreData } from '../services/mergeData';
import {
  computeDueOccurrences,
  materializeRecurringTransactions,
} from '../services/recurringEngine';
import { createEmptyStoreData } from '../services/storage';
import type { RecurringRule, Transaction } from '../types/models';
import { isFutureDateYMD, toOccurredAtMs } from '../utils/date';
import {
  evaluateExpressionToCents,
  formatCents,
  hasPendingExpression,
  parseYuanToCents,
} from '../utils/money';

describe('1. 金额精确计算（分整数运算，杜绝浮点误差）', () => {
  it('avoids 0.1 + 0.2 floating point drift', () => {
    expect(evaluateExpressionToCents('0.1+0.2')).toBe(30);
    expect(formatCents(evaluateExpressionToCents('0.1+0.2'))).toBe('0.30');
    expect(evaluateExpressionToCents('19.99+0.01-5.55')).toBe(1445);
    expect(formatCents(1445)).toBe('14.45');
  });

  it('parses formatted yuan strings with symbols, commas, and rounding', () => {
    expect(parseYuanToCents('¥1,234.56')).toBe(123456);
    expect(parseYuanToCents('￥88.5')).toBe(8850);
    expect(parseYuanToCents('12.345')).toBe(1235);
    expect(parseYuanToCents('12.344')).toBe(1234);
  });

  it('detects pending math expressions accurately', () => {
    expect(hasPendingExpression('128.5')).toBe(false);
    expect(hasPendingExpression('128.5+20')).toBe(true);
    expect(hasPendingExpression('100-12.5')).toBe(true);
  });
});

describe('2. 漏记补记归位排序、未来日期防护与预算计算', () => {
  it('places backdated entries into exact historical date groups sorted newest-first', () => {
    const txs: Transaction[] = [
      {
        id: 'tx_today',
        type: 'expense',
        amountCents: 3500,
        categoryId: 'cat_exp_food',
        date: '2026-12-20',
        time: '12:30',
        occurredAt: toOccurredAtMs('2026-12-20', '12:30'),
        note: '今日午饭',
        createdAt: 100,
        updatedAt: 100,
      },
      {
        id: 'tx_backdate_late',
        type: 'expense',
        amountCents: 4200,
        categoryId: 'cat_exp_transport',
        date: '2026-12-17',
        time: '19:00',
        occurredAt: toOccurredAtMs('2026-12-17', '19:00'),
        note: '补记晚间打车',
        createdAt: 300,
        updatedAt: 300,
      },
      {
        id: 'tx_backdate_early',
        type: 'expense',
        amountCents: 1800,
        categoryId: 'cat_exp_drink',
        date: '2026-12-17',
        time: '08:30',
        occurredAt: toOccurredAtMs('2026-12-17', '08:30'),
        note: '补记早咖啡',
        createdAt: 400,
        updatedAt: 400,
      },
    ];

    const sorted = sortTransactionsChronologically(txs);
    const groups = groupTransactionsByDay(sorted);

    expect(groups.map((g) => g.date)).toEqual(['2026-12-20', '2026-12-17']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['tx_backdate_late', 'tx_backdate_early']);
    expect(groups[1].expenseCents).toBe(6000);
  });

  it('guards future dates and computes daily remaining budget accurately', () => {
    expect(isFutureDateYMD('2026-12-21', '2026-12-20')).toBe(true);
    expect(isFutureDateYMD('2026-12-20', '2026-12-20')).toBe(false);
    expect(isFutureDateYMD('2026-12-15', '2026-12-20')).toBe(false);

    // Dec has 31 days; on Dec 20 there are 12 days remaining (20..31 inclusive)
    const status = computeMonthlyBudgetStatus('2026-12', 240000, 360000, '2026-12-20');
    expect(status.remainingDays).toBe(12);
    expect(status.remainingCents).toBe(120000);
    expect(status.dailyAvailableCents).toBe(10000); // ¥100/day
    expect(status.level).toBe('normal');

    const warning = computeMonthlyBudgetStatus('2026-12', 300000, 360000, '2026-12-20');
    expect(warning.level).toBe('warning');

    const exceeded = computeMonthlyBudgetStatus('2026-12', 400000, 360000, '2026-12-20');
    expect(exceeded.level).toBe('exceeded');
  });
});

describe('3. 外部账单导入（GBK/UTF-8 编码、微信/支付宝跳过表头、中性过滤、自动分类与防重复）', () => {
  const categories = createDefaultCategories();

  it('auto-categorizes Chinese synonyms and high-frequency merchants', () => {
    expect(
      autoCategorize({ type: 'expense', sourceCategory: '外卖', categories }).categoryId
    ).toBe('cat_exp_food');
    expect(
      autoCategorize({ type: 'expense', sourceCategory: '打车', categories }).categoryId
    ).toBe('cat_exp_transport');
    expect(
      autoCategorize({
        type: 'expense',
        merchant: '瑞幸咖啡(国贸店)',
        note: '生椰拿铁',
        categories,
      }).categoryId
    ).toBe('cat_exp_drink');
    expect(
      autoCategorize({
        type: 'expense',
        merchant: '滴滴出行',
        note: '快车订单',
        categories,
      }).categoryId
    ).toBe('cat_exp_transport');
  });

  it('parses WeChat Pay CSV with preamble lines, ¥ amounts, neutral filtering, and deduplication', () => {
    const wechatCsv = [
      '微信支付账单明细,,,,,,,,',
      '微信昵称：[轻记用户],,,,,,,,',
      '起始时间：[2026-12-01 00:00:00] 终止时间：[2026-12-20 23:59:59],,,,,,,,',
      '共3笔记录,,,,,,,,',
      '----------------------微信支付账单明细列表--------------------,,,,,,,,',
      '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号',
      '2026-12-18 12:15:00,商户消费,美团外卖,黄焖鸡米饭,支出,¥28.50,零钱,支付成功,4200001001',
      '2026-12-18 18:40:00,零钱提现,招商银行,/,/,¥500.00,零钱,已到账,4200001002',
      '2026-12-19 09:10:00,商户消费,瑞幸咖啡,拿铁,支出,¥16.80,零钱,支付成功,4200001003',
    ].join('\n');

    const existing: Transaction[] = [
      {
        id: 'existing_1',
        type: 'expense',
        amountCents: 2850,
        categoryId: 'cat_exp_food',
        date: '2026-12-18',
        time: '12:15',
        occurredAt: toOccurredAtMs('2026-12-18', '12:15'),
        note: '美团外卖 · 黄焖鸡米饭',
        externalId: '4200001001',
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const buf = new TextEncoder().encode(wechatCsv).buffer;
    const preview = parseCSVBuffer({
      buffer: buf,
      fileName: '微信支付账单(20261201-20261220).csv',
      existingTransactions: existing,
      categories,
    });

    expect(preview.detectedSource).toBe('wechat');
    expect(preview.duplicateCount).toBe(1);
    expect(preview.neutralCount).toBe(1);
    expect(preview.readyCount).toBe(1);

    const readyRow = preview.candidates.find((c) => c.selected)!;
    expect(readyRow.amountCents).toBe(1680);
    expect(readyRow.suggestedCategoryId).toBe('cat_exp_drink');

    const commit = buildImportCommitPayload({
      preview,
      candidates: preview.candidates,
      categories,
    });
    expect(commit.transactions).toHaveLength(1);
    expect(commit.transactions[0].importBatchId).toBe(commit.batch.id);
  });

  it('auto-detects GB18030/GBK encoded Alipay CSV without Chinese mojibake', () => {
    // Valid GB18030 bytes for an Alipay header + row:
    // "交易时间,交易分类,交易对方,商品说明,收/支,金额,交易状态,交易订单号\n"
    // "2026-12-19 19:20:00,餐饮美食,海底捞,晚餐,支出,188.00,交易成功,20261219001\n"
    // "2026-12-19 20:00:00,投资理财,余额宝,转入余额宝,不计收支,1000.00,交易成功,20261219002\n"
    // Encode with Python-verified GBK hex bytes so test does not depend on external encoder lib
    const gbkHex =
      'd6a7b8b6b1a6bdbbd2d7bcc7c2bcc3f7cfb8b2e9d1af0ad5cbbac53a5b74657374406578616d706c652e636f6d5d0a' +
      '2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2dbdbbd2d7bcc7c2bcc3f7cfb8c1d0b1ed2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a' +
      'bdbbd2d7cab1bce42cbdbbd2d7b7d6c0e02cbdbbd2d7b6d4b7bd2cc9ccc6b7cbb5c3f72ccad52fd6a72cbdf0b6ee2cbdbbd2d7d7b4ccac2cbdbbd2d7b6a9b5a5bac50a' +
      '323032362d31322d31392031393a32303a30302cb2cdd2fbc3c0cab32cbaa3b5d7c0cc2ccdedb2cd2cd6a7b3f62c3138382e30302cbdbbd2d7b3c9b9a62c32303236313231393030310a' +
      '323032362d31322d31392032303a30303a30302ccdb6d7cac0edb2c62cd3e0b6eeb1a62cd7aac8ebd3e0b6eeb1a62cb2bbbcc6cad5d6a72c313030302e30302cbdbbd2d7b3c9b9a62c32303236313231393030320a';

    const bytes = new Uint8Array(gbkHex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(gbkHex.slice(i * 2, i * 2 + 2), 16);
    }

    const preview = parseCSVBuffer({
      buffer: bytes.buffer,
      fileName: 'alipay_record_20261219.csv',
      existingTransactions: [],
      categories,
    });

    expect(preview.encoding).toContain('GB18030');
    expect(preview.detectedSource).toBe('alipay');
    expect(preview.readyCount).toBe(1);
    expect(preview.neutralCount).toBe(1);
    const active = preview.candidates.find((c) => c.selected)!;
    expect(active.merchant).toBe('海底捞');
    expect(active.amountCents).toBe(18800);
    expect(active.suggestedCategoryId).toBe('cat_exp_food');
  });

  it('builds consistent fingerprints for deduplication without externalId', () => {
    const fp1 = buildTransactionFingerprint({
      date: '2026-12-19',
      time: '12:30',
      type: 'expense',
      amountCents: 3500,
      merchant: '星巴克',
      note: '美式咖啡',
    });
    const fp2 = buildTransactionFingerprint({
      date: '2026-12-19',
      time: '12:30',
      type: 'expense',
      amountCents: 3500,
      merchant: '星巴克',
      note: '美式咖啡 ',
    });
    expect(fp1).toBe(fp2);
  });
});

describe('4. 周期固定账单幂等性与月末边界处理（28/29/30/31 日）', () => {
  const categories = createDefaultCategories();

  it('clamps 31st day-of-month cleanly across 28/29/30/31 day months', () => {
    const rule: RecurringRule = {
      id: 'rec_rent',
      name: '房租',
      type: 'expense',
      amountCents: 450000,
      categoryId: 'cat_exp_housing',
      note: '每月房租',
      frequency: 'monthly',
      dayOfMonth: 31,
      time: '09:00',
      startDate: '2024-01-01',
      paused: false,
      createdAt: 1,
      updatedAt: 1,
    };

    const leapOccurrences = computeDueOccurrences(rule, '2024-04-30');
    expect(leapOccurrences.map((o) => o.dateYMD)).toEqual([
      '2024-01-31',
      '2024-02-29', // leap year clamped to 29
      '2024-03-31',
      '2024-04-30', // April clamped to 30
    ]);

    const nonLeapRule = { ...rule, startDate: '2026-01-01' };
    const nonLeapOccurrences = computeDueOccurrences(nonLeapRule, '2026-03-31');
    expect(nonLeapOccurrences.map((o) => o.dateYMD)).toEqual([
      '2026-01-31',
      '2026-02-28', // non-leap clamped to 28
      '2026-03-31',
    ]);
  });

  it('guarantees strict idempotency via ruleId:billingPeriod even after deletion', () => {
    const rule: RecurringRule = {
      id: 'rec_sub',
      name: 'iCloud+',
      type: 'expense',
      amountCents: 2100,
      categoryId: 'cat_exp_telecom',
      note: '200GB',
      frequency: 'monthly',
      dayOfMonth: 15,
      time: '09:00',
      startDate: '2026-10-01',
      paused: false,
      createdAt: 1,
      updatedAt: 1,
    };

    const firstPass = materializeRecurringTransactions([rule], [], categories, '2026-12-20');
    expect(firstPass).toHaveLength(3);
    expect(firstPass.map((t) => t.recurringKey)).toEqual([
      'rec_sub:2026-10',
      'rec_sub:2026-11',
      'rec_sub:2026-12',
    ]);

    // Second pass with existing records produces 0 duplicates
    const secondPass = materializeRecurringTransactions([rule], firstPass, categories, '2026-12-20');
    expect(secondPass).toHaveLength(0);

    // Even if user soft-deletes one generated record, it is NOT duplicated again
    const withSoftDeleted = firstPass.map((t, idx) =>
      idx === 1 ? { ...t, deletedAt: Date.now() } : t
    );
    const thirdPass = materializeRecurringTransactions(
      [rule],
      withSoftDeleted,
      categories,
      '2026-12-20'
    );
    expect(thirdPass).toHaveLength(0);
  });
});

describe('5. 云端同步增量合并与 UTF-8 Base64 编解码', () => {
  it('merges records by id + updatedAt and respects soft-delete tombstones', () => {
    const local = createEmptyStoreData();
    const remote = createEmptyStoreData();

    local.transactions = [
      {
        id: 'tx_1',
        type: 'expense',
        amountCents: 2500,
        categoryId: 'cat_exp_food',
        date: '2026-12-19',
        time: '12:00',
        occurredAt: 1,
        note: '本地更新备注',
        createdAt: 100,
        updatedAt: 500,
        deletedAt: null,
      },
      {
        id: 'tx_local_only',
        type: 'expense',
        amountCents: 1000,
        categoryId: 'cat_exp_drink',
        date: '2026-12-20',
        time: '09:00',
        occurredAt: 2,
        note: '仅本地新增',
        createdAt: 200,
        updatedAt: 200,
        deletedAt: null,
      },
      {
        id: 'tx_deleted_on_remote',
        type: 'expense',
        amountCents: 9900,
        categoryId: 'cat_exp_shopping',
        date: '2026-12-18',
        time: '15:00',
        occurredAt: 3,
        note: '旧数据',
        createdAt: 100,
        updatedAt: 100,
        deletedAt: null,
      },
    ];

    remote.transactions = [
      {
        id: 'tx_1',
        type: 'expense',
        amountCents: 2000,
        categoryId: 'cat_exp_food',
        date: '2026-12-19',
        time: '12:00',
        occurredAt: 1,
        note: '远端旧备注',
        createdAt: 100,
        updatedAt: 300,
        deletedAt: null,
      },
      {
        id: 'tx_remote_only',
        type: 'income',
        amountCents: 500000,
        categoryId: 'cat_inc_salary',
        date: '2026-12-15',
        time: '10:00',
        occurredAt: 4,
        note: '远端设备记录工资',
        createdAt: 150,
        updatedAt: 150,
        deletedAt: null,
      },
      {
        id: 'tx_deleted_on_remote',
        type: 'expense',
        amountCents: 9900,
        categoryId: 'cat_exp_shopping',
        date: '2026-12-18',
        time: '15:00',
        occurredAt: 3,
        note: '旧数据',
        createdAt: 100,
        updatedAt: 600,
        deletedAt: 600,
      },
    ];

    const merged = mergeStoreData(local, remote);
    const byId = new Map(merged.transactions.map((t) => [t.id, t]));

    expect(byId.size).toBe(4);
    expect(byId.get('tx_1')?.note).toBe('本地更新备注');
    expect(byId.get('tx_local_only')?.amountCents).toBe(1000);
    expect(byId.get('tx_remote_only')?.amountCents).toBe(500000);
    expect(byId.get('tx_deleted_on_remote')?.deletedAt).toBe(600);
  });

  it('roundtrips UTF-8 Chinese JSON safely through Base64', () => {
    const sample = JSON.stringify({ app: '轻记', note: '瑞幸咖啡·生椰拿铁 ¥16.80', version: '1.0.0' });
    const encoded = encodeUtf8ToBase64(sample);
    expect(decodeBase64ToUtf8(encoded)).toBe(sample);
  });
});
