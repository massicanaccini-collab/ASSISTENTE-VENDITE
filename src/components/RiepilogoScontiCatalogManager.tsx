import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_RIEPILOGO_SCONTI_CATALOG,
  sanitizeRiepilogoScontiCatalog,
  slugifyCatalogId,
} from '../constants/riepilogoScontiCatalog';
import { isBootstrappedAdminEmail } from '../services/firestoreService';
import { saveRiepilogoScontiCatalog } from '../services/riepilogoScontiService';
import type {
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiCompany,
  UserProfileDoc,
} from '../types';

interface RiepilogoScontiCatalogManagerProps {
  userProfile: UserProfileDoc;
  catalog: RiepilogoScontiCatalogDoc;
  onClose: () => void;
}

type CatalogTab = 'finanziarie' | 'servizi_fin' | 'servizi_contanti';

const COMPANY_FIN_KEYS: Array<{
  company: RiepilogoScontiCompany;
  field: 'finanziariePalmucciSpa' | 'finanziarieNuova4m' | 'finanziariePalmucciSrl';
  hint: string;
}> = [
  {
    company: 'Dott. M. Palmucci S.p.A.',
    field: 'finanziariePalmucciSpa',
    hint: 'Fiat · Jeep · Lancia · Alfa · Abarth · Peugeot · Leapmotor · Mitsubishi',
  },
  {
    company: 'Nuova 4M S.r.l.',
    field: 'finanziarieNuova4m',
    hint: 'Volvo · Mazda · DR · EVO',
  },
  {
    company: 'Palmucci S.r.l.',
    field: 'finanziariePalmucciSrl',
    hint: 'Altra società del Gruppo Palmucci',
  },
];

