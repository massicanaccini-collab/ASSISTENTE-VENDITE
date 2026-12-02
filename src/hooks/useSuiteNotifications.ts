import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canBackOfficeRoleHandleCompany,
  isNuova4mCertifierEmail,
} from '../constants/packages';
import {
  canSellerEditReopenedDiscountSummary,
  canUserCertifyDiscountSummary,
  canUserCertifyUsedDiscountSummary,
  canUserEditDiscountSummary,
  hasNuovoSignature,
  hasUsedSignature,
  subscribeDiscountSummaries,
} from '../services/riepilogoScontiService';
import { canUserCertifyTradeIn, subscribeTradeIns } from '../services/tradeInService';
import { subscribeVgfRequests, timestampToMillis } from '../services/vgfService';
import type {
  DiscountSummaryDoc,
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

  // Live subscription: Riepilogo Sconti (all active Suite users)
  useEffect(() => {
    if (!userProfile || !userProfile.active) {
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
  }, [userProfile]);

  // Live subscription: Certificazione VGF (only if user has VGF access)
  useEffect(() => {
    if (!userProfile || !userProfile.active || !canUseVgf) {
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
  }, [userProfile, canUseVgf]);

  // Live subscription: Certificazione Permuta (only if user has Permuta access)
  useEffect(() => {
    if (!userProfile || !userProfile.active || !canUsePermuta) {
      setTradeIns([]);
      return;
    }
    const unsub = subscribeTradeIns(
      (items) => setTradeIns(items),
      () => {
        // Non-blocking in notification center
      }
    );
    return () => unsub();
  }, [userProfile, canUsePermuta]);

  const reopenedSummaries = useMemo(() => {
    if (!userProfile) return [];
    return summaries.filter((s) => canSellerEditReopenedDiscountSummary(userProfile, s));
  }, [summaries, userProfile]);

  const notifications = useMemo<SuiteNotificationItem[]>(() => {
    if (!userProfile || !userProfile.active) return [];
    const nowMs = Date.now();
    const cutoffMs = nowMs - NEWS_WINDOW_MS;
    const items: SuiteNotificationItem[] = [];
    const isBackOffice = canUserEditDiscountSummary(userProfile);
    const isExecutive = userProfile.role === 'titolare' || userProfile.role === 'admin';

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
            title: `Verifica Back Office (${sectionTag}): ${s.protocollo}`,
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
            title: `Pratica modificata (${sectionTag}): ${s.protocollo}`,
            subtitle: `${labelLine} · Invia a certificazione`,
            timestampMs: ts,
            read: false,
          });
          emittedAction = true;
        }
      }

      // Primary certification action (Resp. Nuovo for Nuovo/Km0, Resp. Usato Certificatore for Usato)
      if (
        !emittedAction &&
        s.status === 'IN_ATTESA' &&
        !s.isFrozen &&
        canUserCertifyDiscountSummary(userProfile, s.company, s.tipoVettura) &&
        !hasNuovoSignature(s)
      ) {
        items.push({
          id: `rs-cert-nuovo-${s.id}`,
          signature: `rs:cert_nuovo:${s.id}:${s.revisionCount}`,
          kind: 'action',
          priority: 'urgent',
          module: 'riepilogo_sconti',
          moduleLabel: 'Riepiloghi Sconti',
          title: isUsato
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

      // Referente Usato certification action on Nuovo/Km0 with valued trade-in (christian.mendola@palmucci.it)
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
          const sig = `rs:cert:${s.id}:${s.certificateCode || ts}`;
          items.push({
            id: `rs-cert-${s.id}`,
            signature: sig,
            kind: 'news',
            priority: 'normal',
            module: 'riepilogo_sconti',
            moduleLabel: 'Riepiloghi Sconti',
            title: isRelevantBo
              ? `Pronto per stampa PDF (${sectionTag}): ${s.protocollo}`
              : `Riepilogo ${sectionTag} certificato: ${s.protocollo}`,
            subtitle: `${labelLine}${s.certifiedByName ? ` · Firma: ${s.certifiedByName}` : ''}`,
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
        } else if (s.status === 'IN_VERIFICA_BO' && isExecutive) {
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

      const needsMyNuovoSign =
        !v.congelato &&
        (v.stato === 'IN_ATTESA' || v.stato === 'PARZIALE') &&
        v.approvazioneNuovo?.stato === 'IN_ATTESA' &&
        (isNuova4m
          ? isNuova4mCertifierEmail(userProfile.email)
          : userProfile.role === 'resp_nuovo');

      const needsMyUsatoSign =
        !v.congelato &&
        (v.stato === 'IN_ATTESA' || v.stato === 'PARZIALE') &&
        v.approvazioneUsato?.stato === 'IN_ATTESA' &&
        (isNuova4m
          ? isNuova4mCertifierEmail(userProfile.email)
          : userProfile.role === 'resp_usato');

      let emittedAction = false;

      if (needsMyNuovoSign || needsMyUsatoSign) {
        const sideLabel =
          needsMyNuovoSign && needsMyUsatoSign
            ? 'Nuova 4M'
            : needsMyNuovoSign
              ? 'Resp. Nuovo'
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
        if (v.congelato && (isOwn || isBackOffice || isExecutive)) {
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
        } else if (v.stato === 'CERTIFICATO' && (isOwn || isBackOffice || isExecutive)) {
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
        } else if (v.stato === 'RESPINTO' && (isOwn || isBackOffice || isExecutive)) {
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
          (isBackOffice || isExecutive)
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
        if (t.isFrozen && (isOwn || isBackOffice || isExecutive)) {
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
        } else if (t.status === 'CERTIFICATO' && (isOwn || isBackOffice || isExecutive)) {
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
        } else if (t.status === 'IN ATTESA' && (isBackOffice || isExecutive)) {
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
    if (isSuiteAdmin && pendingUsersCount > 0) {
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

    // Sort: action items first (urgent before normal), then unread news, then read news, newest first
    return items.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'action' ? -1 : 1;
      if (a.read !== b.read) return a.read ? 1 : -1;
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1;
      return b.timestampMs - a.timestampMs;
    });
  }, [
    userProfile,
    summaries,
    vgfRequests,
    tradeIns,
    isSuiteAdmin,
    pendingUsersCount,
    readSignatures,
  ]);

  // Real-time live toast whenever a brand-new notification arrives AFTER initial hydration
  useEffect(() => {
    if (!userProfile?.uid) return;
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
  }, [notifications, userProfile?.uid]);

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
      vgf: 0,
      permuta: 0,
      users: 0,
    };
    notifications.forEach((n) => {
      if (n.kind === 'action' || !n.read) {
        if (n.module === 'riepilogo_sconti') counts.riepilogo_sconti += 1;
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
    markItemRead,
    markAllNewsRead,
    liveToast,
    dismissToast,
  };
}
