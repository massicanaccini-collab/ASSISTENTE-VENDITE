import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  MessageCircle,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  MANUAL_ROLE_FILTERS,
  OPERATIONAL_MANUAL_SECTIONS,
  type ManualRoleTag,
  type ManualSection,
} from '../../data/operationalManualData';
import type { SuiteModuleView } from '../../types';
import { buildManualShareUrl } from '../../utils/deepLink';
import { PalmucciLogo } from '../BrandLogos';
import { PortalFooter } from '../PortalFooter';

interface OperationalManualWorkspaceProps {
  initialSectionId?: string | null;
  isPublicView?: boolean;
  onExitPublicManual?: () => void;
  onOpenModule?: (module: SuiteModuleView) => void;
  availableModules?: Partial<Record<SuiteModuleView, boolean>>;
}

const SECTION_TO_MODULE: Partial<Record<string, { module: SuiteModuleView; label: string }>> = {
  'assistente-vendite': { module: 'assistente', label: 'Apri Assistente Vendite' },
  'gestione-finanziamenti': {
    module: 'gestione_finanziamenti',
    label: 'Apri Gestione Finanziamenti',
  },
  'certificazione-vgf': { module: 'vgf', label: 'Apri Certificazione VGF' },
  'certificazione-permuta': { module: 'permuta', label: 'Apri Certificazione Permuta' },
  'riepiloghi-sconti': { module: 'riepilogo_sconti', label: 'Apri Riepiloghi Sconti' },
  'comunicazioni-backoffice': { module: 'bo_messages', label: 'Apri Comunicazioni Back Office' },
  'vendite-backoffice': { module: 'bo_sales', label: 'Apri SUITE REPARTO BACK OFFICE' },
  'amministrazione-faq': { module: 'users', label: 'Apri Utenze & Ruoli' },
};

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function sectionMatchesQuery(section: ManualSection, query: string): boolean {
  if (!query) return true;
  const haystacks: string[] = [
    section.number,
    section.title,
    section.shortTitle,
    section.category,
    section.audienceLabel,
    section.summary,
    ...section.steps.flatMap((s) => [s.title, s.description, s.actor || '']),
    ...(section.rules || []),
    ...(section.tips || []),
    ...(section.tables || []).flatMap((t) => [t.caption, ...t.headers, ...t.rows.flat()]),
    ...(section.faqs || []).flatMap((f) => [f.question, f.answer]),
  ];
  return haystacks.join(' ').toLowerCase().includes(query);
}