export const RiepilogoScontiCatalogManager: React.FC<RiepilogoScontiCatalogManagerProps> = ({
  userProfile,
  catalog,
  onClose,
}) => {
  const isOwner = isBootstrappedAdminEmail(userProfile.email);

  const [activeTab, setActiveTab] = useState<CatalogTab>('finanziarie');
  const [draft, setDraft] = useState<Omit<RiepilogoScontiCatalogDoc, 'updatedBy' | 'updatedAt'>>(
    () => sanitizeRiepilogoScontiCatalog(catalog)
  );
  const [selectedCompanyField, setSelectedCompanyField] = useState<
    'finanziariePalmucciSpa' | 'finanziarieNuova4m' | 'finanziariePalmucciSrl'
  >('finanziariePalmucciSpa');
  const [newFinanziariaName, setNewFinanziariaName] = useState('');

  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    () => catalog.serviceGroups[0]?.id || 'STELLANTIS'
  );
  const [newGroupName, setNewGroupName] = useState('');
  const [newServiceName, setNewServiceName] = useState('');
  const [newCashPackageLabel, setNewCashPackageLabel] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setDraft(sanitizeRiepilogoScontiCatalog(catalog));
  }, [catalog]);

  if (!isOwner) {
    return (
      <div className="max-w-3xl mx-auto py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <Lock className="w-8 h-8 text-[#B00014] mx-auto" />
          <h2 className="font-display text-lg font-extrabold text-[#0B1F42]">
            Accesso Riservato al Titolare / Amministratore
          </h2>
          <p className="text-sm text-slate-600">
            Solo l&apos;amministratore proprietario può aggiornare il catalogo delle società
            finanziarie e dei servizi assicurativi.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F42] text-white text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Torna Indietro</span>
          </button>
        </div>
      </div>
    );
  }

  const activeGroup =
    draft.serviceGroups.find((g) => g.id === selectedGroupId) ?? draft.serviceGroups[0] ?? null;

  // --- Finanziarie Handlers ---
  const addFinanziaria = () => {
    const clean = newFinanziariaName.trim().toUpperCase().slice(0, 80);
    if (!clean) return;
    setDraft((prev) => {
      const current = prev[selectedCompanyField];
      if (current.some((x) => x.toUpperCase() === clean) || current.length >= 30) return prev;
      return { ...prev, [selectedCompanyField]: [...current, clean] };
    });
    setNewFinanziariaName('');
  };

  const removeFinanziaria = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      [selectedCompanyField]: prev[selectedCompanyField].filter((_, i) => i !== index),
    }));
  };

  const moveFinanziaria = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev[selectedCompanyField]];
      const target = index + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...prev, [selectedCompanyField]: list };
    });
  };

  // --- Service Group Handlers ---
  const addServiceGroup = () => {
    const label = newGroupName.trim().toUpperCase().slice(0, 80);
    if (!label) return;
    const id = slugifyCatalogId(label, 'GRP');
    setDraft((prev) => {
      if (prev.serviceGroups.some((g) => g.id === id) || prev.serviceGroups.length >= 25) {
        return prev;
      }
      return {
        ...prev,
        serviceGroups: [...prev.serviceGroups, { id, label, services: [] }],
      };
    });
    setSelectedGroupId(id);
    setNewGroupName('');
  };

  const renameActiveGroup = (nextLabel: string) => {
    if (!activeGroup) return;
    setDraft((prev) => ({
      ...prev,
      serviceGroups: prev.serviceGroups.map((g) =>
        g.id === activeGroup.id ? { ...g, label: nextLabel.toUpperCase().slice(0, 80) } : g
      ),
    }));
  };

  const deleteActiveGroup = () => {
    if (!activeGroup) return;
    setDraft((prev) => {
      const remaining = prev.serviceGroups.filter((g) => g.id !== activeGroup.id);
      setSelectedGroupId(remaining[0]?.id ?? '');
      return { ...prev, serviceGroups: remaining };
    });
  };

  const addServiceToActiveGroup = () => {
    if (!activeGroup) return;
    const clean = newServiceName.trim().toUpperCase().slice(0, 100);
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      serviceGroups: prev.serviceGroups.map((g) => {
        if (g.id !== activeGroup.id) return g;
        if (g.services.some((s) => s.toUpperCase() === clean) || g.services.length >= 40) return g;
        return { ...g, services: [...g.services, clean] };
      }),
    }));
    setNewServiceName('');
  };

  const removeServiceFromActiveGroup = (idx: number) => {
    if (!activeGroup) return;
    setDraft((prev) => ({
      ...prev,
      serviceGroups: prev.serviceGroups.map((g) =>
        g.id === activeGroup.id ? { ...g, services: g.services.filter((_, i) => i !== idx) } : g
      ),
    }));
  };

  const moveServiceInActiveGroup = (idx: number, delta: -1 | 1) => {
    if (!activeGroup) return;
    setDraft((prev) => ({
      ...prev,
      serviceGroups: prev.serviceGroups.map((g) => {
        if (g.id !== activeGroup.id) return g;
        const list = [...g.services];
        const target = idx + delta;
        if (target < 0 || target >= list.length) return g;
        [list[idx], list[target]] = [list[target], list[idx]];
        return { ...g, services: list };
      }),
    }));
  };

  // --- Cash Packages Handlers ---
  const addCashPackage = () => {
    const label = newCashPackageLabel.trim().slice(0, 80);
    if (!label) return;
    const id = slugifyCatalogId(label, 'CASH');
    setDraft((prev) => {
      if (prev.cashPackages.some((p) => p.id === id) || prev.cashPackages.length >= 30) return prev;
      return { ...prev, cashPackages: [...prev.cashPackages, { id, label }] };
    });
    setNewCashPackageLabel('');
  };

  const updateCashPackageLabel = (id: string, nextLabel: string) => {
    setDraft((prev) => ({
      ...prev,
      cashPackages: prev.cashPackages.map((p) =>
        p.id === id ? { ...p, label: nextLabel.slice(0, 80) } : p
      ),
    }));
  };

  const removeCashPackage = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      cashPackages: prev.cashPackages.filter((p) => p.id !== id),
    }));
  };

  const moveCashPackage = (idx: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev.cashPackages];
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, cashPackages: list };
    });
  };

  const handleRestoreDefaults = () => {
    const restored = sanitizeRiepilogoScontiCatalog(DEFAULT_RIEPILOGO_SCONTI_CATALOG);
    setDraft(restored);
    setSelectedGroupId(restored.serviceGroups[0]?.id || 'STELLANTIS');
    setFeedback({
      type: 'success',
      text: 'Valori predefiniti caricati in bozza. Clicca "Salva su Cloud" per applicarli a tutti i venditori.',
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await saveRiepilogoScontiCatalog(draft, userProfile.uid);
      setFeedback({
        type: 'success',
        text: 'Catalogo salvato su Cloud! Tutte le finanziarie e i servizi assicurativi sono ora attivi in tempo reale per tutti i venditori.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? `Errore salvataggio: ${err.message}`
            : 'Impossibile salvare il catalogo. Riprova.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-3 sm:py-5 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-semibold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Torna Indietro</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#B00014]">
              <Lock className="w-3.5 h-3.5" />
              <span>Area Riservata Proprietario · {userProfile.email}</span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight truncate">
              Gestione Finanziarie & Servizi Assicurativi
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ripristina Predefiniti</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Salva su Cloud</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-[#B00014]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('finanziarie')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'finanziarie'
              ? 'bg-white text-[#0B1F42] shadow-sm'
              : 'text-slate-600 hover:text-[#0B1F42]'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Società Finanziarie</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('servizi_fin')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'servizi_fin'
              ? 'bg-white text-[#0B1F42] shadow-sm'
              : 'text-slate-600 hover:text-[#0B1F42]'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Servizi Assicurativi (Finanziamenti)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('servizi_contanti')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'servizi_contanti'
              ? 'bg-white text-[#0B1F42] shadow-sm'
              : 'text-slate-600 hover:text-[#0B1F42]'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Polizze & Servizi Contanti</span>
        </button>
      </div>

      {/* TAB 1: SOCIETA' FINANZIARIE PER AZIENDA */}
      {activeTab === 'finanziarie' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              Seleziona Società del Gruppo
            </div>
            {COMPANY_FIN_KEYS.map((item) => {
              const active = selectedCompanyField === item.field;
              const count = draft[item.field].length;
              return (
                <button
                  key={item.field}
                  type="button"
                  onClick={() => setSelectedCompanyField(item.field)}
                  className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm">{item.company}</span>
                    <span
                      className={`font-mono tabular-nums text-xs font-bold ${
                        active ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}
                  >
                    {item.hint}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                  Elenco Finanziarie —{' '}
                  {COMPANY_FIN_KEYS.find((c) => c.field === selectedCompanyField)?.company}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Le società inserite appariranno nel menu a tendina del Riepilogo Sconti.
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs font-bold text-slate-500">
                {draft[selectedCompanyField].length} / 30
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFinanziariaName}
                  onChange={(e) => setNewFinanziariaName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addFinanziaria();
                    }
                  }}
                  placeholder="Nuova società finanziaria (es. VOLVO FINANCIAL SERVICES)..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold uppercase text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
                />
                <button
                  type="button"
                  onClick={addFinanziaria}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Aggiungi</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {draft[selectedCompanyField].length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nessuna finanziaria configurata per questa società.
                  </div>
                ) : (
                  draft[selectedCompanyField].map((fin, idx) => (
                    <div
                      key={`${fin}-${idx}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs text-slate-400 w-5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="text-sm font-bold text-slate-900 truncate">{fin}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFinanziaria(idx, -1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                          title="Sposta su"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft[selectedCompanyField].length - 1}
                          onClick={() => moveFinanziaria(idx, 1)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                          title="Sposta giù"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFinanziaria(idx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 cursor-pointer"
                          title="Rimuovi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERVIZI ASSICURATIVI FINANZIAMENTI / LEASING / NOLEGGIO */}
      {activeTab === 'servizi_fin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Gruppi Servizi */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-bold text-[#0B1F42]">Nuovo Gruppo Servizi</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addServiceGroup();
                    }
                  }}
                  placeholder="Es. SERVIZI VOLVO..."
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-900 outline-none focus:border-[#0B1F42]"
                />
                <button
                  type="button"
                  onClick={addServiceGroup}
                  className="px-3 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {draft.serviceGroups.map((grp) => {
                const active = activeGroup?.id === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setSelectedGroupId(grp.id)}
                    className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className="font-display font-bold text-xs truncate">{grp.label}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                        active ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {grp.services.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Servizi del Gruppo Selezionato */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {!activeGroup ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Seleziona o crea un Gruppo Servizi sulla sinistra.
              </div>
            ) : (
              <>
                <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                      Nome Gruppo Servizi
                    </label>
                    <input
                      type="text"
                      value={activeGroup.label}
                      onChange={(e) => renameActiveGroup(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold uppercase text-[#0B1F42] outline-none focus:border-[#0B1F42]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={deleteActiveGroup}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-[#B00014] text-xs font-bold cursor-pointer self-end whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Elimina Gruppo</span>
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newServiceName}
                      onChange={(e) => setNewServiceName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addServiceToActiveGroup();
                        }
                      }}
                      placeholder="Aggiungi copertura o servizio assicurativo..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold uppercase text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
                    />
                    <button
                      type="button"
                      onClick={addServiceToActiveGroup}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Aggiungi</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {activeGroup.services.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Nessun servizio inserito in questo gruppo.
                      </div>
                    ) : (
                      activeGroup.services.map((srv, idx) => (
                        <div
                          key={`${srv}-${idx}`}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                              {srv}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveServiceInActiveGroup(idx, -1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeGroup.services.length - 1}
                              onClick={() => moveServiceInActiveGroup(idx, 1)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeServiceFromActiveGroup(idx)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: POLIZZE & SERVIZI PER CONTANTI */}
      {activeTab === 'servizi_contanti' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                Pacchetti & Polizze Assicurative per Vendite in Contanti
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gestisci le voci selezionabili nella sezione Servizi Opzionali per Contanti (es.
                Polizze Insidea, Shield Pack, nuovi pacchetti).
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-bold text-slate-500">
              {draft.cashPackages.length} / 30
            </span>
          </div>

          <div className="p-5 space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={newCashPackageLabel}
                onChange={(e) => setNewCashPackageLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCashPackage();
                  }
                }}
                placeholder="Nuovo pacchetto assicurativo contanti (es. INSIDEA GOLD 36 MESI)..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
              />
              <button
                type="button"
                onClick={addCashPackage}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Aggiungi</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {draft.cashPackages.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Nessun pacchetto configurato per i pagamenti in contanti.
                </div>
              ) : (
                draft.cashPackages.map((pkg, idx) => (
                  <div
                    key={pkg.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span className="font-mono tabular-nums text-xs text-slate-400 w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        value={pkg.label}
                        onChange={(e) => updateCashPackageLabel(pkg.id, e.target.value)}
                        className="flex-1 min-w-0 rounded-md border border-transparent hover:border-slate-200 focus:border-[#0B1F42] bg-transparent focus:bg-white px-2 py-1 text-sm font-semibold text-slate-900 outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCashPackage(idx, -1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.cashPackages.length - 1}
                        onClick={() => moveCashPackage(idx, 1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1F42] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCashPackage(pkg.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
