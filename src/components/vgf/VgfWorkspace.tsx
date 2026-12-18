import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileSignature,
  Lock,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  VGF_STATUS_META,
  VGF_TYPE_META,
  VGF_TYPE_ORDER,
  getScopedTradeInCompanies,
  getSuiteCompanyMeta,
  getVgfFormulaAlert,
  isNuova4mBackupCertifierEmail,
  isNuova4mOnlyProfile,
  isNuova4mPrimaryCertifierEmail,
  isPalmucciTradeInPrimaryCertifierEmail,
} from '../../constants/packages';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  createVgfRequest,
  deleteVgfRequest,
  formatTimestamp,
  getWhatsAppContacts,
  saveWhatsAppContact,
  subscribeActiveStaffDirectory,
  subscribeVgfRequests,
  updateVgfRequestDetails,
  type VgfRequestFormInput,
  type VgfWhatsAppContactsMap,
} from '../../services/vgfService';
import type {
  StaffDirectoryEntryDoc,
  TradeInCompany,
  UserProfileDoc,
  VgfRequestDoc,
  VgfStatus,
  VgfType,
} from '../../types';
import { computeVgfKmTotali, formatEuro, formatItalianNumber } from '../../utils/currency';
import { downloadVgfCertificatePdf } from '../../utils/pdfGenerator';
import { BuybackPactModal } from './BuybackPactModal';
import { VgfDetailModal } from './VgfDetailModal';
import { VgfFormModal } from './VgfFormModal';

interface VgfWorkspaceProps {
  userProfile: UserProfileDoc;
  initialRequestId?: string | null;
  onDeepLinkConsumed?: () => void;
}

