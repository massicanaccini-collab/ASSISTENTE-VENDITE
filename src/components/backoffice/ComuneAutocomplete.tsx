import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { findProvinciaByComune, searchItalianComuni } from '../../data/italianComuni';

interface ComuneAutocompleteProps {
  value: string;
  provincia: string;
  disabled?: boolean;
  onChange: (comune: string, provincia: string) => void;
}

export const ComuneAutocomplete: React.FC<ComuneAutocompleteProps> = ({
  value,
  provincia,
  disabled = false,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => searchItalianComuni(value, 18), [value]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (comune: string, prov: string) => {
    onChange(comune, prov);
    setOpen(false);
  };

  const handleInputChange = (nextValue: string) => {
    const exactProv = findProvinciaByComune(nextValue);
    onChange(nextValue, exactProv || (nextValue.trim() === '' ? '' : provincia));
    setOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter') {
      const target = suggestions[highlightIdx];
      if (target) {
        e.preventDefault();
        handleSelect(target[0], target[1]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={value}
          disabled={disabled}
          onFocus={() => !disabled && setOpen(true)}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Digita e seleziona comune (es. Prato, Firenze...)"
          autoComplete="off"
          className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
        />
        {!disabled && value && (
          <button
            type="button"
            onClick={() => {
              onChange('', '');
              setOpen(true);
            }}
            aria-label="Cancella comune"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0B1F42] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-300 bg-white shadow-lg divide-y divide-slate-100">
          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-[11px] text-slate-500">
              Nessun comune trovato per “{value}”
            </div>
          ) : (
            suggestions.map(([nome, sigla], idx) => (
              <button
                key={`${nome}_${sigla}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(nome, sigla);
                }}
                onMouseEnter={() => setHighlightIdx(idx)}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  idx === highlightIdx
                    ? 'bg-[#F1F5F9] text-[#0B1F42] font-bold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{nome}</span>
                <span className="font-mono text-[11px] font-bold text-[#0B1F42] shrink-0">
                  {sigla}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