export const OperationalManualWorkspace: React.FC<OperationalManualWorkspaceProps> = ({
  initialSectionId,
  isPublicView = false,
  onExitPublicManual,
  onOpenModule,
  availableModules,
}) => {
  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => {
    if (
      initialSectionId &&
      OPERATIONAL_MANUAL_SECTIONS.some((section) => section.id === initialSectionId)
    ) {
      return initialSectionId;
    }
    return OPERATIONAL_MANUAL_SECTIONS[0].id;
  });
  const [roleFilter, setRoleFilter] = useState<ManualRoleTag>('tutti');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<'all' | 'section' | null>(null);
  const [printAllMode, setPrintAllMode] = useState(false);

  useEffect(() => {
    if (
      initialSectionId &&
      OPERATIONAL_MANUAL_SECTIONS.some((section) => section.id === initialSectionId)
    ) {
      setSelectedSectionId(initialSectionId);
    }
  }, [initialSectionId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    return OPERATIONAL_MANUAL_SECTIONS.filter((section) => {
      if (roleFilter !== 'tutti' && !section.audience.includes(roleFilter)) {
        return false;
      }
      return sectionMatchesQuery(section, normalizedQuery);
    });
  }, [roleFilter, normalizedQuery]);

  const activeSection = useMemo(() => {
    return (
      filteredSections.find((s) => s.id === selectedSectionId) ||
      filteredSections[0] ||
      null
    );
  }, [filteredSections, selectedSectionId]);

  const activeIndex = useMemo(() => {
    if (!activeSection) return -1;
    return filteredSections.findIndex((s) => s.id === activeSection.id);
  }, [filteredSections, activeSection]);

  const prevSection = activeIndex > 0 ? filteredSections[activeIndex - 1] : null;
  const nextSection =
    activeIndex >= 0 && activeIndex < filteredSections.length - 1
      ? filteredSections[activeIndex + 1]
      : null;

  const handleSelectSection = (sectionId: string) => {
    setSelectedSectionId(sectionId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyShareLink = async (mode: 'all' | 'section') => {
    const url = buildManualShareUrl(mode === 'section' ? activeSection?.id : undefined);
    const ok = await copyTextSafe(url);
    if (ok) {
      setCopiedTarget(mode);
      window.setTimeout(() => setCopiedTarget(null), 2400);
    }
  };

  const whatsappShareUrl = useMemo(() => {
    const targetUrl = buildManualShareUrl(activeSection?.id);
    const sectionNote = activeSection
      ? `Capitolo ${activeSection.number} — ${activeSection.title}`
      : 'Manuale Operativo Completo';
    const message = [
      '*GRUPPO PALMUCCI — MANUALE OPERATIVO SUITE ONLINE*',
      sectionNote,
      '',
      'Consulta la guida operativa completa da PC o smartphone:',
      targetUrl,
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [activeSection]);

  const handlePrint = (fullManual: boolean) => {
    setPrintAllMode(fullManual);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintAllMode(false), 400);
    }, 80);
  };

  const renderSectionArticle = (section: ManualSection, isFullPrintItem = false) => {
    const moduleLink = SECTION_TO_MODULE[section.id];
    const canJumpToModule =
      !isPublicView &&
      Boolean(onOpenModule) &&
      Boolean(moduleLink) &&
      Boolean(availableModules?.[moduleLink!.module]);

    return (
      <article
        key={section.id}
        className={`bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 lg:p-10 space-y-8 print-full-width ${
          isFullPrintItem ? 'break-after-page mb-6' : ''
        }`}
      >
        {/* Editorial Chapter Header */}
        <header className="space-y-3 pb-6 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span className="font-mono font-bold text-[#B00014] tabular-nums">
                Capitolo {section.number}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700 font-semibold">{section.category}</span>
              <span aria-hidden="true">·</span>
              <span>{section.audienceLabel}</span>
            </div>

            {!isFullPrintItem && (
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyShareLink('section')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0B1F42] text-xs font-semibold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedTarget === 'section' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span className="text-emerald-700">Link capitolo copiato</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copia link capitolo</span>
                    </>
                  )}
                </button>
                {canJumpToModule && moduleLink && onOpenModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(moduleLink.module)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{moduleLink.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1F42] tracking-tight text-balance">
            {section.number}. {section.title}
          </h2>
          <p className="text-[15px] text-slate-600 leading-relaxed max-w-3xl">
            {section.summary}
          </p>
        </header>

        {/* Step-by-Step Operational Workflow */}
        <section className="space-y-4">
          <h3 className="font-display text-base font-bold text-[#0B1F42] tracking-tight">
            Procedura operativa passo per passo
          </h3>
          <ol className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
            {section.steps.map((step, index) => (
              <li
                key={`${section.id}-step-${index}`}
                className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[44px_minmax(0,1fr)] gap-2 sm:gap-4 items-start"
              >
                <div className="font-mono text-sm font-bold text-[#B00014] tabular-nums pt-0.5">
                  {String(index + 1).padStart(2, '0')}
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h4 className="font-display text-[15px] font-bold text-[#0B1F42]">
                      {step.title}
                    </h4>
                    {step.actor && (
                      <span className="text-xs font-medium text-slate-500">
                        · {step.actor}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Reference Matrices / Approval Tables */}
        {section.tables && section.tables.length > 0 && (
          <section className="space-y-5">
            {section.tables.map((table, tIdx) => (
              <div key={`${section.id}-table-${tIdx}`} className="space-y-2.5">
                <h3 className="font-display text-base font-bold text-[#0B1F42] tracking-tight">
                  {table.caption}
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {table.headers.map((header) => (
                          <th
                            key={header}
                            className="px-4 py-3 text-xs font-bold text-[#0B1F42] whitespace-nowrap"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80">
                      {table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70 transition-colors">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-4 py-3 align-top leading-relaxed ${
                                cIdx === 0
                                  ? 'font-semibold text-[#0B1F42]'
                                  : 'text-slate-600'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Key Operational Rules */}
        {section.rules && section.rules.length > 0 && (
          <section className="space-y-3 pt-2">
            <h3 className="font-display text-base font-bold text-[#0B1F42] tracking-tight">
              Regole operative e vincoli di sistema
            </h3>
            <ul className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-5 text-sm text-slate-700 leading-relaxed">
              {section.rules.map((rule, rIdx) => (
                <li key={rIdx} className="flex items-start gap-3">
                  <span className="font-mono text-xs font-bold text-[#B00014] pt-0.5 tabular-nums shrink-0">
                    —
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Practical Tips */}
        {section.tips && section.tips.length > 0 && (
          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#0B1F42] tracking-tight">
              Note pratiche consigliate
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 leading-relaxed">
              {section.tips.map((tip, tipIdx) => (
                <li key={tipIdx} className="flex items-start gap-2.5">
                  <ChevronRight className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* FAQs */}
        {section.faqs && section.faqs.length > 0 && (
          <section className="space-y-4 pt-2">
            <h3 className="font-display text-base font-bold text-[#0B1F42] tracking-tight">
              Domande frequenti e risoluzione rapida
            </h3>
            <dl className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {section.faqs.map((faq, fIdx) => (
                <div key={fIdx} className="py-4 space-y-1.5">
                  <dt className="font-display text-sm font-bold text-[#0B1F42]">
                    {faq.question}
                  </dt>
                  <dd className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                    {faq.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {/* Chapter Previous / Next Footer Navigation */}
        {!isFullPrintItem && (
          <footer className="no-print pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            {prevSection ? (
              <button
                type="button"
                onClick={() => handleSelectSection(prevSection.id)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>
                  {prevSection.number}. {prevSection.shortTitle}
                </span>
              </button>
            ) : (
              <span />
            )}

            {nextSection ? (
              <button
                type="button"
                onClick={() => handleSelectSection(nextSection.id)}
                className="inline-flex items-center gap-2 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] transition-colors cursor-pointer"
              >
                <span>
                  Prossimo: {nextSection.number}. {nextSection.shortTitle}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <span className="text-xs text-slate-500">Fine manuale operativo</span>
            )}
          </footer>
        )}
      </article>
    );
  };

  const contentBody = (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Online Manual Hero & Action Toolbar */}
      <section className="no-print bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span className="font-semibold text-[#B00014]">Guida Ufficiale Online</span>
              <span aria-hidden="true">·</span>
              <span>Gruppo Palmucci</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {OPERATIONAL_MANUAL_SECTIONS.length} capitoli operativi
              </span>
              <span aria-hidden="true">·</span>
              <span>Consultabile da tutti (PC e smartphone)</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1F42] tracking-tight text-balance">
              Manuale Operativo — Suite Operativa Gruppo Palmucci
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Procedure passo per passo, matrice dei certificatori aziendali e risposte rapide per
              tutti i moduli: Assistente Vendite, Gestione Finanziamenti, Certificazione VGF,
              Permute, Riepiloghi Sconti e Comunicazioni Back Office.
            </p>
          </div>

          {/* Primary Share & Print Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyShareLink('all')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-semibold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedTarget === 'all' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" />
                  <span className="text-emerald-700">Link manuale copiato</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copia link online</span>
                </>
              )}
            </button>

            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Invia su WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => handlePrint(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Stampa manuale PDF</span>
            </button>
          </div>
        </div>

        {/* Live Search + Interactive Role Filter Bar */}
        <div className="pt-5 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca nel manuale (es. VGF, permuta, IVA, WhatsApp, Petroni...)"
              aria-label="Cerca nel manuale operativo"
              className="w-full pl-10 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/10"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Cancella ricerca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtra per profilo operativo"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
          >
            {MANUAL_ROLE_FILTERS.map((item) => {
              const active = roleFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRoleFilter(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Mobile Horizontal Chapter Selector */}
      <nav
        aria-label="Indice capitoli manuale"
        className="no-print lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {filteredSections.map((section) => {
          const isSelected = activeSection?.id === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => handleSelectSection(section.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="font-mono mr-1.5 opacity-80">{section.number}</span>
              {section.shortTitle}
            </button>
          );
        })}
      </nav>

      {/* Main 2-Column Documentation Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-6 items-start">
        {/* Desktop Sidebar Table of Contents */}
        <aside className="no-print hidden lg:block sticky top-20 bg-white border border-slate-200/90 rounded-2xl p-4 space-y-4">
          <div className="px-2 pt-1 flex items-center justify-between">
            <span className="text-xs font-bold text-[#0B1F42]">Indice dei capitoli</span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {filteredSections.length}/{OPERATIONAL_MANUAL_SECTIONS.length}
            </span>
          </div>

          <nav aria-label="Indice capitoli desktop" className="space-y-1">
            {filteredSections.map((section) => {
              const isSelected = activeSection?.id === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => handleSelectSection(section.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B1F42]'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-bold tabular-nums pt-0.5 shrink-0 ${
                      isSelected ? 'text-red-300' : 'text-[#B00014]'
                    }`}
                  >
                    {section.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold leading-snug">
                      {section.shortTitle}
                    </span>
                    <span
                      className={`block text-[11px] truncate mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {section.category}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-slate-200 px-2 space-y-2">
            <button
              type="button"
              onClick={() => handlePrint(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-[#0B1F42] transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Stampa solo questo capitolo</span>
            </button>
          </div>
        </aside>

        {/* Reading Viewport */}
        <div className="min-w-0 space-y-6">
          {printAllMode ? (
            <div>
              <div className="mb-6 pb-4 border-b border-slate-300">
                <h1 className="font-display text-2xl font-extrabold text-[#0B1F42]">
                  Gruppo Palmucci — Manuale Operativo Completo Suite Operativa
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Dott. M. Palmucci S.p.A. · Palmucci S.r.l. · Nuova 4M S.r.l. — Guida ufficiale ad
                  uso interno
                </p>
              </div>
              {OPERATIONAL_MANUAL_SECTIONS.map((section) => renderSectionArticle(section, true))}
            </div>
          ) : activeSection ? (
            renderSectionArticle(activeSection, false)
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
              <h2 className="font-display text-lg font-bold text-[#0B1F42]">
                Nessun risultato trovato nel manuale
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Nessun capitolo corrisponde ai filtri o alla ricerca "{searchQuery}".
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('tutti');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F42] text-white text-xs font-semibold hover:bg-[#132E5E] transition-colors cursor-pointer"
              >
                Ripristina tutti i capitoli
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (isPublicView) {
    return (
      <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
        {/* Clean 3-Zone Top Bar for Public Online Manual */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <div className="whitespace-nowrap shrink-0">
              <PalmucciLogo variant="compact" />
            </div>

            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => handleSelectSection('accesso-ruoli')}
                className="hover:text-[#0B1F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Accesso e Ruoli
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('certificazione-vgf')}
                className="hover:text-[#0B1F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                VGF
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('certificazione-permuta')}
                className="hover:text-[#0B1F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Permute
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('riepiloghi-sconti')}
                className="hover:text-[#0B1F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Riepiloghi Sconti
              </button>
              <button
                type="button"
                onClick={() => handleSelectSection('amministrazione-faq')}
                className="hover:text-[#0B1F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                FAQ
              </button>
            </nav>

            <div className="flex items-center shrink-0">
              {onExitPublicManual && (
                <button
                  type="button"
                  onClick={onExitPublicManual}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Accedi alla Suite</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 sm:py-8">{contentBody}</main>
        <PortalFooter />
      </div>
    );
  }

  return contentBody;
};
