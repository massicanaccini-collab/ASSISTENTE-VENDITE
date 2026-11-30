import React, { useEffect, useState } from 'react';
import { formatItalianNumber, parseItalianCurrency } from '../../utils/currency';

interface CurrencyInputProps {
  value: number;
  onChange: (value: number) => void;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'default' | 'hero' | 'compact';
  className?: string;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  required = false,
  placeholder = '15.000,00',
  disabled = false,
  variant = 'default',
  className = '',
}) => {
  const [focused, setFocused] = useState(false);
  const [displayText, setDisplayText] = useState<string>(() =>
    value > 0 ? formatItalianNumber(value, 2) : ''
  );

  useEffect(() => {
    if (!focused) {
      setDisplayText(value > 0 ? formatItalianNumber(value, 2) : '');
    }
  }, [value, focused]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    if (value > 0) {
      const hasDecimals = Math.round(value * 100) % 100 !== 0;
      setDisplayText(hasDecimals ? formatItalianNumber(value, 2) : String(Math.round(value)));
    } else {
      setDisplayText('');
    }
    requestAnimationFrame(() => e.target.select());
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDisplayText(raw);
    const parsed = parseItalianCurrency(raw);
    onChange(parsed);
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseItalianCurrency(displayText);
    onChange(parsed);
    setDisplayText(parsed > 0 ? formatItalianNumber(parsed, 2) : '');
  };

  const wrapperClasses =
    variant === 'hero'
      ? 'relative flex items-center'
      : 'relative flex items-center';

  const symbolClasses =
    variant === 'hero'
      ? 'absolute left-3.5 text-xl font-extrabold text-[#B00014] pointer-events-none select-none'
      : variant === 'compact'
        ? 'absolute left-2.5 text-xs font-bold text-slate-500 pointer-events-none select-none'
        : 'absolute left-3 text-sm font-bold text-[#0B1F42] pointer-events-none select-none';

  const inputClasses =
    variant === 'hero'
      ? 'w-full pl-9 pr-3.5 py-3 text-xl sm:text-2xl font-mono font-extrabold tabular-nums bg-white border-2 border-[#B00014] focus:border-[#0B1F42] focus:outline-none rounded-xl text-[#0B1F42] shadow-sm'
      : variant === 'compact'
        ? 'w-full pl-7 pr-2.5 py-2 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 focus:border-[#0B1F42] focus:outline-none rounded-lg text-[#0B1F42]'
        : 'w-full pl-8 pr-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 focus:border-[#0B1F42] focus:outline-none rounded-lg text-[#0B1F42]';

  return (
    <div className={wrapperClasses}>
      <span className={symbolClasses}>€</span>
      <input
        type="text"
        inputMode="decimal"
        required={required}
        disabled={disabled}
        value={displayText}
        onFocus={handleFocus}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        className={`${inputClasses} ${className}`}
      />
    </div>
  );
};
