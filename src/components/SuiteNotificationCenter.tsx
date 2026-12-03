import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calculator,
  CarFront,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  Mail,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { SuiteNotificationItem } from '../hooks/useSuiteNotifications';
import type { SuiteModuleView } from '../types';

interface SuiteNotificationCenterProps {
  notifications: SuiteNotificationItem[];
  actionCount: number;
  unreadNewsCount: number;
  totalBadgeCount: number;
  onSelectModule: (module: SuiteModuleView) => void;
  onMarkItemRead: (signature: string) => void;
  onMarkAllNewsRead: () => void;
}

type TabKey = 'all' | 'action' | 'news';

function formatRelativeTime(timestampMs: number): string {
  if (!timestampMs) return '';
  const diffMs = Date.now() - timestampMs;
  if (diffMs < 60_000) return 'Adesso';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin} min fa`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} h fa`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} gg fa`;
  return new Date(timestampMs).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
  });
}

function ModuleIcon({ module, className }: { module: SuiteModuleView; className?: string }) {
  if (module === 'riepilogo_sconti') return <Calculator className={className} />;
  if (module === 'gestione_finanziamenti') return <ClipboardList className={className} />;
  if (module === 'bo_messages') return <Mail className={className} />;
  if (module === 'vgf') return <FileCheck2 className={className} />;
  if (module === 'permuta') return <CarFront className={className} />;
  if (module === 'users') return <Users className={className} />;
  return <Bell className={className} />;
}

export const SuiteNotificationCenter: React.FC<SuiteNotificationCenterProps> = ({
  notifications,
  actionCount,
  unreadNewsCount,
  totalBadgeCount,
  onSelectModule,
  onMarkItemRead,
  onMarkAllNewsRead,
}) => {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const visibleItems = notifications.filter((item) => {
    if (activeTab === 'action') return item.kind === 'action';
    if (activeTab === 'news') return item.kind === 'news';
    return true;
  });

  const handleItemClick = (item: SuiteNotificationItem) => {
    if (item.kind === 'news' && !item.read) {
      onMarkItemRead(item.signature);
    }
    onSelectModule(item.module);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifiche Suite${totalBadgeCount > 0 ? ` (${totalBadgeCount})` : ''}`}
        aria-expanded={open}
        className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors cursor-pointer ${
          open
            ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
            : actionCount > 0
              ? 'bg-red-50/80 border-red-200 text-[#B00014] hover:bg-red-100'
              : unreadNewsCount > 0
                ? 'bg-slate-50 border-[#0B1F42]/25 text-[#0B1F42] hover:bg-slate-100'
                : 'bg-white border-slate-200 text-slate-600 hover:text-[#0B1F42] hover:border-slate-300'
        }`}
      >
        <Bell className="w-4 h-4" />
        {totalBadgeCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center text-white shadow-xs ${
              actionCount > 0 ? 'bg-[#B00014]' : 'bg-[#0B1F42]'
            }`}
          >
            {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[410px] bg-white border border-slate-200 rounded-2xl shadow-[0_14px_38px_rgba(11,31,66,0.18)] z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-[#0B1F42] text-white flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold leading-tight">
                Notifiche &amp; Operazioni Suite
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                {actionCount > 0
                  ? `${actionCount} da gestire · ${unreadNewsCount} novità non lette`
                  : unreadNewsCount > 0
                    ? `${unreadNewsCount} novità non lette`
                    : 'Nessuna operazione in sospeso'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadNewsCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllNewsRead}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                  title="Segna tutte le novità come lette"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Segna lette</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Chiudi notifiche"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'Tutte', count: notifications.length },
                { key: 'action', label: 'Da Fare', count: actionCount },
                { key: 'news', label: 'Novità', count: unreadNewsCount },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      className={`font-mono text-[10px] tabular-nums px-1.5 py-0.2 rounded ${
                        active
                          ? 'bg-white/20 text-white'
                          : tab.key === 'action'
                            ? 'bg-red-100 text-[#B00014]'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* List */}
          <div className="max-h-[390px] overflow-y-auto divide-y divide-slate-100">
            {visibleItems.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <p className="font-display font-bold text-xs text-[#0B1F42]">
                  Tutto aggiornato
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeTab === 'action'
                    ? 'Non hai operazioni in sospeso in questo momento.'
                    : activeTab === 'news'
                      ? 'Nessuna novità recente negli ultimi 14 giorni.'
                      : 'Nessuna notifica o operazione da segnalare.'}
                </p>
              </div>
            ) : (
              visibleItems.slice(0, 35).map((item) => {
                const isAction = item.kind === 'action';
                const isUrgent = item.priority === 'urgent';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3 ${
                      isAction
                        ? 'bg-red-50/35'
                        : !item.read
                          ? 'bg-sky-50/40'
                          : 'bg-white opacity-80'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isAction && isUrgent
                          ? 'bg-[#B00014] text-white'
                          : isAction
                            ? 'bg-amber-600 text-white'
                            : !item.read
                              ? 'bg-[#0B1F42] text-white'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <ModuleIcon module={item.module} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider ${
                            isAction ? 'text-[#B00014]' : 'text-slate-500'
                          }`}
                        >
                          {item.moduleLabel} · {isAction ? 'Operazione' : 'Novità'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {formatRelativeTime(item.timestampMs)}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-[#0B1F42] leading-snug truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface SuiteLiveToastProps {
  toast: SuiteNotificationItem | null;
  onOpenModule: (item: SuiteNotificationItem) => void;
  onDismiss: () => void;
}

export const SuiteLiveToast: React.FC<SuiteLiveToastProps> = ({
  toast,
  onOpenModule,
  onDismiss,
}) => {
  if (!toast) return null;
  const isAction = toast.kind === 'action';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[330px] sm:w-[375px] bg-white border-2 border-[#0B1F42] rounded-2xl shadow-[0_14px_34px_rgba(11,31,66,0.22)] p-3.5 flex items-start gap-3"
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          isAction ? 'bg-[#B00014] text-white' : 'bg-[#0B1F42] text-white'
        }`}
      >
        {isAction ? <AlertTriangle className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider ${
              isAction ? 'text-[#B00014]' : 'text-[#0B1F42]'
            }`}
          >
            {toast.moduleLabel} · {isAction ? 'Nuova Operazione' : 'Aggiornamento'}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Chiudi avviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="text-xs font-extrabold text-[#0B1F42] leading-snug">{toast.title}</div>
        <div className="text-[11px] text-slate-600 leading-snug line-clamp-2">{toast.subtitle}</div>
        <button
          type="button"
          onClick={() => onOpenModule(toast)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:text-[#8E0010] pt-0.5 cursor-pointer"
        >
          <span>Apri subito</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
