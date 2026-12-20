/**
 * Exact integer-cent monetary math utilities (unit: 分 / cents).
 * Completely eliminates IEEE 754 floating-point precision errors.
 */

const MAX_CENTS = 99_999_999_99; // ¥999,999,999.99

/**
 * Parse a decimal yuan string (e.g. "12.34", "¥1,234.5", "-50.005") into integer cents.
 * Uses string-based decimal scaling with half-away-from-zero rounding to avoid float drift.
 */
export function parseYuanToCents(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return 0;
    return Math.round(raw * 100);
  }
  const cleaned = raw
    .replace(/[¥￥$,\s\u00A0]/g, '')
    .replace(/元$/g, '')
    .trim();
  if (!cleaned) return 0;

  const match = cleaned.match(/^([+-])?(\d+)?(?:\.(\d*))?$/);
  if (!match) {
    const fallback = Number(cleaned);
    return Number.isFinite(fallback) ? Math.round(fallback * 100) : 0;
  }

  const sign = match[1] === '-' ? -1 : 1;
  const intPart = match[2] || '0';
  const fracRaw = match[3] || '';

  if (!match[2] && !match[3]) return 0;

  const paddedFrac = (fracRaw + '000').slice(0, 3);
  const twoDigits = parseInt(paddedFrac.slice(0, 2), 10);
  const thirdDigit = parseInt(paddedFrac.slice(2, 3), 10);

  let cents = parseInt(intPart, 10) * 100 + twoDigits + (thirdDigit >= 5 ? 1 : 0);
  if (cents > MAX_CENTS) cents = MAX_CENTS;
  return sign * cents;
}

/**
 * Format integer cents to yuan string, e.g. 1250 -> "12.50" or "1,234.50".
 */
export function formatCents(
  cents: number,
  options?: { withCommas?: boolean; trimZeros?: boolean; showSign?: boolean }
): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const intVal = Math.floor(abs / 100);
  const fracVal = abs % 100;

  const intStr = options?.withCommas !== false ? intVal.toLocaleString('en-US') : String(intVal);
  const fracStr = String(fracVal).padStart(2, '0');

  let body = `${intStr}.${fracStr}`;
  if (options?.trimZeros) {
    if (fracVal === 0) {
      body = intStr;
    } else if (fracVal % 10 === 0) {
      body = `${intStr}.${Math.floor(fracVal / 10)}`;
    }
  }

  if (negative) return `-${body}`;
  if (options?.showSign && safe > 0) return `+${body}`;
  return body;
}

/**
 * Split integer cents into sign, integer part, and ".xx" decimal part for refined iOS typography.
 */
export function splitCentsParts(cents: number): {
  negative: boolean;
  integer: string;
  decimal: string;
} {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const intVal = Math.floor(abs / 100);
  const fracVal = abs % 100;
  return {
    negative,
    integer: intVal.toLocaleString('en-US'),
    decimal: `.${String(fracVal).padStart(2, '0')}`,
  };
}

/**
 * Format compact amount for tight calendar cells (e.g. 12800 -> "128", 1250 -> "12.5", 1250000 -> "1.25万").
 */
export function formatCompactCents(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  if (abs === 0) return '';
  if (abs >= 1_000_000) {
    const wan = abs / 1_000_000;
    return `${wan >= 10 ? wan.toFixed(1) : wan.toFixed(2).replace(/\.?0+$/, '')}万`;
  }
  const intVal = Math.floor(abs / 100);
  const fracVal = abs % 100;
  if (fracVal === 0) return String(intVal);
  if (intVal >= 1000) return String(Math.round(abs / 100));
  if (fracVal % 10 === 0) return `${intVal}.${Math.floor(fracVal / 10)}`;
  return `${intVal}.${String(fracVal).padStart(2, '0')}`;
}

/**
 * Check if a calculator input string contains an active binary + or - operator.
 */
export function hasPendingExpression(expr: string): boolean {
  const normalized = expr.trim();
  if (!normalized) return false;
  // Look for + or - after the first character
  return /[+-]/.test(normalized.slice(1));
}

/**
 * Evaluate a simple addition/subtraction expression purely in integer cents.
 * Example: "0.1+0.2" -> 30 (¥0.30 exactly, never 0.30000000000000004).
 */
export function evaluateExpressionToCents(expr: string): number {
  const cleaned = expr.replace(/\s+/g, '');
  if (!cleaned) return 0;

  // Tokenize numbers and + / - operators
  const tokens: { sign: number; raw: string }[] = [];
  let sign = 1;
  let current = '';

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '+' || ch === '-') {
      if (current) {
        tokens.push({ sign, raw: current });
        current = '';
      }
      sign = ch === '-' ? -1 : 1;
    } else if ((ch >= '0' && ch <= '9') || ch === '.') {
      current += ch;
    }
  }
  if (current) {
    tokens.push({ sign, raw: current });
  }

  let totalCents = 0;
  for (const token of tokens) {
    totalCents += token.sign * parseYuanToCents(token.raw);
  }
  return Math.max(0, Math.min(MAX_CENTS, totalCents));
}

/**
 * Convert integer cents back to clean editable expression string ("12.5" or "12").
 */
export function centsToEditableString(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  if (safe === 0) return '0';
  return formatCents(safe, { withCommas: false, trimZeros: true });
}
