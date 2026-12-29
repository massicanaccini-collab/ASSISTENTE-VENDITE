import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canBackOfficeRoleHandleCompany,
  isFinancingPalmucciEvaluatorEmail,
  isNuova4mBackupCertifierEmail,
  isNuova4mOnlyProfile,
  isNuova4mPrimaryCertifierEmail,
  isPalmucciCommercialBrand,
  isPalmucciCommercialCertifierProfile,
  isPalmucciTradeInPrimaryCertifierEmail,
  isRespNuovoNuova4mRole,
  isRespUsatoNuova4mRole,
  isRiepilogoPalmucciPrimaryCertifierEmail,
} from '../constants/packages';
import {
  BACKOFFICE_MESSAGE_DEPARTMENT_LABELS,
  canUserManageBackOfficeMessageForCompany,
  subscribeBackOfficeMessages,
} from '../services/backOfficeMessageService';
import {
  canUserEvaluateFinancingApplication,
  getEffectiveFinancingStatus,
  subscribeFinancingApplications,
  subscribeFinancingCommunications,
} from '../services/financingApplicationService';
import { isBootstrappedAdminEmail } from '../services/firestoreService';
import {
  canSellerEditReopenedDiscountSummary,
  canUserApprovePrintableDiscountSummary,
  canUserCertifyDiscountSummary,
  canUserCertifyUsedDiscountSummary,
  canUserEditDiscountSummary,
  canUserValidateDiscountSummary,
  hasNuovoSignature,
  hasUsedSignature,
  isSummaryValidatedWithoutDigitalCert,
  subscribeDiscountSummaries,
} from '../services/riepilogoScontiService';
import { canUserCertifyTradeIn, subscribeTradeIns } from '../services/tradeInService';
import { subscribeVgfRequests, timestampToMillis } from '../services/vgfService';
import type {
  BackOfficeMessageDoc,
  DiscountSummaryDoc,
  FinancingApplicationDoc,
  FinancingCommunicationDoc,
  SuiteModuleView,
  TradeInDoc,
  UserProfileDoc,
  VgfRequestDoc,
} from '../types';
import { formatEuro } from '../utils/currency';

export type SuiteNotificationKind = 'action' | 'news';
export type SuiteNotificationPriority = 'urgent' | 'normal';

export interface SuiteNotificationItem {
  id: string;
  signature: string;
  kind: SuiteNotificationKind;
  priority: SuiteNotificationPriority;
  module: SuiteModuleView;
  moduleLabel: string;
  title: string;
  subtitle: string;
  timestampMs: number;
  read: boolean;
}

export interface SuiteNotificationModuleCounts {
  riepilogo_sconti: number;
  gestione_finanziamenti: number;
  bo_messages: number;
  vgf: number;
  permuta: number;
  users: number;
}

interface UseSuiteNotificationsParams {
  userProfile: UserProfileDoc | null;
  canUseVgf: boolean;
  canUsePermuta: boolean;
  isSuiteAdmin: boolean;
  pendingUsersCount: number;
}

const NEWS_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_STORED_READ_SIGNATURES = 350;

