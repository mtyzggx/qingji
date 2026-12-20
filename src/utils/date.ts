/**
 * Local-timezone-safe calendar date and time utilities (YYYY-MM-DD / HH:mm).
 * Avoids UTC offset shifts when grouping, sorting, or backdating transactions.
 */

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatTimeHM(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function getTodayYMD(now: Date = new Date()): string {
  return formatDateYMD(now);
}

export function getCurrentHM(now: Date = new Date()): string {
  return formatTimeHM(now);
}

export function parseYMD(ymd: string): { year: number; month: number; day: number } {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function addDaysYMD(ymd: string, deltaDays: number): string {
  const { year, month, day } = parseYMD(ymd);
  const dt = new Date(year, month - 1, day + deltaDays);
  return formatDateYMD(dt);
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function clampDayInMonth(year: number, month1Based: number, targetDay: number): number {
  const maxDay = daysInMonth(year, month1Based);
  return Math.max(1, Math.min(targetDay, maxDay));
}

export function makeYMD(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

export function getMonthKey(ymd: string): string {
  return ymd.slice(0, 7); // YYYY-MM
}

export function parseMonthKey(ym: string): { year: number; month: number } {
  const [y, m] = ym.split('-').map((n) => parseInt(n, 10));
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    month: Number.isFinite(m) ? m : 1,
  };
}

export function shiftMonthKey(ym: string, deltaMonths: number): string {
  const { year, month } = parseMonthKey(ym);
  const dt = new Date(year, month - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
}

export function toOccurredAtMs(dateYMD: string, timeHM: string): number {
  const { year, month, day } = parseYMD(dateYMD);
  const [hhRaw, mmRaw] = (timeHM || '00:00').split(':');
  const hh = Math.min(23, Math.max(0, parseInt(hhRaw || '0', 10) || 0));
  const mm = Math.min(59, Math.max(0, parseInt(mmRaw || '0', 10) || 0));
  return new Date(year, month - 1, day, hh, mm, 0, 0).getTime();
}

export function isFutureDateYMD(ymd: string, todayYMD: string = getTodayYMD()): boolean {
  return ymd > todayYMD;
}

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function getWeekdayLabel(ymd: string): string {
  const { year, month, day } = parseYMD(ymd);
  const wd = new Date(year, month - 1, day).getDay();
  return WEEKDAY_CN[wd] ?? '';
}

export function formatDateGroupHeader(ymd: string, todayYMD: string = getTodayYMD()): {
  primary: string;
  tag: string;
  isToday: boolean;
} {
  const { year, month, day } = parseYMD(ymd);
  const todayYear = parseYMD(todayYMD).year;
  const yesterdayYMD = addDaysYMD(todayYMD, -1);
  const dayBeforeYMD = addDaysYMD(todayYMD, -2);

  const primary = year === todayYear ? `${month}月${day}日` : `${year}年${month}月${day}日`;

  if (ymd === todayYMD) {
    return { primary, tag: '今天', isToday: true };
  }
  if (ymd === yesterdayYMD) {
    return { primary, tag: '昨天', isToday: false };
  }
  if (ymd === dayBeforeYMD) {
    return { primary, tag: '前天', isToday: false };
  }
  return { primary, tag: getWeekdayLabel(ymd), isToday: false };
}

export function formatShortDateTimeCapsule(ymd: string, hm: string): string {
  const { month, day } = parseYMD(ymd);
  return `${pad2(month)}/${pad2(day)} ${hm}`;
}

export function formatMonthTitle(ym: string): string {
  const { year, month } = parseMonthKey(ym);
  return `${year}年${month}月`;
}

/**
 * Build a 6-row or 5-row Monday-first calendar grid for a given year & 1-based month.
 */
export interface CalendarCell {
  ymd: string;
  day: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, month1Based: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, month1Based - 1, 1).getDay(); // 0=Sun..6=Sat
  const mondayOffset = (firstDayOfWeek + 6) % 7; // 0=Mon..6=Sun
  const totalDays = daysInMonth(year, month1Based);

  const cells: CalendarCell[] = [];

  // Leading days from previous month
  if (mondayOffset > 0) {
    const prevDate = new Date(year, month1Based - 1, 0);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const prevTotal = prevDate.getDate();
    for (let i = mondayOffset - 1; i >= 0; i--) {
      const d = prevTotal - i;
      cells.push({
        ymd: makeYMD(prevYear, prevMonth, d),
        day: d,
        inCurrentMonth: false,
      });
    }
  }

  // Current month days
  for (let d = 1; d <= totalDays; d++) {
    cells.push({
      ymd: makeYMD(year, month1Based, d),
      day: d,
      inCurrentMonth: true,
    });
  }

  // Trailing days from next month to complete the final week row
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const nextDate = new Date(year, month1Based, 1);
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth() + 1;
    const needed = 7 - remainder;
    for (let d = 1; d <= needed; d++) {
      cells.push({
        ymd: makeYMD(nextYear, nextMonth, d),
        day: d,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

/**
 * Remaining days in the given month including today (for daily available budget calculation).
 * Returns null if the month is strictly in the past.
 */
export function getRemainingDaysInMonth(ym: string, todayYMD: string = getTodayYMD()): number | null {
  const { year, month } = parseMonthKey(ym);
  const totalDays = daysInMonth(year, month);
  const currentMonth = getMonthKey(todayYMD);

  if (ym < currentMonth) return null;
  if (ym > currentMonth) return totalDays;
  const todayDay = parseYMD(todayYMD).day;
  return Math.max(1, totalDays - todayDay + 1);
}

export function formatRelativeSyncTime(timestamp: number | null): string {
  if (!timestamp) return '尚未同步';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 15) return '刚刚';
  if (diffSec < 60) return `${diffSec} 秒前`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const dt = new Date(timestamp);
  const today = getTodayYMD();
  const ymd = formatDateYMD(dt);
  if (ymd === today) return `今天 ${formatTimeHM(dt)}`;
  return `${dt.getMonth() + 1}/${dt.getDate()} ${formatTimeHM(dt)}`;
}
