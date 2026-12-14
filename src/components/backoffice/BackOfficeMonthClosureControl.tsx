import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Lock, LockOpen, ShieldAlert, X } from 'lucide-react';
import {
  BO_MONTH_CLOSURE_SECTION_LABELS,
  canCloseBackOfficeMonth,
  canReopenBackOfficeMonth,
  closeBackOfficeMonth,
  formatBackOfficeMonthLabel,
  getCompanyShortLabelForClosure,
  reopenBackOfficeMonth,
} from '../../services/backOfficeMonthClosureService';
import type {
  BackOfficeMonthClosureDoc,
  BackOfficeMonthClosureSection,
  BackOfficeSaleCompany,
  UserProfileDoc,
} from '../../types';

function formatClosureTimestamp(ts: unknown): string {
  if (!ts) return '';
  let date: Date | null = null;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate?: unknown }).toDate === 'function') {
    try {
      date = (ts as { toDate: () => Date }).toDate();
    } catch {
      date = null;
    }
  } else if (ts instanceof Date) {
    date = ts;
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getPreviousYearMonth(): string {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export interface BackOfficeMonthClosureManagerProps {
  company: BackOfficeSaleCompany;
  section: BackOfficeMonthClosureSection;
  selectedMonth: string; // 'ALL' | 'YYYY-MM'
  availableMonths: string[];
  closures: BackOfficeMonthClosureDoc[];
  userProfile: UserProfileDoc;
  onChanged: (message: string) => void;
  onSelectMonth?: (ym: string) => void;
}

/**
 * Header trigger button + modal for closing a month (authorized operators / Admin)
 * and reopening a closed month (STRICTLY Massimiliano Canaccini ONLY).
 */
export const BackOfficeMonthClosureButton: React.FC<BackOfficeMonthClosureManagerProps> = ({
  company,
  section,
  selectedMonth,
  availableMonths,
  closures,
  userProfile,
  onChanged,
  onSelectMonth,
}) => {
  const canClose = useMemo(
    () => canCloseBackOfficeMonth(userProfile, company, section),
    [userProfile, company, section]
  );
  const canReopen = useMemo(() => canReopenBackOfficeMonth(userProfile), [userProfile]);

  const closedMap = useMemo(() => {
    const map = new Map<string, BackOfficeMonthClosureDoc>();
    for (const c of closures) {
      if (c.closed) map.set(c.month, c);
    }
    return map;
  }, [closures]);

  const closedList = useMemo(
    () => closures.filter((c) => c.closed).sort((a, b) => b.month.localeCompare(a.month)),
    [closures]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [targetMonth, setTargetMonth] = useState<string>(() =>
    selectedMonth !== 'ALL' ? selectedMonth : getCurrentYearMonth()
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([getCurrentYearMonth(), getPreviousYearMonth()]);
    for (const m of availableMonths) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) set.add(m);
    }
    for (const c of closures) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(c.month)) set.add(c.month);
    }
    if (selectedMonth !== 'ALL' && /^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) {
      set.add(selectedMonth);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, closures, selectedMonth]);

  useEffect(() => {
    if (!modalOpen) return;
    setErrorMsg(null);
    setNote('');
    if (selectedMonth !== 'ALL') {
      setTargetMonth(selectedMonth);
    } else if (!targetMonth) {
      setTargetMonth(getCurrentYearMonth());
    }
  }, [modalOpen, selectedMonth]);

  const isSelectedClosed = selectedMonth !== 'ALL' && closedMap.has(selectedMonth);
  const isTargetClosed = closedMap.has(targetMonth);
  const targetClosureDoc = closedMap.get(targetMonth) || null;
  const sectionMeta = BO_MONTH_CLOSURE_SECTION_LABELS[section];
  const companyShort = getCompanyShortLabelForClosure(company);

  if (!canClose && !canReopen && closedList.length === 0) {
    return null;
  }

  const handleCloseMonth = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await closeBackOfficeMonth(company, section, targetMonth, userProfile, note);
      setModalOpen(false);
      onChanged(
        `Mese ${formatBackOfficeMonthLabel(targetMonth)} CHIUSO definitivamente per ${companyShort} (${sectionMeta.shortLabel}). Nessuna variazione è più consentita.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante la chiusura del mese.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopenMonth = async (ym: string) => {
    if (!canReopen) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await reopenBackOfficeMonth(company, section, ym, userProfile, note);
      setModalOpen(false);
      onChanged(
        `Mese ${formatBackOfficeMonthLabel(ym)} RIAPERTO per ${companyShort} (${sectionMeta.shortLabel}). Le modifiche sono nuovamente abilitate.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante la riapertura del mese.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {selectedMonth !== 'ALL' && isSelectedClosed ? (
        canReopen ? (
          <button
            type="button"
            onClick={() => {
              setTargetMonth(selectedMonth);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
            title="Solo Massimiliano Canaccini può riaprire un mese chiuso"
          >
            <LockOpen className="w-3.5 h-3.5 text-amber-700" />
            <span>Riapri Mese ({formatBackOfficeMonthLabel(selectedMonth)})</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setTargetMonth(selectedMonth);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-300 bg-red-50 text-[#B00014] text-xs font-extrabold cursor-pointer whitespace-nowrap"
            title="Mese chiuso: solo Massimiliano Canaccini può riaprirlo"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Mese Chiuso</span>
          </button>
        )
      ) : canClose ? (
        <button
          type="button"
          onClick={() => {
            setTargetMonth(selectedMonth !== 'ALL' ? selectedMonth : getCurrentYearMonth());
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#B00014]/50 bg-red-50/80 hover:bg-[#B00014] hover:text-white text-[#B00014] text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
          title="Chiudi definitivamente il mese selezionato impedendo ogni modifica o inserimento"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>
            {selectedMonth !== 'ALL'
              ? `Chiudi Mese (${formatBackOfficeMonthLabel(selectedMonth)})`
              : 'Chiudi Mese'}
          </span>
        </button>
      ) : closedList.length > 0 ? (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:border-[#0B1F42] text-slate-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5 text-[#B00014]" />
          <span>Mesi Chiusi ({closedList.length})</span>
        </button>
      ) : null}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-[#0B1F42] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Lock className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300 truncate">
                    {sectionMeta.fullLabel} · {companyShort}
                  </div>
                  <h2 className="font-display text-base font-extrabold text-white">
                    Chiusura &amp; Blocco Mensile
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Chiudi finestra"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#0B1F42]">
                  Seleziona Mese di Competenza ({companyShort})
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={targetMonth}
                    onChange={(e) => setTargetMonth(e.target.value)}
                    disabled={submitting}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  >
                    {monthOptions.map((ym) => (
                      <option key={ym} value={ym}>
                        {formatBackOfficeMonthLabel(ym)}
                        {closedMap.has(ym) ? ' — CHIUSO' : ' — Aperto'}
                      </option>
                    ))}
                  </select>
                  <input
                    type="month"
                    value={targetMonth}
                    onChange={(e) => {
                      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) {
                        setTargetMonth(e.target.value);
                      }
                    }}
                    disabled={submitting}
                    aria-label="Scegli un altro mese"
                    className="px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono font-bold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>

              {isTargetClosed && targetClosureDoc ? (
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#B00014]">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      {formatBackOfficeMonthLabel(targetMonth)} è attualmente CHIUSO
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Chiuso da <strong>{targetClosureDoc.closedByName || 'Operatore'}</strong>
                    {formatClosureTimestamp(targetClosureDoc.closedAt)
                      ? ` il ${formatClosureTimestamp(targetClosureDoc.closedAt)}`
                      : ''}
                    . Nessuna scrittura di questo mese può essere aggiunta, modificata, variata,
                    annullata o eliminata.
                  </p>
                  {targetClosureDoc.note && (
                    <div className="text-[11px] text-slate-600 bg-white/80 rounded-lg px-3 py-1.5 border border-red-100">
                      Note chiusura: {targetClosureDoc.note}
                    </div>
                  )}

                  {canReopen ? (
                    <div className="pt-2 space-y-2.5 border-t border-red-200/80">
                      <label className="block text-[11px] font-bold text-[#0B1F42]">
                        Motivo riapertura (facoltativo)
                      </label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        maxLength={300}
                        placeholder="Es. Rettifica targa / controllo contratto..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReopenMonth(targetMonth)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <LockOpen className="w-4 h-4" />
                        <span>
                          {submitting
                            ? 'Riapertura in corso...'
                            : `Riapri Mese ${formatBackOfficeMonthLabel(targetMonth)}`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-red-200/80 flex items-center gap-2 text-[11px] font-semibold text-[#B00014]">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>Solo Massimiliano Canaccini può riaprire un mese chiuso.</span>
                    </div>
                  )}
                </div>
              ) : canClose ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="text-xs text-slate-700 leading-relaxed">
                    Chiudendo <strong>{formatBackOfficeMonthLabel(targetMonth)}</strong> per{' '}
                    <strong>{companyShort}</strong> ({sectionMeta.shortLabel}), il mese verrà
                    congelato in sola lettura: <strong>non sarà più possibile variare niente</strong>{' '}
                    (né inserire, modificare, annullare o eliminare). La riapertura sarà riservata
                    esclusivamente a <strong>Massimiliano Canaccini</strong>.
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-[#0B1F42]">
                      Note chiusura (facoltative)
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={300}
                      placeholder="Es. Chiusura contabile mensile verificata..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCloseMonth}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Chiusura in corso...'
                        : `Conferma Chiusura ${formatBackOfficeMonthLabel(targetMonth)}`}
                    </span>
                  </button>
                </div>
              ) : null}

              {/* Existing Closed Months Overview */}
              {closedList.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Mesi attualmente chiusi — {companyShort} ({closedList.length})
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                    {closedList.map((c) => (
                      <div
                        key={c.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0B1F42] flex items-center gap-1.5">
                            <Lock className="w-3 h-3 text-[#B00014] shrink-0" />
                            <span>{formatBackOfficeMonthLabel(c.month)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Chiuso da {c.closedByName || 'Operatore'}
                            {formatClosureTimestamp(c.closedAt)
                              ? ` · ${formatClosureTimestamp(c.closedAt)}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onSelectMonth && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectMonth(c.month);
                                setModalOpen(false);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-700 hover:border-[#0B1F42] cursor-pointer"
                            >
                              Filtra
                            </button>
                          )}
                          {canReopen && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleReopenMonth(c.month)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              <LockOpen className="w-3 h-3" />
                              <span>Riapri</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface BackOfficeMonthClosedBannerProps {
  company: BackOfficeSaleCompany;
  section: BackOfficeMonthClosureSection;
  selectedMonth: string; // 'ALL' | 'YYYY-MM'
  closures: BackOfficeMonthClosureDoc[];
  userProfile: UserProfileDoc;
  onChanged: (message: string) => void;
  onSelectMonth?: (ym: string) => void;
}

/**
 * Prominent lock banner shown when the filtered month is closed,
 * or a compact strip showing closed months when viewing 'ALL'.
 */
export const BackOfficeMonthClosedBanner: React.FC<BackOfficeMonthClosedBannerProps> = ({
  company,
  section,
  selectedMonth,
  closures,
  userProfile,
  onChanged,
  onSelectMonth,
}) => {
  const canReopen = useMemo(() => canReopenBackOfficeMonth(userProfile), [userProfile]);
  const [reopening, setReopening] = useState(false);

  const closedList = useMemo(
    () => closures.filter((c) => c.closed).sort((a, b) => b.month.localeCompare(a.month)),
    [closures]
  );

  const activeClosure = useMemo(
    () =>
      selectedMonth !== 'ALL'
        ? closedList.find((c) => c.month === selectedMonth) || null
        : null,
    [closedList, selectedMonth]
  );

  const sectionMeta = BO_MONTH_CLOSURE_SECTION_LABELS[section];
  const companyShort = getCompanyShortLabelForClosure(company);

  const handleQuickReopen = async (ym: string) => {
    if (!canReopen || reopening) return;
    setReopening(true);
    try {
      await reopenBackOfficeMonth(company, section, ym, userProfile);
      onChanged(
        `Mese ${formatBackOfficeMonthLabel(ym)} RIAPERTO per ${companyShort} (${sectionMeta.shortLabel}).`
      );
    } finally {
      setReopening(false);
    }
  };

  if (activeClosure) {
    return (
      <div className="bg-red-50 border border-red-300 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0 mt-0.5">
            <Lock className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-[#B00014] uppercase tracking-wide">
              Mese Chiuso — {formatBackOfficeMonthLabel(activeClosure.month)} · {companyShort} (
              {sectionMeta.shortLabel})
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Chiuso da <strong>{activeClosure.closedByName || 'Operatore'}</strong>
              {formatClosureTimestamp(activeClosure.closedAt)
                ? ` il ${formatClosureTimestamp(activeClosure.closedAt)}`
                : ''}
              . Il mese è bloccato in sola lettura: non è possibile inserire, modificare, variare,
              annullare o eliminare alcuna scrittura. Solo <strong>Massimiliano Canaccini</strong>{' '}
              può riaprire il mese.
            </p>
          </div>
        </div>

        {canReopen && (
          <button
            type="button"
            disabled={reopening}
            onClick={() => handleQuickReopen(activeClosure.month)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
          >
            <LockOpen className="w-3.5 h-3.5" />
            <span>{reopening ? 'Riapertura...' : 'Riapri Mese'}</span>
          </button>
        )}
      </div>
    );
  }

  if (selectedMonth === 'ALL' && closedList.length > 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
          <span className="font-bold text-[#0B1F42]">
            Mesi chiusi ({sectionMeta.shortLabel}):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {closedList.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectMonth?.(c.month)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100/80 border border-red-200 text-[#B00014] text-[11px] font-bold hover:bg-red-200/80 transition-colors cursor-pointer"
                title={`Chiuso da ${c.closedByName || 'Operatore'} — clicca per filtrare`}
              >
                <span>{formatBackOfficeMonthLabel(c.month)}</span>
              </button>
            ))}
          </div>
        </div>
        <span className="text-[11px] text-slate-500">
          Le scritture nei mesi chiusi sono bloccate (riapertura riservata a Massimiliano
          Canaccini)
        </span>
      </div>
    );
  }

  return null;
};
