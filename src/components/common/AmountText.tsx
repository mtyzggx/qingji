import React from 'react';
import { splitCentsParts } from '../../utils/money';

interface AmountTextProps {
  cents: number;
  prefix?: string;
  showCurrency?: boolean;
  className?: string;
  decimalClassName?: string;
  currencyClassName?: string;
}

export const AmountText: React.FC<AmountTextProps> = ({
  cents,
  prefix = '',
  showCurrency = true,
  className = '',
  decimalClassName = 'text-[0.74em] opacity-80',
  currencyClassName = 'text-[0.72em] mr-0.5 font-medium opacity-85',
}) => {
  const { negative, integer, decimal } = splitCentsParts(cents);
  const sign = prefix || (negative ? '-' : '');

  return (
    <span className={`tabular-nums tracking-tight ${className}`}>
      {sign}
      {showCurrency && <span className={currencyClassName}>¥</span>}
      <span>{integer}</span>
      <span className={decimalClassName}>{decimal}</span>
    </span>
  );
};
