import React from 'react';
import { Briefcase, Building2, User } from 'lucide-react';
import type { ClientEntityType } from '../types';

export const CLIENT_ENTITY_OPTIONS: Array<{
  value: ClientEntityType;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    value: 'PRIVATO',
    label: 'Privato',
    shortLabel: 'Privato',
    subtitle: 'Nome e Cognome',
    icon: User,
  },
  {
    value: 'DITTA_INDIVIDUALE',
    label: 'Ditta Individuale (P.IVA)',
    shortLabel: 'Ditta Ind. (P.IVA)',
    subtitle: 'Nome e Cognome · P.IVA',
    icon: Briefcase,
  },
  {
    value: 'AZIENDA',
    label: 'Azienda',
    shortLabel: 'Azienda',
    subtitle: 'Ragione Sociale',
    icon: Building2,
  },
];

export function getClientEntityLabel(type?: ClientEntityType): string {
  switch (type) {
    case 'DITTA_INDIVIDUALE':
      return 'Ditta Individuale (P.IVA)';
    case 'AZIENDA':
      return 'Azienda';
    default:
      return 'Privato';
  }
}

interface ClientTypeSelectorProps {
  value: ClientEntityType;
  onChange: (next: ClientEntityType) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  aziendaLabel?: string;
}

export const ClientTypeSelector: React.FC<ClientTypeSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Tipologia Cliente',
  compact = false,
  aziendaLabel,
}) => {
  return (
    <div
      className={`rounded-xl border-2 border-[#0B1F42]/25 bg-slate-50/90 shadow-xs ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      } ${disabled ? 'opacity-65' : ''}`}
    >
      {label && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
            {label} <span className="text-[#B00014]">*</span>
          </div>
          {!compact && (
            <span className="text-[11px] font-medium text-slate-500">
              Seleziona la tipologia di intestatario
            </span>
          )}
        </div>
      )}

      <div
        role="radiogroup"
        aria-label={label || 'Tipologia Cliente'}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
      >
        {CLIENT_ENTITY_OPTIONS.map((opt) => {
          const active = value === opt.value;
          const Icon = opt.icon;
          const displayLabel =
            opt.value === 'AZIENDA' && aziendaLabel ? aziendaLabel : opt.label;

          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => !disabled && onChange(opt.value)}
              className={`group flex items-center gap-2.5 text-left rounded-xl border-2 transition-all cursor-pointer disabled:cursor-not-allowed ${
                compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
              } ${
                active
                  ? 'border-[#0B1F42] bg-white text-[#0B1F42] shadow-sm ring-2 ring-[#0B1F42]/12'
                  : 'border-slate-300 bg-white/80 text-slate-700 hover:border-[#0B1F42]/55 hover:bg-white'
              }`}
            >
              {/* Radio indicator (pallino) */}
              <span
                aria-hidden="true"
                className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                  active
                    ? 'border-[#B00014] bg-white ring-2 ring-[#B00014]/20'
                    : 'border-slate-400 bg-white group-hover:border-[#0B1F42]'
                }`}
              >
                {active && <span className="w-2.5 h-2.5 rounded-full bg-[#B00014]" />}
              </span>

              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  active ? 'text-[#0B1F42]' : 'text-slate-400 group-hover:text-[#0B1F42]'
                }`}
              />

              <span className="min-w-0 flex-1">
                <span
                  className={`block leading-tight truncate ${
                    compact ? 'text-xs' : 'text-[13px]'
                  } ${active ? 'font-extrabold text-[#0B1F42]' : 'font-bold text-slate-700'}`}
                >
                  {displayLabel}
                </span>
                {!compact && (
                  <span className="block text-[10px] font-medium text-slate-500 mt-0.5 truncate">
                    {opt.subtitle}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