export const VgfWorkspace: React.FC<VgfWorkspaceProps> = ({
  userProfile,
  initialRequestId,
  onDeepLinkConsumed,
}) => {
  const [requests, setRequests] = useState<VgfRequestDoc[]>([]);
  const [activeStaff, setActiveStaff] = useState<StaffDirectoryEntryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<TradeInCompany | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<VgfStatus | 'ALL'>('ALL');
  const [typeFilter, setTypeFilter] = useState<VgfType | 'ALL'>('ALL');

  // Modals
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<VgfRequestDoc | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [confirmDeleteReq, setConfirmDeleteReq] = useState<VgfRequestDoc | null>(null);
  const [buybackModalOpen, setBuybackModalOpen] = useState(false);
  const [buybackSourceReq, setBuybackSourceReq] = useState<VgfRequestDoc | null>(null);

  // WhatsApp contacts
  const [waContacts, setWaContacts] = useState<VgfWhatsAppContactsMap>({
    nuovo: null,
    usato: null,
    nuova4m_muffi: null,
    nuova4m_parenti: null,
  });
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waNuovoNome, setWaNuovoNome] = useState('');
  const [waNuovoTel, setWaNuovoTel] = useState('');
  const [waUsatoNome, setWaUsatoNome] = useState('');
  const [waUsatoTel, setWaUsatoTel] = useState('');
  const [waMuffiNome, setWaMuffiNome] = useState('Maurizio Muffi');
  const [waMuffiTel, setWaMuffiTel] = useState('');
  const [waParentiNome, setWaParentiNome] = useState('Massimiliano Parenti');
  const [waParentiTel, setWaParentiTel] = useState('');
  const [waSaving, setWaSaving] = useState(false);
  const [waSavedMsg, setWaSavedMsg] = useState<string | null>(null);

  const isAdmin = userProfile.role === 'admin';
  const isDirAmmNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isNuova4mUser = isNuova4mOnlyProfile(userProfile);
  const scopedCompanies = useMemo(() => {
    const allowed = new Set(getScopedTradeInCompanies(userProfile));
    return TRADE_IN_COMPANIES.filter((c) => allowed.has(c.value));
  }, [userProfile]);
  const canDeleteTestRows = isBootstrappedAdminEmail(userProfile.email);
  const canCreate =
    userProfile.role !== 'titolare' &&
    userProfile.role !== 'direttore_amministrativo' &&
    !isDirAmmNuova4m &&
    userProfile.role !== 'referente_bdc' &&
    userProfile.role !== 'addetto_ritiro_permute' &&
    userProfile.role !== 'back_office' &&
    userProfile.role !== 'back_office_palmucci' &&
    userProfile.role !== 'back_office_nuova4m';
  const canEditWaNuovo = isAdmin || (userProfile.role === 'resp_nuovo' && !isNuova4mUser);
  const canEditWaUsato =
    isAdmin ||
    (userProfile.role === 'resp_usato' && !isNuova4mUser) ||
    isPalmucciTradeInPrimaryCertifierEmail(userProfile.email);
  const canEditWaMuffi =
    isAdmin ||
    isNuova4mPrimaryCertifierEmail(userProfile.email) ||
    userProfile.role === 'resp_usato_nuova4m';
  const canEditWaParenti =
    isAdmin ||
    isNuova4mBackupCertifierEmail(userProfile.email) ||
    userProfile.role === 'resp_nuovo_nuova4m';
  const canOpenWaModal = canEditWaNuovo || canEditWaUsato || canEditWaMuffi || canEditWaParenti;

  useEffect(() => {
    setLoading(true);
    const unsubReqs = subscribeVgfRequests(
      userProfile,
      (items) => {
        setRequests(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );

    const unsubStaff = subscribeActiveStaffDirectory(
      (staff) => setActiveStaff(staff),
      () => {}
    );

    getWhatsAppContacts().then((res) => {
      setWaContacts(res);
      setWaNuovoNome(res.nuovo?.responsabileNome || '');
      setWaNuovoTel(res.nuovo?.telefono || '');
      setWaUsatoNome(res.usato?.responsabileNome || '');
      setWaUsatoTel(res.usato?.telefono || '');
      setWaMuffiNome(res.nuova4m_muffi?.responsabileNome || 'Maurizio Muffi');
      setWaMuffiTel(res.nuova4m_muffi?.telefono || '');
      setWaParentiNome(res.nuova4m_parenti?.responsabileNome || 'Massimiliano Parenti');
      setWaParentiTel(res.nuova4m_parenti?.telefono || '');
    });

    return () => {
      unsubReqs();
      unsubStaff();
    };
  }, [userProfile]);

  useEffect(() => {
    if (!initialRequestId || loading) return;
    const found = requests.find((r) => r.id === initialRequestId);
    if (found) {
      setSelectedRequestId(found.id);
      onDeepLinkConsumed?.();
    }
  }, [initialRequestId, loading, requests, onDeepLinkConsumed]);

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedRequestId) ?? null,
    [requests, selectedRequestId]
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      const resolvedCompany = r.azienda || 'PALMUCCI SPA';
      if (companyFilter !== 'ALL' && resolvedCompany !== companyFilter) return false;
      if (statusFilter !== 'ALL' && r.stato !== statusFilter) return false;
      if (typeFilter !== 'ALL' && r.tipoVgf !== typeFilter) return false;
      if (!q) return true;
      return (
        r.protocollo.toLowerCase().includes(q) ||
        r.clienteNome.toLowerCase().includes(q) ||
        r.marca.toLowerCase().includes(q) ||
        r.modello.toLowerCase().includes(q) ||
        r.targaOTelaio.toLowerCase().includes(q) ||
        r.venditoreNome.toLowerCase().includes(q) ||
        getSuiteCompanyMeta(r.azienda).label.toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, companyFilter, statusFilter, typeFilter]);

  const kpis = useMemo(() => {
    let pending = 0;
    let certified = 0;
    let certifiedTotal = 0;
    requests.forEach((r) => {
      if (r.stato === 'IN_ATTESA' || r.stato === 'PARZIALE' || r.stato === 'RETTIFICA_RICHIESTA') {
        pending += 1;
      }
      if (r.isUfficiale && !r.congelato) {
        certified += 1;
        certifiedTotal += r.vgfFinaleCertificato || 0;
      }
    });
    return {
      total: requests.length,
      pending,
      certified,
      certifiedTotal,
    };
  }, [requests]);

  const handleCreateOrUpdate = async (input: VgfRequestFormInput) => {
    if (editingRequest) {
      await updateVgfRequestDetails(editingRequest, input, userProfile, activeStaff);
      setEditingRequest(null);
    } else {
      const createdId = await createVgfRequest(input, userProfile, activeStaff);
      setSelectedRequestId(createdId);
    }
  };

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSaving(true);
    setWaSavedMsg(null);
    try {
      if (canEditWaNuovo) {
        await saveWhatsAppContact({
          side: 'nuovo',
          responsabileUid: userProfile.uid,
          responsabileNome: waNuovoNome || 'Responsabile Nuovo',
          telefono: waNuovoTel,
          actorUid: userProfile.uid,
        });
      }
      if (canEditWaUsato) {
        await saveWhatsAppContact({
          side: 'usato',
          responsabileUid: userProfile.uid,
          responsabileNome: waUsatoNome || 'Responsabile Usato',
          telefono: waUsatoTel,
          actorUid: userProfile.uid,
        });
      }
      if (canEditWaMuffi) {
        await saveWhatsAppContact({
          side: 'nuova4m_muffi',
          responsabileUid: userProfile.uid,
          responsabileNome: waMuffiNome || 'Maurizio Muffi',
          telefono: waMuffiTel,
          actorUid: userProfile.uid,
        });
      }
      if (canEditWaParenti) {
        await saveWhatsAppContact({
          side: 'nuova4m_parenti',
          responsabileUid: userProfile.uid,
          responsabileNome: waParentiNome || 'Massimiliano Parenti',
          telefono: waParentiTel,
          actorUid: userProfile.uid,
        });
      }
      const updated = await getWhatsAppContacts();
      setWaContacts(updated);
      setWaSavedMsg('Numeri WhatsApp salvati correttamente.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore salvataggio WhatsApp.');
    } finally {
      setWaSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteReq) return;
    try {
      await deleteVgfRequest(confirmDeleteReq.id);
      if (selectedRequestId === confirmDeleteReq.id) {
        setSelectedRequestId(null);
      }
      setConfirmDeleteReq(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore eliminazione pratica.');
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-5">
      {/* Executive Header Card */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/90">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#B00014] mb-1">
              <FileCheck2 className="w-4 h-4" />
              <span>Certificazione Valore Futuro Garantito · Gruppo Palmucci</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Registro Certificazioni VGF
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Operatore attivo: <strong className="text-[#0B1F42]">{userProfile.displayName}</strong>{' '}
              · {userProfile.sede}. Ogni certificato diventa ufficiale con la doppia validazione
              Responsabile Nuovo + Responsabile Usato.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canOpenWaModal && (
              <button
                type="button"
                onClick={() => {
                  setWaSavedMsg(null);
                  setWaModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0B1F42] text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                Contatti WhatsApp
              </button>
            )}

            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingRequest(null);
                  setFormModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Nuova Richiesta VGF
              </button>
            )}
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pratiche Totali
            </div>
            <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums mt-0.5">
              {kpis.total}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              In Attesa / Parziali
            </div>
            <div className="font-display text-2xl font-extrabold text-amber-700 tabular-nums mt-0.5">
              {kpis.pending}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Certificati Ufficiali
            </div>
            <div className="font-display text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {kpis.certified}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Valore VGF Certificato
            </div>
            <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums mt-0.5">
              {formatEuro(kpis.certifiedTotal)}
            </div>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters & High-Density Requests Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
        <div className="p-4 border-b border-slate-200/90 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca protocollo, azienda, cliente, veicolo, targa..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F42]"
            />
          </div>

          <div className="md:col-span-3">
            {scopedCompanies.length === 1 ? (
              <div className="w-full px-3 py-2 text-xs font-bold bg-blue-50 border border-blue-200 rounded-lg text-[#0B1F42]">
                {scopedCompanies[0].label} (esclusivo)
              </div>
            ) : (
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value as TradeInCompany | 'ALL')}
                className="w-full px-3 py-2 text-xs font-semibold bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Tutte le aziende ({scopedCompanies.length})</option>
                {scopedCompanies.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as VgfStatus | 'ALL')}
              className="w-full px-3 py-2 text-xs font-semibold bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="ALL">Tutti gli stati</option>
              <option value="IN_ATTESA">In attesa doppia firma</option>
              <option value="PARZIALE">Validazione parziale (1/2)</option>
              <option value="RETTIFICA_RICHIESTA">Rettifica in verifica</option>
              <option value="CERTIFICATO">Certificato ufficiale</option>
              <option value="RESPINTO">Respinto</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as VgfType | 'ALL')}
              className="w-full px-3 py-2 text-xs font-semibold bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="ALL">Tutte le formule VGF</option>
              {VGF_TYPE_ORDER.map((t) => (
                <option key={t} value={t}>
                  {VGF_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse text-left">
            <thead>
              <tr className="bg-[#0B1F42] text-slate-50">
                <th className="py-2.5 px-3.5 font-semibold">Protocollo &amp; Data</th>
                <th className="py-2.5 px-3 font-semibold">Cliente &amp; Consulente</th>
                <th className="py-2.5 px-3 font-semibold">Veicolo</th>
                <th className="py-2.5 px-3 font-semibold">Formula &amp; Piano</th>
                <th className="py-2.5 px-3 font-semibold text-right">Valore VGF</th>
                <th className="py-2.5 px-3 font-semibold">Firme (N / U)</th>
                <th className="py-2.5 px-3 font-semibold">Stato</th>
                <th className="py-2.5 px-3.5 font-semibold text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Caricamento pratiche VGF...
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <p className="font-display font-bold text-sm text-[#0B1F42]">
                      Nessuna pratica VGF trovata
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {canCreate
                        ? 'Premi "Nuova Richiesta VGF" per aprire la prima certificazione.'
                        : 'Non sono ancora presenti pratiche visibili per il tuo profilo.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const statusMeta = VGF_STATUS_META[req.stato];
                  const nuovoOk = req.approvazioneNuovo.validazioneFlag;
                  const usatoOk = req.approvazioneUsato.validazioneFlag;
                  const displayVal = req.isUfficiale ? req.vgfFinaleCertificato : req.vgfProposto;

                  return (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedRequestId(req.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B1F42] flex items-center gap-1.5">
                          {req.congelato && <Lock className="w-3.5 h-3.5 text-[#B00014]" />}
                          {req.protocollo}
                        </div>
                        <div className="text-[11px] font-bold text-[#B00014] mt-0.5">
                          {getSuiteCompanyMeta(req.azienda).shortLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {formatTimestamp(req.updatedAt)}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{req.clienteNome}</div>
                        <div className="text-[11px] text-slate-500">
                          {req.venditoreNome} · {req.sede}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0B1F42]">
                          {req.marca} {req.modello}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {req.tipoVendita} · {req.targaOTelaio || 'Senza targa'}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">
                          {VGF_TYPE_META[req.tipoVgf]?.shortLabel || req.tipoVgf}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {req.durataMesi} mesi ·{' '}
                          <strong className="text-slate-700">
                            {formatItalianNumber(
                              computeVgfKmTotali(req.kmAnnui, req.durataMesi, req.kmTotali),
                              0
                            )}{' '}
                            km tot
                          </strong>{' '}
                          ({formatItalianNumber(req.kmAnnui, 0)} km/a)
                        </div>
                        {(() => {
                          const alert = getVgfFormulaAlert(req.tipoVgf);
                          if (!alert) return null;
                          return (
                            <div
                              className={`text-[10px] font-bold mt-0.5 ${
                                alert.severity === 'critical'
                                  ? 'text-[#B00014]'
                                  : 'text-amber-800'
                              }`}
                            >
                              {alert.text}
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div
                          className={`inline-flex flex-col items-end px-3 py-1.5 rounded-lg border ${
                            req.isUfficiale
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                              : 'bg-[#0B1F42] border-[#0B1F42] border-l-4 border-l-[#B00014] text-white'
                          }`}
                        >
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider ${
                              req.isUfficiale ? 'text-emerald-700' : 'text-amber-300'
                            }`}
                          >
                            {req.isUfficiale ? 'VGF Certificato' : 'VGF Proposto'}
                          </span>
                          <span className="font-mono font-extrabold text-sm sm:text-base tabular-nums leading-tight">
                            {formatEuro(displayVal)}
                          </span>
                        </div>
                        {req.isUfficiale && req.vgfFinaleCertificato !== req.vgfProposto && (
                          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            Proposto: {formatEuro(req.vgfProposto)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-3 text-[11px] font-bold">
                          <span className={nuovoOk ? 'text-emerald-700' : 'text-slate-400'}>
                            N: {nuovoOk ? 'OK' : '—'}
                          </span>
                          <span className={usatoOk ? 'text-emerald-700' : 'text-slate-400'}>
                            U: {usatoOk ? 'OK' : '—'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {req.congelato ? (
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#B00014]">
                            <span className="w-2 h-2 rounded-full bg-[#B00014]" />
                            Congelato
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.textClass}`}>
                            <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                            {statusMeta.label}
                          </span>
                        )}
                      </td>

                      <td
                        className="py-3 px-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedRequestId(req.id)}
                            title="Apri pratica"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0B1F42] hover:bg-[#132E5E] text-white rounded-md text-[11px] font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Apri
                          </button>
                          {(() => {
                            const isCertifiedReady = Boolean(req.isUfficiale && !req.congelato);
                            return (
                              <>
                                <button
                                  type="button"
                                  disabled={!isCertifiedReady}
                                  onClick={() => {
                                    setBuybackSourceReq(req);
                                    setBuybackModalOpen(true);
                                  }}
                                  title={
                                    isCertifiedReady
                                      ? 'Compila e stampa Patto di Riacquisto con i dati VGF'
                                      : 'Patto di Riacquisto abilitato a certificazione VGF emessa'
                                  }
                                  className={`p-1.5 border rounded-md cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                    req.tipoVgf === 'FREE_VALUE'
                                      ? 'bg-amber-50 border-amber-300 hover:bg-amber-100 text-[#0B1F42]'
                                      : 'bg-white border-slate-300 hover:bg-slate-50 text-[#0B1F42]'
                                  }`}
                                >
                                  <FileSignature className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!isCertifiedReady}
                                  onClick={() =>
                                    downloadVgfCertificatePdf(
                                      req,
                                      VGF_TYPE_META[req.tipoVgf]?.label || req.tipoVgf
                                    )
                                  }
                                  title={
                                    isCertifiedReady
                                      ? 'Stampa Certificato Ufficiale VGF PDF'
                                      : 'Stampa certificato abilitata al completamento delle firme VGF'
                                  }
                                  className="p-1.5 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed text-[#0B1F42] rounded-md cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </>
                            );
                          })()}
                          {canDeleteTestRows && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReq(req)}
                              title="Elimina riga di prova (solo titolare utenza)"
                              className="p-1.5 text-red-700 bg-red-50 border border-red-200 hover:bg-[#B00014] hover:text-white hover:border-[#B00014] rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Form Modal (Create / Edit) */}
      {formModalOpen && (
        <VgfFormModal
          userProfile={userProfile}
          initialRequest={editingRequest}
          onClose={() => {
            setFormModalOpen(false);
            setEditingRequest(null);
          }}
          onSubmit={handleCreateOrUpdate}
        />
      )}

      {/* Detail & Dual Signature Modal */}
      {selectedRequest && (
        <VgfDetailModal
          request={selectedRequest}
          userProfile={userProfile}
          whatsAppContacts={waContacts}
          onClose={() => setSelectedRequestId(null)}
          onEditRequest={(req) => {
            setSelectedRequestId(null);
            setEditingRequest(req);
            setFormModalOpen(true);
          }}
          onOpenBuybackPact={(req) => {
            setSelectedRequestId(null);
            setBuybackSourceReq(req);
            setBuybackModalOpen(true);
          }}
        />
      )}

      {/* Patto di Riacquisto Free-Value Modal */}
      {buybackModalOpen && (
        <BuybackPactModal
          userProfile={userProfile}
          sourceRequest={buybackSourceReq}
          onClose={() => {
            setBuybackModalOpen(false);
            setBuybackSourceReq(null);
          }}
        />
      )}

      {/* WhatsApp Approver Contacts Modal */}
      {waModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0B1F42] px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display font-bold text-base">
                  Contatti WhatsApp Confermatori VGF
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWhatsApp} className="p-6 space-y-4">
              {waSavedMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>{waSavedMsg}</span>
                </div>
              )}

              {canEditWaNuovo && (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-[#0B1F42]">
                    Dott. M. Palmucci S.p.A. / Palmucci S.r.l. — Responsabile Nuovo
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={waNuovoNome}
                      onChange={(e) => setWaNuovoNome(e.target.value)}
                      placeholder="Nome e Cognome"
                      maxLength={120}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="tel"
                      value={waNuovoTel}
                      onChange={(e) => setWaNuovoTel(e.target.value)}
                      placeholder="+39 333 1234567"
                      maxLength={32}
                      className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {canEditWaUsato && (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                  <div className="text-xs font-bold text-[#0B1F42]">
                    Dott. M. Palmucci S.p.A. / Palmucci S.r.l. — Responsabile Usato
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={waUsatoNome}
                      onChange={(e) => setWaUsatoNome(e.target.value)}
                      placeholder="Nome e Cognome"
                      maxLength={120}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="tel"
                      value={waUsatoTel}
                      onChange={(e) => setWaUsatoTel(e.target.value)}
                      placeholder="+39 333 7654321"
                      maxLength={32}
                      className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {canEditWaParenti && (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                  <div className="text-xs font-bold text-[#0B1F42]">
                    Nuova 4M S.r.l. — Resp. Nuovo · Massimiliano Parenti ({NUOVA_4M_BACKUP_CERTIFIER_EMAIL})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={waParentiNome}
                      onChange={(e) => setWaParentiNome(e.target.value)}
                      placeholder="Massimiliano Parenti"
                      maxLength={120}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="tel"
                      value={waParentiTel}
                      onChange={(e) => setWaParentiTel(e.target.value)}
                      placeholder="+39 333 0000000"
                      maxLength={32}
                      className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {canEditWaMuffi && (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                  <div className="text-xs font-bold text-[#0B1F42]">
                    Nuova 4M S.r.l. — Resp. Usato · Maurizio Muffi ({NUOVA_4M_PRIMARY_CERTIFIER_EMAIL})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={waMuffiNome}
                      onChange={(e) => setWaMuffiNome(e.target.value)}
                      placeholder="Maurizio Muffi"
                      maxLength={120}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="tel"
                      value={waMuffiTel}
                      onChange={(e) => setWaMuffiTel(e.target.value)}
                      placeholder="+39 333 0000000"
                      maxLength={32}
                      className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setWaModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="submit"
                  disabled={waSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] rounded-lg cursor-pointer"
                >
                  {waSaving ? 'Salvataggio...' : 'Salva Numeri'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal (massi.canaccini@gmail.com ONLY) */}
      {confirmDeleteReq && canDeleteTestRows && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#0B1F42]">
              Elimina Pratica {confirmDeleteReq.protocollo}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Confermi di voler eliminare definitivamente la pratica VGF di{' '}
              <strong>{confirmDeleteReq.clienteNome}</strong> ({confirmDeleteReq.marca}{' '}
              {confirmDeleteReq.modello})?
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteReq(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg cursor-pointer"
              >
                Elimina Pratica
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
