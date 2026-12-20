interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
}: SegmentedControlProps<T>) {
  const heightCls = size === 'sm' ? 'h-8 text-[13px]' : 'h-9 text-[14px]';

  return (
    <div
      className={`inline-flex items-center p-[3px] rounded-[11px] bg-black/[0.06] dark:bg-white/[0.09] ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`flex-1 px-3.5 rounded-[8.5px] font-medium transition-all duration-150 whitespace-nowrap ${heightCls} ${
              active
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1C1C1E] dark:text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                : 'text-[#636366] dark:text-[#AEAEB2] active:opacity-70'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