function readStoredSignatures(uid: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(`gp_suite_notif_read_${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function writeStoredSignatures(uid: string, signatures: Set<string>): void {
  try {
    const list = Array.from(signatures).slice(-MAX_STORED_READ_SIGNATURES);
    window.localStorage.setItem(`gp_suite_notif_read_${uid}`, JSON.stringify(list));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

function summaryTimestampMs(item: DiscountSummaryDoc): number {
  return (
    timestampToMillis(item.updatedAt) ||
    timestampToMillis(item.certifiedAt) ||
    timestampToMillis(item.createdAt) ||
    0
  );
}

function vgfTimestampMs(item: VgfRequestDoc): number {
  return (
    timestampToMillis(item.updatedAt) ||
    timestampToMillis(item.dataCertificazioneFinale) ||
    timestampToMillis(item.createdAt) ||
    0
  );
}

function toMillisSafe(ts: unknown): number {
  const fromFs = timestampToMillis(ts);
  if (fromFs > 0) return fromFs;
  if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function tradeInTimeMs(item: TradeInDoc): number {
  return (
    toMillisSafe(item.updatedAt) ||
    toMillisSafe(item.certifiedAt) ||
    toMillisSafe(item.createdAt) ||
    0
  );
}

function buildSummaryClientVehicle(item: DiscountSummaryDoc): string {
  const cognome = (item.clienteCognome ?? item.payload?.clienteCognome ?? '').trim();
  const nome = (item.clienteNome ?? item.payload?.clienteNome ?? '').trim();
  const cliente = `${cognome} ${nome}`.trim();
  const vehicle = `${item.marca} ${item.modello}`.trim();
  const parts = [item.protocollo, vehicle, cliente].filter(Boolean);
  return parts.join(' · ');
}

export function useSuiteNotifications({
  userProfile,
  canUseVgf,
  canUsePermuta,
  isSuiteAdmin,
  pendingUsersCount,
}: UseSuiteNotificationsParams) {
  const [summaries, setSummaries] = useState<DiscountSummaryDoc[]>([]);
  const [boMessages, setBoMessages] = useState<BackOfficeMessageDoc[]>([]);
  const [financingApps, setFinancingApps] = useState<FinancingApplicationDoc[]>([]);
  const [financingComms, setFinancingComms] = useState<FinancingCommunicationDoc[]>([]);
  const [vgfRequests, setVgfRequests] = useState<VgfRequestDoc[]>([]);
  const [tradeIns, setTradeIns] = useState<TradeInDoc[]>([]);
  const [readSignatures, setReadSignatures] = useState<Set<string>>(() => new Set());
  const [liveToast, setLiveToast] = useState<SuiteNotificationItem | null>(null);

  const hydratedRef = useRef(false);
  const seenSignaturesRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  // Reset read set & hydration gate on user switch
  useEffect(() => {
    hydratedRef.current = false;
    seenSignaturesRef.current = new Set();
    setLiveToast(null);
    if (!userProfile?.uid) {
      setReadSignatures(new Set());
      return;
    }
    setReadSignatures(readStoredSignatures(userProfile.uid));
    const armTimer = window.setTimeout(() => {
      hydratedRef.current = true;
    }, 2600);
    return () => window.clearTimeout(armTimer);
  }, [userProfile?.uid]);

  const isBdcOnlyRole = userProfile?.role === 'referente_bdc';
  const isAddettoRitiroPermute = userProfile?.role === 'addetto_ritiro_permute';
  const isNotificationsMuted = isBootstrappedAdminEmail(userProfile?.email);
  const isFinancingOnlyNotifications = isFinancingPalmucciEvaluatorEmail(userProfile?.email);

  // Live subscription: Riepilogo Sconti (all active Suite users except Referente BDC, Addetto Ritiro Permute, muted profile, or financing-only profile)
  useEffect(() => {
    if (
      !userProfile ||
      !userProfile.active ||
      isBdcOnlyRole ||
      isAddettoRitiroPermute ||
      isNotificationsMuted ||
      isFinancingOnlyNotifications
    ) {
      setSummaries([]);
      return;
    }
    const unsub = subscribeDiscountSummaries(
      userProfile,
      (items) => setSummaries(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => unsub();
  }, [
    userProfile,
    isBdcOnlyRole,
    isAddettoRitiroPermute,
    isNotificationsMuted,
    isFinancingOnlyNotifications,
  ]);

  // Live subscription: Certificazione VGF (only if user has VGF access)
  useEffect(() => {
    if (
      !userProfile ||
      !userProfile.active ||
      !canUseVgf ||
      isBdcOnlyRole ||
      isAddettoRitiroPermute ||
      isNotificationsMuted ||
      isFinancingOnlyNotifications
    ) {
      setVgfRequests([]);
      return;
    }
    const unsub = subscribeVgfRequests(
      userProfile,
      (items) => setVgfRequests(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => unsub();
  }, [
    userProfile,
    canUseVgf,
    isBdcOnlyRole,
    isAddettoRitiroPermute,
    isNotificationsMuted,
    isFinancingOnlyNotifications,
  ]);

  // Live subscription: Certificazione Permuta (only if user has Permuta access)
  useEffect(() => {
    if (
      !userProfile ||
      !userProfile.active ||
      !canUsePermuta ||
      isBdcOnlyRole ||
      isNotificationsMuted ||
      isFinancingOnlyNotifications
    ) {
      setTradeIns([]);
      return;
    }
    const unsub = subscribeTradeIns(
      userProfile,
      (items) => setTradeIns(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => unsub();
  }, [userProfile, canUsePermuta, isBdcOnlyRole, isNotificationsMuted, isFinancingOnlyNotifications]);

  // Live subscription: Comunicazioni Back Office
  useEffect(() => {
    if (
      !userProfile ||
      !userProfile.active ||
      isBdcOnlyRole ||
      isAddettoRitiroPermute ||
      isNotificationsMuted ||
      isFinancingOnlyNotifications
    ) {
      setBoMessages([]);
      return;
    }
    const unsub = subscribeBackOfficeMessages(
      userProfile,
      (items) => setBoMessages(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => unsub();
  }, [
    userProfile,
    isBdcOnlyRole,
    isAddettoRitiroPermute,
    isNotificationsMuted,
    isFinancingOnlyNotifications,
  ]);

  // Live subscription: Gestione Finanziamenti & Comunicazione Finanziamenti
  useEffect(() => {
    if (
      !userProfile ||
      !userProfile.active ||
      isBdcOnlyRole ||
      isAddettoRitiroPermute ||
      isNotificationsMuted
    ) {
      setFinancingApps([]);
      setFinancingComms([]);
      return;
    }
    const unsubApps = subscribeFinancingApplications(
      userProfile,
      (items) => setFinancingApps(items),
      () => {
        // Non-blocking in notification center
      }
    );
    const unsubComms = subscribeFinancingCommunications(
      userProfile,
      (items) => setFinancingComms(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => {
      unsubApps();
      unsubComms();
    };
  }, [userProfile, isBdcOnlyRole, isAddettoRitiroPermute, isNotificationsMuted]);

  const reopenedSummaries = useMemo(() => {
    if (!userProfile || isNotificationsMuted || isFinancingOnlyNotifications) return [];
    return summaries.filter((s) => canSellerEditReopenedDiscountSummary(userProfile, s));
  }, [summaries, userProfile, isNotificationsMuted, isFinancingOnlyNotifications]);

  const unreadBackOfficeMessages = useMemo(() => {
    if (!userProfile || isNotificationsMuted || isFinancingOnlyNotifications) return [];
    return boMessages.filter(
      (m) => m.recipientUid === userProfile.uid && m.status === 'APERTO'
    );
  }, [boMessages, userProfile, isNotificationsMuted, isFinancingOnlyNotifications]);

  const notifications = useMemo<SuiteNotificationItem[]>(() => {
    if (!userProfile || !userProfile.active || isNotificationsMuted) return [];
    const nowMs = Date.now();
    const cutoffMs = nowMs - NEWS_WINDOW_MS;
    const items: SuiteNotificationItem[] = [];
    const isBackOffice = canUserEditDiscountSummary(userProfile);
    const isExecutive =
      userProfile.role === 'titolare' ||
      userProfile.role === 'direttore_amministrativo' ||
      userProfile.role === 'direttore_amministrativo_nuova4m' ||
      userProfile.role === 'admin';

    // -----------------------------------------------------------------------
    // 0. COMUNICAZIONI BACK OFFICE -> VENDITORI
    // -----------------------------------------------------------------------
    boMessages.forEach((m) => {
      const ts =
        timestampToMillis(m.updatedAt) ||
        timestampToMillis(m.createdAt) ||
        0;
      const isRecipient = m.recipientUid === userProfile.uid;
      const canManageThis = canUserManageBackOfficeMessageForCompany(userProfile, m.company);
      const depLabel = BACKOFFICE_MESSAGE_DEPARTMENT_LABELS[m.reparto];
      const refParts = [m.clienteRiferimento, m.veicoloRiferimento, m.praticaRiferimento]
        .filter(Boolean)
        .join(' · ');

      if (isRecipient && m.status === 'APERTO') {
        const sig = `bom:open:${m.id}:${timestampToMillis(m.backOfficeFollowUpAt) || ts}`;
        items.push({
          id: `bom-open-${m.id}`,
          signature: sig,
          kind: 'action',
          priority: 'urgent',
          module: 'bo_messages',
          moduleLabel: 'Messaggi Back Office',
          title: `${m.priorita === 'URGENTE' ? '[URGENTE] ' : ''}${m.oggetto}`,
          subtitle: `${depLabel}${refParts ? ` · ${refParts}` : ''} — Da ${m.senderName}: ${m.messaggio}`,
          timestampMs: ts,
          read: false,
        });
      } else if (canManageThis && m.status === 'RISPOSTO') {
        const sig = `bom:reply:${m.id}:${timestampToMillis(m.sellerRepliedAt) || ts}`;
        items.push({
          id: `bom-reply-${m.id}`,
          signature: sig,
          kind: 'action',
          priority: 'normal',
          module: 'bo_messages',
          moduleLabel: 'Messaggi Back Office',
          title: `Risposta venditore ${m.recipientName}: ${m.oggetto}`,
          subtitle: m.sellerReply || `${depLabel} · Verifica e segna risolto`,
          timestampMs: ts,
          read: false,
        });
      }
    });

    // -----------------------------------------------------------------------
    // 0.5 GESTIONE FINANZIAMENTI
    // -----------------------------------------------------------------------
    financingApps.forEach((f) => {
      const ts =
        timestampToMillis(f.updatedAt) ||
        timestampToMillis(f.submittedAt) ||
        timestampToMillis(f.createdAt) ||
        0;
      const isRecent = ts === 0 || ts >= cutoffMs;
      const isOwn = f.sellerUid === userProfile.uid;
      const isEvaluator = canUserEvaluateFinancingApplication(userProfile, f.company);
      const summaryLine = `${f.protocollo} · ${f.clienteLabel} · ${f.veicoloLabel}`;

      const effectiveStatus = getEffectiveFinancingStatus(f);

      if (effectiveStatus === 'IN_VALUTAZIONE' && isEvaluator) {
        items.push({
          id: `fin-eval-${f.id}`,
          signature: `fin:eval:${f.id}:${timestampToMillis(f.submittedAt) || ts}`,
          kind: 'action',
          priority: 'urgent',
          module: 'gestione_finanziamenti',
          moduleLabel: 'Gestione Finanziamenti',
          title: `Pratica da lavorare in Uff. Finanziamenti: ${f.protocollo}`,
          subtitle: `${f.clienteLabel} (${f.societa}) · ${f.totalDocsCount} documenti · Venditore: ${f.sellerName}`,
          timestampMs: ts,
          read: false,
        });
      } else if (effectiveStatus === 'INTEGRAZIONE_RICHIESTA' && isOwn) {
        items.push({
          id: `fin-integ-${f.id}`,
          signature: `fin:integ:${f.id}:${timestampToMillis(f.evaluatedAt) || ts}`,
          kind: 'action',
          priority: 'urgent',
          module: 'gestione_finanziamenti',
          moduleLabel: 'Gestione Finanziamenti',
          title: `Richiesta integrazione finanziamento: ${f.protocollo}`,
          subtitle: f.evaluatorNotes
            ? `${f.clienteLabel} — ${f.evaluatorNotes}`
            : `${summaryLine} · Verifica richiesta della finanziaria`,
          timestampMs: ts,
          read: false,
        });
      } else if (
        isRecent &&
        isOwn &&
        (effectiveStatus === 'APPROVATA' ||
          effectiveStatus === 'LIQUIDATA' ||
          effectiveStatus === 'RESPINTA' ||
          effectiveStatus === 'ANNULLATA' ||
          effectiveStatus === 'IN_LAVORAZIONE')
      ) {
        const sig = `fin:status:${f.id}:${effectiveStatus}:${timestampToMillis(f.lastStepAt || f.evaluatedAt) || ts}`;
        items.push({
          id: `fin-status-${f.id}`,
          signature: sig,
          kind: 'news',
          priority:
            effectiveStatus === 'RESPINTA' || effectiveStatus === 'ANNULLATA' ? 'urgent' : 'normal',
          module: 'gestione_finanziamenti',
          moduleLabel: 'Gestione Finanziamenti',
          title:
            effectiveStatus === 'LIQUIDATA'
              ? `Finanziamento liquidato: ${f.protocollo}`
              : effectiveStatus === 'APPROVATA'
                ? `Finanziamento approvato / deliberato: ${f.protocollo}`
                : effectiveStatus === 'RESPINTA'
                  ? `Finanziamento respinto: ${f.protocollo}`
                  : effectiveStatus === 'ANNULLATA'
                    ? `Finanziamento annullato: ${f.protocollo}`
                    : `Finanziamento in valutazione presso la finanziaria: ${f.protocollo}`,
          subtitle:
            f.lastStepComment || f.evaluatorNotes
              ? `${f.clienteLabel} · ${f.lastStepComment || f.evaluatorNotes}`
              : summaryLine,
          timestampMs: ts,
          read: readSignatures.has(sig),
        });
      }
    });

    // -----------------------------------------------------------------------
    // 0.6 COMUNICAZIONE FINANZIAMENTI (Variazioni step & comunicazioni)
    // -----------------------------------------------------------------------
    financingComms.forEach((c) => {
      const ts = timestampToMillis(c.updatedAt) || timestampToMillis(c.createdAt) || 0;
      const isSellerRecipient = c.sellerUid === userProfile.uid;
      const isBoRecipient =
        c.notifyBackOffice &&
        c.senderUid !== userProfile.uid &&
        !c.readByBackOfficeAt &&
        canUserEvaluateFinancingApplication(userProfile, c.company);

      if (isSellerRecipient && c.status === 'NON_LETTA') {
        items.push({
          id: `fcom-seller-${c.id}`,
          signature: `fcom:seller:${c.id}`,
          kind: 'action',
          priority:
            c.newStatus === 'INTEGRAZIONE_RICHIESTA' ||
            c.newStatus === 'RESPINTA' ||
            c.newStatus === 'ANNULLATA'
              ? 'urgent'
              : 'normal',
          module: 'gestione_finanziamenti',
          moduleLabel: 'Comunicazione Finanziamenti',
          title: `${c.stepLabel} · ${c.protocollo}`,
          subtitle: c.comment
            ? `${c.clienteLabel} — ${c.comment}`
            : `${c.clienteLabel} · ${c.veicoloLabel}`,
          timestampMs: ts,
          read: false,
        });
      } else if (isBoRecipient) {
        items.push({
          id: `fcom-bo-${c.id}`,
          signature: `fcom:bo:${c.id}`,
          kind: 'action',
          priority: 'normal',
          module: 'gestione_finanziamenti',
          moduleLabel: 'Comunicazione Finanziamenti',
          title: `Comunicazione Finanziamento (${c.protocollo}): ${c.stepLabel}`,
          subtitle: `${c.clienteLabel} · Venditore: ${c.sellerName}${
            c.comment ? ` — ${c.comment}` : ''
          }`,
          timestampMs: ts,
          read: false,
        });
      }
    });

    // -----------------------------------------------------------------------
    // 1. RIEPILOGHI SCONTI (NUOVO / KM ZERO & USATO)
    // -----------------------------------------------------------------------
    summaries.forEach((s) => {
      const ts = summaryTimestampMs(s);
      const isRecent = ts === 0 || ts >= cutoffMs;
      const isUsato = s.tipoVettura === 'USATO';
      const sectionTag = isUsato ? 'Usato' : 'Nuovo/Km0';
      const labelLine = buildSummaryClientVehicle(s);
      let emittedAction = false;

      // Seller reopened by Back Office
      if (canSellerEditReopenedDiscountSummary(userProfile, s)) {
        const sig = `rs:reopen:${s.id}:${s.revisionCount}:${s.reopenRequest?.note || ''}`;
        items.push({
          id: `rs-reopen-${s.id}`,
          signature: sig,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: `Da correggere (${sectionTag}): ${s.protocollo}`,
          subtitle: s.reopenRequest?.note
            ? `${s.marca} ${s.modello} — Nota BO: ${s.reopenRequest.note}`
            : `${labelLine} · Riaperto dal Back Office`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      // Back Office queue (IN_VERIFICA_BO or MODIFICATO_BO for their company)
      if (
        !emittedAction &&
        isBackOffice &&
        canBackOfficeRoleHandleCompany(userProfile.role, s.company) &&
        !s.isFrozen
      ) {
        if (s.status === 'IN_VERIFICA_BO') {
          items.push({
            id: `rs-bo-verify-${s.id}`,
            signature: `rs:bo_verify:${s.id}:${s.revisionCount}:${ts}`,
            kind: 'action',
            priority: 'urgent',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: `Verifica e Validazione Back Office (${sectionTag}): ${s.protocollo}`,
            subtitle: `${labelLine} · Venditore: ${s.sellerName}`,
            timestampMs: ts,
            read: false,
          });
          emittedAction = true;
        } else if (s.status === 'MODIFICATO_BO') {
          items.push({
            id: `rs-bo-mod-${s.id}`,
            signature: `rs:bo_mod:${s.id}:${s.revisionCount}:${ts}`,
            kind: 'action',
            priority: 'normal',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: `Pratica modificata da validare (${sectionTag}): ${s.protocollo}`,
            subtitle: `${labelLine} · Valida e congela in Certificate / Validate`,
            timestampMs: ts,
            read: false,
          });
          emittedAction = true;
        }
      }

      // Nuova 4M validation action (Massimiliano Parenti OR Back Office Nuova 4M)
      if (
        !emittedAction &&
        s.company === 'NUOVA 4M SRL' &&
        s.status === 'IN_ATTESA' &&
        !s.isFrozen &&
        canUserValidateDiscountSummary(userProfile, s)
      ) {
        items.push({
          id: `rs-validate-n4m-${s.id}`,
          signature: `rs:validate_n4m:${s.id}:${s.revisionCount}`,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: `Validazione richiesta (Nuova 4M · ${sectionTag}): ${s.protocollo}`,
          subtitle: `${labelLine} · Venditore: ${s.sellerName}`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      // Primary certification action (legacy digital cert — disabled across all companies)
      if (
        !emittedAction &&
        s.status === 'IN_ATTESA' &&
        !s.isFrozen &&
        canUserCertifyDiscountSummary(userProfile, s.company, s.tipoVettura, s.marca) &&
        !hasNuovoSignature(s)
      ) {
        const isCommSummary = s.company !== 'NUOVA 4M SRL' && isPalmucciCommercialBrand(s.marca);
        items.push({
          id: `rs-cert-nuovo-${s.id}`,
          signature: `rs:cert_nuovo:${s.id}:${s.revisionCount}`,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: isCommSummary
            ? `Firma Veicoli Commerciali richiesta: ${s.protocollo}`
            : isUsato
              ? `Firma Usato richiesta: ${s.protocollo}`
              : `Firma Resp. Nuovo richiesta: ${s.protocollo}`,
          subtitle: isUsato
            ? `${labelLine} · Usato (${s.societa})`
            : `${labelLine} · ${s.societa}`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      // Referente Usato certification action on Nuovo/Km0 with valued trade-in (stefano.palmucci@palmucci.it / alt. christian.mendola@palmucci.it)
      if (
        !emittedAction &&
        s.status === 'IN_ATTESA' &&
        !s.isFrozen &&
        canUserCertifyUsedDiscountSummary(userProfile, s) &&
        !hasUsedSignature(s)
      ) {
        items.push({
          id: `rs-cert-usato-${s.id}`,
          signature: `rs:cert_usato:${s.id}:${s.revisionCount}`,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: `Firma Ref. Usato richiesta: ${s.protocollo}`,
          subtitle: `${labelLine} · Usato di valore (${s.societa})`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      // Nuova 4M Back Office print-approval action after certification
      if (
        !emittedAction &&
        s.company === 'NUOVA 4M SRL' &&
        s.status === 'CERTIFICATO' &&
        !s.printableApprovedByBackOffice &&
        !s.isFrozen &&
        canUserApprovePrintableDiscountSummary(userProfile, s)
      ) {
        items.push({
          id: `rs-n4m-print-${s.id}`,
          signature: `rs:n4m_print:${s.id}:${s.certificateCode || s.revisionCount}`,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: `Abilita stampa PDF (Nuova 4M): ${s.protocollo}`,
          subtitle: `${labelLine} · Certificato — pronto per sblocco stampa Back Office Nuova 4M`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      // News updates for Riepiloghi Sconti (last 14 days, if no action already emitted for this doc)
      if (!emittedAction && isRecent) {
        const isOwn = s.sellerUid === userProfile.uid;
        const isRelevantBo =
          isBackOffice && canBackOfficeRoleHandleCompany(userProfile.role, s.company);

        if (s.isFrozen && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `rs:frozen:${s.id}:${timestampToMillis(s.frozenAt)}`;
          items.push({
            id: `rs-frozen-${s.id}`,
            signature: sig,
            kind: 'news',
            priority: 'urgent',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: `Pratica congelata (${sectionTag}): ${s.protocollo}`,
            subtitle: `${labelLine}${s.frozenNote ? ` · ${s.frozenNote}` : ''}`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (s.status === 'CERTIFICATO' && (isOwn || isRelevantBo || isExecutive)) {
          const isValidated = isSummaryValidatedWithoutDigitalCert(s);
          const isNuova4mWaitingPrint =
            s.company === 'NUOVA 4M SRL' && !s.printableApprovedByBackOffice;
          const sig = `rs:cert:${s.id}:${s.certificateCode || ts}:${
            s.printableApprovedByBackOffice ? 'print' : 'cert'
          }`;
          items.push({
            id: `rs-cert-${s.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: isNuova4mWaitingPrint
              ? `Riepilogo ${sectionTag} certificato (in attesa stampa BO Nuova 4M): ${s.protocollo}`
              : isRelevantBo
                ? `Pronto per stampa PDF (${sectionTag}): ${s.protocollo}`
                : isValidated
                  ? `Riepilogo ${sectionTag} validato e congelato: ${s.protocollo}`
                  : `Riepilogo ${sectionTag} certificato e stampabile: ${s.protocollo}`,
            subtitle: `${labelLine}${
              s.certifiedByName
                ? ` · ${isValidated ? 'Validato da' : 'Firma'}: ${s.certifiedByName}`
                : ''
            }`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (s.status === 'RESPINTO' && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `rs:rej:${s.id}:${timestampToMillis(s.rejectedAt) || ts}`;
          items.push({
            id: `rs-rej-${s.id}`,
            signature: sig,
            kind: 'news',
            priority: 'urgent',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: `Riepilogo ${sectionTag} respinto: ${s.protocollo}`,
            subtitle: s.rejectionReason
              ? `${labelLine} · ${s.rejectionReason}`
              : labelLine,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (
          (s.status === 'IN_VERIFICA_BO' ||
            (s.status === 'IN_ATTESA' && s.company === 'NUOVA 4M SRL')) &&
          isExecutive
        ) {
          const sig = `rs:new:${s.id}:${s.revisionCount}`;
          items.push({
            id: `rs-new-${s.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: `Nuovo Riepilogo ${sectionTag}: ${s.protocollo}`,
            subtitle: `${labelLine} · Venditore: ${s.sellerName}`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        }
      }
    });

    // -----------------------------------------------------------------------
    // 2. CERTIFICAZIONE VGF
    // -----------------------------------------------------------------------
    vgfRequests.forEach((v) => {
      const ts = vgfTimestampMs(v);
      const isRecent = ts === 0 || ts >= cutoffMs;
      const isNuova4m = v.azienda === 'NUOVA 4M SRL';
      const vehicleLine = `${v.protocollo} · ${v.marca} ${v.modello}${
        v.clienteNome ? ` · ${v.clienteNome}` : ''
      }`;

      const isPalmucciCommercialVgf = !isNuova4m && isPalmucciCommercialBrand(v.marca);
      const needsMyNuovoSign =
        !v.congelato &&
        (v.stato === 'IN_ATTESA' || v.stato === 'PARZIALE' || v.stato === 'RETTIFICA_RICHIESTA') &&
        v.approvazioneNuovo?.stato === 'IN_ATTESA' &&
        (isNuova4m
          ? isNuova4mBackupCertifierEmail(userProfile.email) ||
            isRespNuovoNuova4mRole(userProfile.role)
          : isPalmucciCommercialVgf
            ? (!isNuova4mOnlyProfile(userProfile) &&
                isPalmucciCommercialCertifierProfile(userProfile)) ||
              isRiepilogoPalmucciPrimaryCertifierEmail(userProfile.email) ||
              (userProfile.role === 'resp_nuovo' && !isNuova4mOnlyProfile(userProfile))
            : userProfile.role === 'resp_nuovo' && !isNuova4mOnlyProfile(userProfile));

      const needsMyUsatoSign =
        !v.congelato &&
        (v.stato === 'IN_ATTESA' || v.stato === 'PARZIALE' || v.stato === 'RETTIFICA_RICHIESTA') &&
        v.approvazioneUsato?.stato === 'IN_ATTESA' &&
        (isNuova4m
          ? isNuova4mPrimaryCertifierEmail(userProfile.email) ||
            isRespUsatoNuova4mRole(userProfile.role)
          : (userProfile.role === 'resp_usato' && !isNuova4mOnlyProfile(userProfile)) ||
            isPalmucciTradeInPrimaryCertifierEmail(userProfile.email));

      let emittedAction = false;

      if (needsMyNuovoSign || needsMyUsatoSign) {
        const sideLabel =
          needsMyNuovoSign && needsMyUsatoSign
            ? 'Nuova 4M'
            : needsMyNuovoSign
              ? isPalmucciCommercialVgf
                ? 'Resp. Veicoli Commerciali'
                : 'Resp. Nuovo'
              : 'Resp. Usato';
        items.push({
          id: `vgf-sign-${v.id}`,
          signature: `vgf:sign:${v.id}:${v.stato}:${needsMyNuovoSign ? 'N' : ''}${
            needsMyUsatoSign ? 'U' : ''
          }`,
          kind: 'action',
          priority: 'urgent',
          module: 'vgf',
          moduleLabel: 'Certificazione VGF',
          title: `Firma VGF richiesta (${sideLabel})`,
          subtitle: `${vehicleLine} · Proposto: ${formatEuro(v.vgfProposto)}`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      } else if (
        v.venditoreUid === userProfile.uid &&
        v.stato === 'RETTIFICA_RICHIESTA' &&
        !v.congelato
      ) {
        items.push({
          id: `vgf-rett-${v.id}`,
          signature: `vgf:rett:${v.id}:${ts}`,
          kind: 'action',
          priority: 'urgent',
          module: 'vgf',
          moduleLabel: 'Certificazione VGF',
          title: `Rettifica VGF richiesta: ${v.protocollo}`,
          subtitle: `${v.marca} ${v.modello} · Verifica proposta dei responsabili`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      if (!emittedAction && isRecent) {
        const isOwn = v.venditoreUid === userProfile.uid;
        const isRelevantBo =
          isBackOffice &&
          canBackOfficeRoleHandleCompany(userProfile.role, v.azienda || 'PALMUCCI SPA');
        if (v.congelato && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `vgf:frozen:${v.id}:${timestampToMillis(v.congelatoIl)}`;
          items.push({
            id: `vgf-frozen-${v.id}`,
            signature: sig,
            kind: 'news',
            priority: 'urgent',
            module: 'vgf',
            moduleLabel: 'Certificazione VGF',
            title: `Certificato VGF congelato: ${v.protocollo}`,
            subtitle: vehicleLine,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (v.stato === 'CERTIFICATO' && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `vgf:cert:${v.id}:${timestampToMillis(v.dataCertificazioneFinale) || ts}`;
          items.push({
            id: `vgf-cert-${v.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'vgf',
            moduleLabel: 'Certificazione VGF',
            title: `Certificato VGF emesso: ${v.protocollo}`,
            subtitle: `${v.marca} ${v.modello} · VGF Finale: ${formatEuro(v.vgfFinaleCertificato)}`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (v.stato === 'RESPINTO' && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `vgf:rej:${v.id}:${ts}`;
          items.push({
            id: `vgf-rej-${v.id}`,
            signature: sig,
            kind: 'news',
            priority: 'urgent',
            module: 'vgf',
            moduleLabel: 'Certificazione VGF',
            title: `Pratica VGF respinta: ${v.protocollo}`,
            subtitle: vehicleLine,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (
          (v.stato === 'IN_ATTESA' || v.stato === 'PARZIALE') &&
          (isRelevantBo || isExecutive)
        ) {
          const sig = `vgf:pending:${v.id}:${v.stato}`;
          items.push({
            id: `vgf-pending-${v.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'vgf',
            moduleLabel: 'Certificazione VGF',
            title:
              v.stato === 'PARZIALE'
                ? `VGF con 1 firma su 2: ${v.protocollo}`
                : `Nuova richiesta VGF: ${v.protocollo}`,
            subtitle: `${vehicleLine} · Venditore: ${v.venditoreNome}`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        }
      }
    });

    // -----------------------------------------------------------------------
    // 3. CERTIFICAZIONE PERMUTA
    // -----------------------------------------------------------------------
    tradeIns.forEach((t) => {
      const ts = tradeInTimeMs(t);
      const isRecent = ts === 0 || ts >= cutoffMs;
      const plateVehicle = `${t.tradeInBrandModel} (${t.licensePlate}) · ${t.customerName}`;
      let emittedAction = false;

      if (
        t.status === 'IN ATTESA' &&
        !t.isFrozen &&
        canUserCertifyTradeIn(userProfile, t.company)
      ) {
        items.push({
          id: `ti-cert-${t.id}`,
          signature: `ti:pending:${t.id}`,
          kind: 'action',
          priority: 'urgent',
          module: 'permuta',
          moduleLabel: 'Certificazione Permuta',
          title: `Permuta da valutare: ${t.licensePlate}`,
          subtitle: `${plateVehicle} · Proposta: ${formatEuro(t.proposedValue)}`,
          timestampMs: ts,
          read: false,
        });
        emittedAction = true;
      }

      if (!emittedAction && isRecent) {
        const isOwn = t.sellerUid === userProfile.uid;
        const isRelevantBo =
          isBackOffice && canBackOfficeRoleHandleCompany(userProfile.role, t.company);
        if (t.isFrozen && (isOwn || isRelevantBo || isExecutive)) {
          const sig = `ti:frozen:${t.id}:${toMillisSafe(t.frozenAt)}`;
          items.push({
            id: `ti-frozen-${t.id}`,
            signature: sig,
            kind: 'news',
            priority: 'urgent',
            module: 'permuta',
            moduleLabel: 'Certificazione Permuta',
            title: `Permuta congelata: ${t.licensePlate}`,
            subtitle: plateVehicle,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (
          t.status === 'CERTIFICATO' &&
          !t.isFrozen &&
          (isOwn || isRelevantBo || isExecutive || isAddettoRitiroPermute)
        ) {
          const sig = `ti:cert:${t.id}:${t.certificateCode || ts}`;
          items.push({
            id: `ti-certified-${t.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'permuta',
            moduleLabel: 'Certificazione Permuta',
            title: `Permuta certificata: ${t.licensePlate}`,
            subtitle: `${t.tradeInBrandModel} · Valore: ${formatEuro(t.certifiedValue ?? 0)}${
              t.certificateCode ? ` (${t.certificateCode})` : ''
            }`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        } else if (t.status === 'IN ATTESA' && (isRelevantBo || isExecutive)) {
          const sig = `ti:new:${t.id}`;
          items.push({
            id: `ti-new-${t.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'permuta',
            moduleLabel: 'Certificazione Permuta',
            title: `Nuova permuta caricata: ${t.licensePlate}`,
            subtitle: `${plateVehicle} · Venditore: ${t.sellerName}`,
            timestampMs: ts,
            read: readSignatures.has(sig),
          });
        }
      }
    });

    // -----------------------------------------------------------------------
    // 4. UTENZE & RUOLI (Admin only)
    // -----------------------------------------------------------------------
    if (isSuiteAdmin && pendingUsersCount > 0 && !isFinancingOnlyNotifications) {
      items.push({
        id: 'users-pending',
        signature: `users:pending:${pendingUsersCount}`,
        kind: 'action',
        priority: 'urgent',
        module: 'users',
        moduleLabel: 'Utenze & Ruoli',
        title:
          pendingUsersCount === 1
            ? '1 nuovo utente in attesa di attivazione'
            : `${pendingUsersCount} nuovi utenti in attesa di attivazione`,
        subtitle: 'Apri Utenze & Ruoli per assegnare il ruolo aziendale e attivare l’accesso.',
        timestampMs: nowMs,
        read: false,
      });
    }

    const filteredItems = isFinancingOnlyNotifications
      ? items.filter((item) => item.module === 'gestione_finanziamenti')
      : items;

    // Sort: action items first (urgent before normal), then unread news, then read news, newest first
    return filteredItems.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'action' ? -1 : 1;
      if (a.read !== b.read) return a.read ? 1 : -1;
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1;
      return b.timestampMs - a.timestampMs;
    });
  }, [
    userProfile,
    isAddettoRitiroPermute,
    isNotificationsMuted,
    isFinancingOnlyNotifications,
    summaries,
    boMessages,
    financingApps,
    financingComms,
    vgfRequests,
    tradeIns,
    isSuiteAdmin,
    pendingUsersCount,
    readSignatures,
  ]);

  // Real-time live toast whenever a brand-new notification arrives AFTER initial hydration
  useEffect(() => {
    if (!userProfile?.uid || isNotificationsMuted) {
      setLiveToast(null);
      return;
    }
    if (!hydratedRef.current) {
      notifications.forEach((n) => seenSignaturesRef.current.add(n.signature));
      return;
    }

    const newlyArrived = notifications.find(
      (n) => !n.read && !seenSignaturesRef.current.has(n.signature)
    );
    notifications.forEach((n) => seenSignaturesRef.current.add(n.signature));

    if (newlyArrived) {
      setLiveToast(newlyArrived);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setLiveToast(null);
      }, 7500);
    }
  }, [notifications, userProfile?.uid, isNotificationsMuted]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const markItemRead = useCallback(
    (signature: string) => {
      if (!userProfile?.uid) return;
      setReadSignatures((prev) => {
        if (prev.has(signature)) return prev;
        const next = new Set(prev);
        next.add(signature);
        writeStoredSignatures(userProfile.uid, next);
        return next;
      });
    },
    [userProfile?.uid]
  );

  const markAllNewsRead = useCallback(() => {
    if (!userProfile?.uid) return;
    setReadSignatures((prev) => {
      const next = new Set(prev);
      let changed = false;
      notifications.forEach((n) => {
        if (n.kind === 'news' && !next.has(n.signature)) {
          next.add(n.signature);
          changed = true;
        }
      });
      if (!changed) return prev;
      writeStoredSignatures(userProfile.uid, next);
      return next;
    });
  }, [notifications, userProfile?.uid]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLiveToast(null);
  }, []);

  const actionNotifications = useMemo(
    () => notifications.filter((n) => n.kind === 'action'),
    [notifications]
  );

  const newsNotifications = useMemo(
    () => notifications.filter((n) => n.kind === 'news'),
    [notifications]
  );

  const actionCount = actionNotifications.length;
  const unreadNewsCount = useMemo(
    () => newsNotifications.filter((n) => !n.read).length,
    [newsNotifications]
  );
  const totalBadgeCount = actionCount + unreadNewsCount;

  const moduleCounts = useMemo<SuiteNotificationModuleCounts>(() => {
    const counts: SuiteNotificationModuleCounts = {
      riepilogo_sconti: 0,
      gestione_finanziamenti: 0,
      bo_messages: 0,
      vgf: 0,
      permuta: 0,
      users: 0,
    };
    notifications.forEach((n) => {
      if (n.kind === 'action' || !n.read) {
        if (n.module === 'riepilogo_sconti') counts.riepilogo_sconti += 1;
        else if (n.module === 'gestione_finanziamenti') counts.gestione_finanziamenti += 1;
        else if (n.module === 'bo_messages') counts.bo_messages += 1;
        else if (n.module === 'vgf') counts.vgf += 1;
        else if (n.module === 'permuta') counts.permuta += 1;
        else if (n.module === 'users') counts.users += 1;
      }
    });
    return counts;
  }, [notifications]);

  return {
    notifications,
    actionNotifications,
    newsNotifications,
    actionCount,
    unreadNewsCount,
    totalBadgeCount,
    moduleCounts,
    reopenedSummaries,
    unreadBackOfficeMessages,
    markItemRead,
    markAllNewsRead,
    liveToast,
    dismissToast,
  };
}
