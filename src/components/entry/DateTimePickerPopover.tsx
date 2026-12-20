import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Minus, Plus } from 'lucide-react';
import {
  buildMonthGrid,
  getMonthKey,
  getTodayYMD,
  isFutureDateYMD,
  pad2,
  parseMonthKey,
  parseYMD,
  shiftMonthKey,
} from '../../utils/date';

interface DateTimePickerPopoverProps {
  open: boolean;
  dateYMD: string;
  timeHM: string;
  onChangeDate: (ymd: string) => void;
  onChangeTime: (hm: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

const QUICK_TIME_SLOTS = [
  { label: '早', time: '08:30' },
  { label: '午', time: '12:30' },
  { label: '晚', time: '19:00' },
  { label: '夜', time: '22:00' },
];

export const DateTimePickerPopover: React.FC<DateTimePickerPopoverProps> = ({
  open,
  dateYMD,
  timeHM,
  onChangeDate,
  onChangeTime,
  onClose,
}) => {
  const todayYMD = getTodayYMD();
  const [viewMonth, setViewMonth] = useState<string>(() => getMonthKey(dateYMD));

  const { year, month } = parseMonthKey(viewMonth);
  const cells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const [hourStr, minStr] = (timeHM || '12:00').split(':');
  const hour = Math.min(23, Math.max(0, parseInt(hourStr || '0', 10) || 0));
  const minute = Math.min(59, Math.max(0, parseInt(minStr || '0', 10) || 0));

  if (!open) return null;

  const isCurrentMonthAtToday = viewMonth >= getMonthKey(todayYMD);

  const adjustHour = (delta: number) => {
    const next = (hour + delta + 24) % 24;
    onChangeTime(`${pad2(next)}:${pad2(minute)}`);
  };

  const adjustMinute = (delta: number) => {
    let nextMin = minute + delta;
    let nextHour = hour;
    if (nextMin >= 60) {
      nextMin -= 60;
      nextHour = (nextHour + 1) % 24;
    } else if (nextMin < 0) {
      nextMin += 60;
      nextHour = (nextHour + 23) % 24;
    }
    onChangeTime(`${pad2(nextHour)}:${pad2(nextMin)}`);
  };

  const handleDirectTimeChange = (part: 'h' | 'm', raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(-2);
    const num = parseInt(digits || '0', 10);
    if (part === 'h') {
      const clamped = Math.min(23, Math.max(0, num));
      onChangeTime(`${pad2(clamped)}:${pad2(minute)}`);
    } else {
      const clamped = Math.min(59, Math.max(0, num));
      onChangeTime(`${pad2(hour)}:${pad2(clamped)}`);
    }
  };

  const selectedParsed = parseYMD(dateYMD);

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center px-3 pb-4 sm:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/30 dark:bg-black/55 backdrop-blur-[2px] animate-backdrop-in" />

      <div
        className="relative w-full max-w-[390px] rounded-[24px] bg-white dark:bg-[#242426] shadow-2xl dark:ring-1 dark:ring-white/10 overflow-hidden animate-popover-in"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Month Switcher */}
        <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMonth((m) => shiftMonthKey(m, -1))}
              aria-label="上个月"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08] transition-colors"
            >
              <ChevronLeft size={19} strokeWidth={2} />
            </button>
            <span className="text-[15px] font-semibold tabular-nums text-[#1C1C1E] dark:text-[#F5F5F7] min-w-[90px] text-center">
              {year}年{month}月
            </span>
            <button
              type="button"
              disabled={isCurrentMonthAtToday}
              onClick={() => setViewMonth((m) => shiftMonthKey(m, 1))}
              aria-label="下个月"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                isCurrentMonthAtToday
                  ? 'text-[#C7C7CC] dark:text-[#48484A] cursor-not-allowed'
                  : 'text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.08]'
              }`}
            >
              <ChevronRight size={19} strokeWidth={2} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {dateYMD !== todayYMD && (
              <button
                type="button"
                onClick={() => {
                  onChangeDate(todayYMD);
                  setViewMonth(getMonthKey(todayYMD));
                }}
                className="px-2.5 py-1 rounded-full text-[12px] font-medium text-[#007AFF] bg-[#007AFF]/10 active:scale-[0.96] transition-transform"
              >
                回到今天
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-full text-[13px] font-semibold text-white bg-[#007AFF] active:scale-[0.96] transition-transform"
            >
              完成
            </button>
          </div>
        </div>

        {/* Upper Section: Compact Mini Calendar */}
        <div className="px-3.5 pb-3">
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="text-center text-[11px] font-medium text-[#8E8E93] py-1"
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((cell) => {
              const future = isFutureDateYMD(cell.ymd, todayYMD);
              const isSelected = cell.ymd === dateYMD;
              const isToday = cell.ymd === todayYMD;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={future}
                  onClick={() => {
                    onChangeDate(cell.ymd);
                    if (!cell.inCurrentMonth) {
                      setViewMonth(getMonthKey(cell.ymd));
                    }
                  }}
                  className={`mx-auto w-9 h-9 rounded-full flex flex-col items-center justify-center text-[14px] tabular-nums transition-all duration-150 ${
                    isSelected
                      ? 'bg-[#007AFF] text-white font-semibold shadow-sm scale-[1.03]'
                      : future
                        ? 'text-[#D1D1D6] dark:text-[#3A3A3C] cursor-not-allowed'
                        : !cell.inCurrentMonth
                          ? 'text-[#AEAEB2] dark:text-[#636366] active:bg-black/[0.05]'
                          : isToday
                            ? 'text-[#007AFF] font-semibold ring-1 ring-[#007AFF]/40 bg-[#007AFF]/[0.07]'
                            : 'text-[#1C1C1E] dark:text-[#F5F5F7] active:bg-black/[0.06] dark:active:bg-white/[0.1]'
                  }`}
                >
                  <span>{cell.day}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between px-1 mt-1.5 text-[11px] text-[#8E8E93]">
            <span>
              已选：{selectedParsed.year}年{selectedParsed.month}月{selectedParsed.day}日
              {dateYMD !== todayYMD ? '（补记）' : '（今天）'}
            </span>
            <span>未来日期不可选</span>
          </div>
        </div>

        {/* Divider */}
        <div className="h-[0.5px] bg-black/[0.07] dark:bg-white/[0.09] mx-4" />

        {/* Lower Section: Ultra-Simple Time Picker */}
        <div className="px-4 py-3.5 bg-[#F8F8FA] dark:bg-[#1C1C1E]/70 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#636366] dark:text-[#AEAEB2] whitespace-nowrap">
              <Clock size={14} strokeWidth={2} />
              <span>时间调节</span>
            </div>
            <span className="text-[11.5px] text-[#8E8E93] tabular-nums">快捷时段一键选</span>
          </div>

          {/* Quick preset time slots in crisp 4-column grid (zero wrapping on 375px/390px iPhones) */}
          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_TIME_SLOTS.map((slot) => {
              const active = timeHM === slot.time;
              return (
                <button
                  key={slot.time}
                  type="button"
                  onClick={() => onChangeTime(slot.time)}
                  className={`h-8 rounded-full text-[12px] tabular-nums font-medium whitespace-nowrap transition-all active:scale-[0.95] ${
                    active
                      ? 'bg-[#007AFF] text-white shadow-sm'
                      : 'bg-white dark:bg-[#2C2C2E] text-[#3A3A3C] dark:text-[#E5E5EA] ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
                  }`}
                >
                  {slot.time} {slot.label}
                </button>
              );
            })}
          </div>

          {/* Crisp Hour : Minute Steppers */}
          <div className="flex items-center justify-center gap-3 pt-0.5">
            {/* Hour control */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-[#2C2C2E] rounded-[14px] px-2 py-1 ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
              <button
                type="button"
                aria-label="小时减一"
                onClick={() => adjustHour(-1)}
                className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
              >
                <Minus size={15} />
              </button>
              <input
                type="text"
                inputMode="numeric"
                aria-label="小时"
                value={pad2(hour)}
                onChange={(e) => handleDirectTimeChange('h', e.target.value)}
                className="w-9 text-center text-[17px] font-semibold tabular-nums bg-transparent text-[#1C1C1E] dark:text-white focus:outline-none"
              />
              <button
                type="button"
                aria-label="小时加一"
                onClick={() => adjustHour(1)}
                className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
              >
                <Plus size={15} />
              </button>
            </div>

            <span className="text-[18px] font-bold text-[#8E8E93]">:</span>

            {/* Minute control */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-[#2C2C2E] rounded-[14px] px-2 py-1 ring-1 ring-black/[0.06] dark:ring-white/[0.08]">
              <button
                type="button"
                aria-label="分钟减5"
                onClick={() => adjustMinute(-5)}
                className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
              >
                <Minus size={15} />
              </button>
              <input
                type="text"
                inputMode="numeric"
                aria-label="分钟"
                value={pad2(minute)}
                onChange={(e) => handleDirectTimeChange('m', e.target.value)}
                className="w-9 text-center text-[17px] font-semibold tabular-nums bg-transparent text-[#1C1C1E] dark:text-white focus:outline-none"
              />
              <button
                type="button"
                aria-label="分钟加5"
                onClick={() => adjustMinute(5)}
                className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:bg-black/[0.06] dark:active:bg-white/[0.08]"
              >
                <Plus size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
