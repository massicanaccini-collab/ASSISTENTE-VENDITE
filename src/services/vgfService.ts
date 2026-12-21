import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  PALMUCCI_COMMERCIAL_CERTIFIER_NAME,
  PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
  isGlobalCrossCompanyProfile,
  isNuova4mOnlyProfile,
  isPalmucciCommercialBrand,
  isPalmucciOnlyProfile,
} from '../constants/packages';
import { formatEuro } from '../utils/currency';
import type {
  ApprovalSignatureDoc,
  ApproverWhatsAppContactDoc,
  ApproverWhatsAppSide,
  BuybackClausesSettingsDoc,
  ClientEntityType,
  SignatureMode,
  StaffDirectoryEntryDoc,
  SuiteRole,
  TradeInCompany,
  UserProfileDoc,
  VgfAuditAction,
  VgfAuditLogDoc,
  VgfDurationMonths,
  VgfFuelType,
  VgfGearboxType,
  VgfRequestDoc,
  VgfSaleType,
  VgfStatus,
  VgfType,
} from '../types';

const REVIEWER_ROLES: SuiteRole[] = [
  'admin',
  'titolare',
  'resp_vendite_palmucci',
  'resp_vendite_nuova4m',
  'resp_veicoli_commerciali_palmucci',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
  'resp_usato_nuova4m',
  'back_office',
  'back_office_palmucci',
  'back_office_nuova4m',
];

export function createPendingSignature(): ApprovalSignatureDoc {
  return {
    stato: 'IN_ATTESA',
    validazioneFlag: false,
    modalitaFirma: 'NONE',
    firmaSvgPath: '',
    codiceFirma: '',
    responsabileUid: '',
    responsabileNome: '',
    vgfCertificato: 0,
    note: '',
    dataFirma: null,
  };
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (ts instanceof Timestamp) {
      return ts.toDate().toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('it-IT', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
  } catch {
    return '-';
  }
  return '-';
}

export function timestampToMillis(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function generateProtocollo(): string {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, 'X');
  return `VGF-${year}-${suffix}`;
}

function generateSignatureCode(side: 'nuovo' | 'usato'): string {
  const prefix = side === 'nuovo' ? 'RN' : 'RU';
  const code = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8).padEnd(8, '9');
  return `${prefix}-${code}`;
}

function buildReviewerUids(staff: StaffDirectoryEntryDoc[], creatorUid: string): string[] {
  const uids = new Set<string>();
  staff.forEach((member) => {
    if (member.active && REVIEWER_ROLES.includes(member.role)) {
      uids.add(member.uid);
    }
  });
  if (uids.size === 0) {
    uids.add(creatorUid);
  }
  return Array.from(uids).slice(0, 25);
}

function buildVisibleAuditUids(req: Pick<VgfRequestDoc, 'venditoreUid' | 'reviewerUids'>, actorUid: string): string[] {
  const uids = new Set<string>([req.venditoreUid, actorUid, ...(req.reviewerUids || [])]);
  return Array.from(uids).filter(Boolean).slice(0, 30);
}

export function subscribeActiveStaffDirectory(
  onData: (staff: StaffDirectoryEntryDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'staff_directory';
  const q = query(collection(db, 'staff_directory'), where('active', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as StaffDirectoryEntryDoc)
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

/**
 * RBAC-safe subscription to VGF requests (respects Firestore rules with zero get() calls in list rules).
 * - Bootstrapped admin reads the full collection.
 * - All other roles merge `venditoreUid == uid` + `reviewerUids array-contains uid`.
 */
export function subscribeVgfRequests(
  userProfile: UserProfileDoc,
  onData: (requests: VgfRequestDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'vgf_requests';
  const canReadAllVgf =
    isGlobalCrossCompanyProfile(userProfile) || userProfile.role === 'back_office';

  if (canReadAllVgf) {
    return onSnapshot(
      collection(db, 'vgf_requests'),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as VgfRequestDoc)
          .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
        onData(rows);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  }

  let ownDocs = new Map<string, VgfRequestDoc>();
  let palmucciDocs = new Map<string, VgfRequestDoc>();
  let nuova4mDocs = new Map<string, VgfRequestDoc>();

  const isCompanyOnlyNoOwn =
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'back_office_nuova4m' ||
    userProfile.role === 'back_office_palmucci';
  const isNuova4mScopeRole = isNuova4mOnlyProfile(userProfile);
  const isPalmucciScopeRole = !isNuova4mScopeRole && isPalmucciOnlyProfile(userProfile);

  const emitMerged = () => {
    const merged = new Map<string, VgfRequestDoc>();
    if (!isCompanyOnlyNoOwn) {
      ownDocs.forEach((v, k) => merged.set(k, v));
    }
    if (isPalmucciScopeRole) {
      palmucciDocs.forEach((v, k) => merged.set(k, v));
    }
    if (isNuova4mScopeRole) {
      nuova4mDocs.forEach((v, k) => merged.set(k, v));
    }
    const sorted = Array.from(merged.values()).sort(
      (a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt)
    );
    onData(sorted);
  };

  let unsubOwn: Unsubscribe | null = null;
  if (!isCompanyOnlyNoOwn) {
    const currentUid = auth.currentUser?.uid || userProfile.uid;
    const qOwn = query(collection(db, 'vgf_requests'), where('venditoreUid', '==', currentUid));

    unsubOwn = onSnapshot(
      qOwn,
      (snap) => {
        ownDocs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfRequestDoc]));
        emitMerged();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  }

  let unsubPalmucci: Unsubscribe | null = null;
  if (isPalmucciScopeRole) {
    const qPalmucci = query(
      collection(db, 'vgf_requests'),
      where('azienda', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL'])
    );
    unsubPalmucci = onSnapshot(
      qPalmucci,
      (snap) => {
        palmucciDocs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfRequestDoc]));
        emitMerged();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  }

  let unsubNuova4m: Unsubscribe | null = null;
  if (isNuova4mScopeRole) {
    const qNuova4m = query(collection(db, 'vgf_requests'), where('azienda', '==', 'NUOVA 4M SRL'));
    unsubNuova4m = onSnapshot(
      qNuova4m,
      (snap) => {
        nuova4mDocs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfRequestDoc]));
        emitMerged();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          if (onError && wrapped instanceof Error) onError(wrapped);
        }
      }
    );
  }

  return () => {
    if (unsubOwn) unsubOwn();
    if (unsubPalmucci) unsubPalmucci();
    if (unsubNuova4m) unsubNuova4m();
  };
}

export function subscribeVgfAuditLogs(
  requestId: string,
  userProfile: UserProfileDoc,
  onData: (logs: VgfAuditLogDoc[]) => void
): Unsubscribe {
  const canReadAllAudit =
    isGlobalCrossCompanyProfile(userProfile) || userProfile.role === 'back_office';
  const colRef = collection(db, 'vgf_requests', requestId, 'audit_log');

  if (canReadAllAudit) {
    return onSnapshot(
      colRef,
      (snap) => {
        const logs = snap.docs
          .map((d) => d.data() as VgfAuditLogDoc)
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        onData(logs);
      },
      () => {
        onData([]);
      }
    );
  }

  const isNuova4mScopeRole = isNuova4mOnlyProfile(userProfile);
  const isPalmucciScopeRole = !isNuova4mScopeRole && isPalmucciOnlyProfile(userProfile);

  let visibleLogs = new Map<string, VgfAuditLogDoc>();
  let palmucciLogs = new Map<string, VgfAuditLogDoc>();
  let nuova4mLogs = new Map<string, VgfAuditLogDoc>();

  const emitMerged = () => {
    const merged = new Map<string, VgfAuditLogDoc>();
    visibleLogs.forEach((v, k) => merged.set(k, v));
    palmucciLogs.forEach((v, k) => merged.set(k, v));
    nuova4mLogs.forEach((v, k) => merged.set(k, v));
    const logs = Array.from(merged.values()).sort(
      (a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)
    );
    onData(logs);
  };

  const unsubVisible = onSnapshot(
    query(colRef, where('visibleToUids', 'array-contains', userProfile.uid)),
    (snap) => {
      visibleLogs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfAuditLogDoc]));
      emitMerged();
    },
    () => {
      visibleLogs = new Map();
      emitMerged();
    }
  );

  let unsubPalmucci: Unsubscribe | null = null;
  if (isPalmucciScopeRole) {
    unsubPalmucci = onSnapshot(
      query(colRef, where('azienda', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL'])),
      (snap) => {
        palmucciLogs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfAuditLogDoc]));
        emitMerged();
      },
      () => {
        palmucciLogs = new Map();
        emitMerged();
      }
    );
  }

  let unsubNuova4m: Unsubscribe | null = null;
  if (isNuova4mScopeRole) {
    unsubNuova4m = onSnapshot(
      query(colRef, where('azienda', '==', 'NUOVA 4M SRL')),
      (snap) => {
        nuova4mLogs = new Map(snap.docs.map((d) => [d.id, d.data() as VgfAuditLogDoc]));
        emitMerged();
      },
      () => {
        nuova4mLogs = new Map();
        emitMerged();
      }
    );
  }

  return () => {
    unsubVisible();
    if (unsubPalmucci) unsubPalmucci();
    if (unsubNuova4m) unsubNuova4m();
  };
}

function resolveActorIdentity(actor: UserProfileDoc): { uid: string; name: string } {
  const uid = auth.currentUser?.uid || actor.uid;
  const rawName =
    actor.displayName ||
    auth.currentUser?.displayName ||
    actor.email ||
    auth.currentUser?.email ||
    'Responsabile';
  const name = rawName.trim().slice(0, 120) || 'Responsabile';
  return { uid, name };
}

async function appendAuditLog(params: {
  requestId: string;
  actor: UserProfileDoc;
  azione: VgfAuditAction;
  vgfValore: number;
  dettagli: string;
  visibleToUids: string[];
  azienda?: TradeInCompany;
}): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'vgf_requests', params.requestId, 'audit_log', logId);
  const { uid: safeActorUid, name: safeActorName } = resolveActorIdentity(params.actor);
  const payload: Record<string, unknown> = {
    id: logId,
    requestId: params.requestId,
    actorUid: safeActorUid,
    actorNome: safeActorName,
    actorRole: params.actor.role,
    azione: params.azione,
    vgfValore: Math.max(0, Math.min(1000000, Number(params.vgfValore) || 0)),
    dettagli: params.dettagli.trim().slice(0, 600),
    visibleToUids: params.visibleToUids.slice(0, 30),
    createdAt: serverTimestamp(),
  };
  if (params.azienda) {
    payload.azienda = params.azienda;
  }
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `vgf_requests/${params.requestId}/audit_log/${logId}`
    );
  }
}

export interface VgfRequestFormInput {
  azienda: TradeInCompany;
  tipoCliente?: ClientEntityType;
  clienteNomeProp: string;
  clienteCognome: string;
  tipoVgf: VgfType;
  riferimentoPratica: string;
  tipoVendita: VgfSaleType;
  marca: string;
  modello: string;
  allestimento: string;
  alimentazione: VgfFuelType;
  cambio: VgfGearboxType;
  targaOTelaio: string;
  kmAttuali: number;
  prezzoVendita: number;
  durataMesi: VgfDurationMonths;
  kmAnnui: number;
  kmTotali: number;
  vgfProposto: number;
  noteVenditore: string;
}

export async function createVgfRequest(
  input: VgfRequestFormInput,
  actor: UserProfileDoc,
  activeStaff: StaffDirectoryEntryDoc[]
): Promise<string> {
  const requestId = `vgf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const protocollo = generateProtocollo();
  const reviewerUids = buildReviewerUids(activeStaff, actor.uid);

  const tipoCliente: ClientEntityType =
    input.tipoCliente === 'AZIENDA' || input.tipoCliente === 'DITTA_INDIVIDUALE'
      ? input.tipoCliente
      : 'PRIVATO';
  const clienteNomeProp = tipoCliente === 'AZIENDA' ? '' : input.clienteNomeProp.trim().slice(0, 80);
  const clienteCognome = input.clienteCognome.trim().slice(0, 120);
  const clienteNome =
    tipoCliente === 'AZIENDA'
      ? clienteCognome.slice(0, 120)
      : `${clienteNomeProp} ${clienteCognome}`.trim().slice(0, 120);
  const prezzoVendita = Math.max(
    0.01,
    Math.min(1000000, Math.round((Number(input.prezzoVendita) || 1) * 100) / 100)
  );
  const vgfProposto = Math.max(
    0.01,
    Math.min(1000000, Math.round((Number(input.vgfProposto) || 1) * 100) / 100)
  );
  const kmAnnui = Math.max(5000, Math.min(100000, Math.round(Number(input.kmAnnui) || 10000)));
  const kmTotali = Math.max(
    0,
    Math.min(
      1000000,
      Math.round(Number(input.kmTotali) || Math.round(kmAnnui * (input.durataMesi / 12)))
    )
  );
  const vgfPercentualeListino = Math.min(
    100,
    Math.max(0, Math.round((vgfProposto / prezzoVendita) * 1000) / 10)
  );

  const { uid: safeActorUid, name: safeActorName } = resolveActorIdentity(actor);
  const safeSede = (actor.sede || 'Prato').trim().slice(0, 80) || 'Prato';

  const payload: VgfRequestDoc = {
    id: requestId,
    protocollo,
    venditoreUid: safeActorUid,
    venditoreNome: safeActorName,
    sede: safeSede,
    azienda: input.azienda,
    reviewerUids,
    tipoCliente,
    clienteNome,
    clienteNomeProp,
    clienteCognome: clienteCognome.slice(0, 80),
    tipoVgf: input.tipoVgf,
    riferimentoPratica: input.riferimentoPratica.trim().slice(0, 60),
    tipoVendita: input.tipoVendita,
    marca: input.marca.trim().toUpperCase().slice(0, 60),
    modello: input.modello.trim().slice(0, 80),
    allestimento: input.allestimento.trim().slice(0, 120),
    alimentazione: input.alimentazione,
    cambio: input.cambio,
    targaOTelaio: input.targaOTelaio.trim().toUpperCase().slice(0, 40),
    kmAttuali: Math.max(0, Math.min(500000, Math.round(Number(input.kmAttuali) || 0))),
    prezzoVendita,
    durataMesi: input.durataMesi,
    kmAnnui,
    kmTotali,
    vgfProposto,
    vgfPercentualeListino,
    noteVenditore: input.noteVenditore.trim().slice(0, 1000),
    stato: 'IN_ATTESA',
    isUfficiale: false,
    approvazioneNuovo: createPendingSignature(),
    approvazioneUsato: createPendingSignature(),
    vgfFinaleCertificato: 0,
    dataCertificazioneFinale: null,
    congelato: false,
    motivoBlocco: '',
    congelatoDaUid: '',
    congelatoDaNome: '',
    congelatoIl: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'vgf_requests', requestId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vgf_requests/${requestId}`);
  }

  await appendAuditLog({
    requestId,
    actor,
    azione: 'RICHIESTA_CREATA',
    vgfValore: vgfProposto,
    dettagli: `Richiesta ${protocollo} (${input.azienda}) creata per ${clienteNome} (${payload.marca} ${payload.modello}).`,
    visibleToUids: buildVisibleAuditUids(payload, safeActorUid),
    azienda: input.azienda,
  });
  return requestId;
}

export async function updateVgfRequestDetails(
  existing: VgfRequestDoc,
  input: VgfRequestFormInput,
  actor: UserProfileDoc,
  activeStaff: StaffDirectoryEntryDoc[]
): Promise<void> {
  const reviewerUids = buildReviewerUids(activeStaff, existing.venditoreUid);
  const tipoCliente: ClientEntityType =
    input.tipoCliente === 'AZIENDA' || input.tipoCliente === 'DITTA_INDIVIDUALE'
      ? input.tipoCliente
      : 'PRIVATO';
  const clienteNomeProp = tipoCliente === 'AZIENDA' ? '' : input.clienteNomeProp.trim().slice(0, 80);
  const clienteCognome = input.clienteCognome.trim().slice(0, 120);
  const clienteNome =
    tipoCliente === 'AZIENDA'
      ? clienteCognome.slice(0, 120)
      : `${clienteNomeProp} ${clienteCognome}`.trim().slice(0, 120);
  const prezzoVendita = Math.max(
    0.01,
    Math.min(1000000, Math.round((Number(input.prezzoVendita) || 1) * 100) / 100)
  );
  const vgfProposto = Math.max(
    0.01,
    Math.min(1000000, Math.round((Number(input.vgfProposto) || 1) * 100) / 100)
  );
  const kmAnnui = Math.max(5000, Math.min(100000, Math.round(Number(input.kmAnnui) || 10000)));
  const kmTotali = Math.max(
    0,
    Math.min(
      1000000,
      Math.round(Number(input.kmTotali) || Math.round(kmAnnui * (input.durataMesi / 12)))
    )
  );
  const vgfPercentualeListino = Math.min(
    100,
    Math.max(0, Math.round((vgfProposto / prezzoVendita) * 1000) / 10)
  );

  const { uid: safeActorUid } = resolveActorIdentity(actor);

  try {
    await updateDoc(doc(db, 'vgf_requests', existing.id), {
      azienda: input.azienda,
      reviewerUids,
      tipoCliente,
      clienteNome,
      clienteNomeProp,
      clienteCognome: clienteCognome.slice(0, 80),
      tipoVgf: input.tipoVgf,
      riferimentoPratica: input.riferimentoPratica.trim().slice(0, 60),
      tipoVendita: input.tipoVendita,
      marca: input.marca.trim().toUpperCase().slice(0, 60),
      modello: input.modello.trim().slice(0, 80),
      allestimento: input.allestimento.trim().slice(0, 120),
      alimentazione: input.alimentazione,
      cambio: input.cambio,
      targaOTelaio: input.targaOTelaio.trim().toUpperCase().slice(0, 40),
      kmAttuali: Math.max(0, Math.min(500000, Math.round(Number(input.kmAttuali) || 0))),
      prezzoVendita,
      durataMesi: input.durataMesi,
      kmAnnui,
      kmTotali,
      vgfProposto,
      vgfPercentualeListino,
      noteVenditore: input.noteVenditore.trim().slice(0, 1000),
      stato: 'IN_ATTESA',
      isUfficiale: false,
      approvazioneNuovo: createPendingSignature(),
      approvazioneUsato: createPendingSignature(),
      vgfFinaleCertificato: 0,
      dataCertificazioneFinale: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vgf_requests/${existing.id}`);
  }

  await appendAuditLog({
    requestId: existing.id,
    actor,
    azione: 'RICHIESTA_AGGIORNATA',
    vgfValore: vgfProposto,
    dettagli: `Dati pratica aggiornati (${input.azienda}, VGF proposto ${formatEuro(vgfProposto)}). Firme reimpostate in attesa.`,
    visibleToUids: buildVisibleAuditUids({ venditoreUid: existing.venditoreUid, reviewerUids }, safeActorUid),
    azienda: input.azienda,
  });
}

export async function submitVgfApproval(params: {
  request: VgfRequestDoc;
  side: 'nuovo' | 'usato';
  decision: 'APPROVATO' | 'RETTIFICATO' | 'RESPINTO';
  vgfAmount: number;
  signatureMode?: SignatureMode;
  firmaSvgPath?: string;
  note: string;
  actor: UserProfileDoc;
}): Promise<void> {
  const { request, side, decision, actor } = params;
  const { uid: safeActorUid, name: safeActorName } = resolveActorIdentity(actor);
  const nowTs = Timestamp.now();
  const safeNote = params.note.trim().slice(0, 600);
  const safeAmount = Math.max(
    0.01,
    Math.min(1000000, Math.round((Number(params.vgfAmount) || 0) * 100) / 100)
  );

  let newSig: ApprovalSignatureDoc;
  if (decision === 'RESPINTO') {
    newSig = {
      stato: 'RESPINTO',
      validazioneFlag: false,
      modalitaFirma: 'NONE',
      firmaSvgPath: '',
      codiceFirma: '',
      responsabileUid: safeActorUid,
      responsabileNome: safeActorName,
      vgfCertificato: 0,
      note: safeNote || 'Pratica respinta.',
      dataFirma: nowTs,
    };
  } else {
    newSig = {
      stato: decision,
      validazioneFlag: true,
      modalitaFirma: 'FLAG_VALIDAZIONE',
      firmaSvgPath: '',
      codiceFirma: generateSignatureCode(side),
      responsabileUid: safeActorUid,
      responsabileNome: safeActorName,
      vgfCertificato: safeAmount,
      note: safeNote,
      dataFirma: nowTs,
    };
  }

  const existingNuovo = request.approvazioneNuovo || createPendingSignature();
  const existingUsato = request.approvazioneUsato || createPendingSignature();
  let nextNuovo = side === 'nuovo' ? newSig : existingNuovo;
  let nextUsato = side === 'usato' ? newSig : existingUsato;
  let resetOtherSide = false;

  // If this side rectifies to a value different from the other already-signed side, reset the other side for re-approval
  if (decision === 'RETTIFICATO') {
    if (
      side === 'nuovo' &&
      nextUsato.validazioneFlag &&
      nextUsato.vgfCertificato !== safeAmount
    ) {
      nextUsato = createPendingSignature();
      resetOtherSide = true;
    } else if (
      side === 'usato' &&
      nextNuovo.validazioneFlag &&
      nextNuovo.vgfCertificato !== safeAmount
    ) {
      nextNuovo = createPendingSignature();
      resetOtherSide = true;
    }
  }

  let nextStatus: VgfStatus = 'IN_ATTESA';
  let isUfficiale = false;
  let vgfFinaleCertificato = 0;
  let dataCertificazioneFinale: unknown | null = null;

  if (decision === 'RESPINTO') {
    nextStatus = 'RESPINTO';
  } else {
    const nuovoValid =
      (nextNuovo.stato === 'APPROVATO' || nextNuovo.stato === 'RETTIFICATO') &&
      nextNuovo.validazioneFlag;
    const usatoValid =
      (nextUsato.stato === 'APPROVATO' || nextUsato.stato === 'RETTIFICATO') &&
      nextUsato.validazioneFlag;

    if (nuovoValid && usatoValid) {
      nextStatus = 'CERTIFICATO';
      isUfficiale = true;
      const positiveAmounts = [nextNuovo.vgfCertificato, nextUsato.vgfCertificato].filter(
        (n) => typeof n === 'number' && Number.isFinite(n) && n > 0
      );
      vgfFinaleCertificato = positiveAmounts.length > 0 ? Math.min(...positiveAmounts) : safeAmount;
      dataCertificazioneFinale = nowTs;
    } else if (decision === 'RETTIFICATO') {
      nextStatus = 'RETTIFICA_RICHIESTA';
    } else {
      nextStatus = 'PARZIALE';
    }
  }

  // Only include the untouched signature side if it was reset, so Firestore equality checks always match verbatim.
  const updatePayload: Record<string, unknown> = {
    stato: nextStatus,
    isUfficiale,
    vgfFinaleCertificato,
    dataCertificazioneFinale,
    updatedAt: serverTimestamp(),
  };
  if (side === 'nuovo' || resetOtherSide) {
    updatePayload.approvazioneNuovo = nextNuovo;
  }
  if (side === 'usato' || resetOtherSide) {
    updatePayload.approvazioneUsato = nextUsato;
  }

  try {
    await updateDoc(doc(db, 'vgf_requests', request.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vgf_requests/${request.id}`);
  }

  const azione: VgfAuditAction =
    decision === 'RESPINTO'
      ? 'PRATICA_RESPINTA'
      : isUfficiale
        ? 'CERTIFICATO_EMESSO'
        : decision === 'RETTIFICATO'
          ? 'RETTIFICA_PROPOSTA'
          : side === 'nuovo'
            ? 'FIRMA_RESP_NUOVO'
            : 'FIRMA_RESP_USATO';

  const isNuova4m = request.azienda === 'NUOVA 4M SRL';
  const isPalmucciCommercial = !isNuova4m && isPalmucciCommercialBrand(request.marca);
  const sideLabel = isNuova4m
    ? side === 'nuovo'
      ? 'Resp. Nuovo Nuova 4M (M. Parenti)'
      : 'Resp. Usato Nuova 4M (M. Muffi)'
    : side === 'nuovo'
      ? isPalmucciCommercial
        ? 'Resp. Veicoli Commerciali Palmucci'
        : 'Resp. Nuovo'
      : 'Resp. Usato';
  const detailText =
    decision === 'RESPINTO'
      ? `${sideLabel} ha respinto la pratica. ${safeNote}`
      : isUfficiale
        ? `Doppia firma completata (${sideLabel}, cod. ${newSig.codiceFirma}). Certificato Ufficiale emesso per ${formatEuro(vgfFinaleCertificato)}.`
        : decision === 'RETTIFICATO'
          ? `${sideLabel} ha rettificato il VGF a ${formatEuro(safeAmount)} (cod. ${newSig.codiceFirma}). ${safeNote}`
          : `${sideLabel} ha validato ${formatEuro(safeAmount)} (cod. ${newSig.codiceFirma}). ${safeNote}`;

  try {
    await appendAuditLog({
      requestId: request.id,
      actor,
      azione,
      vgfValore: decision === 'RESPINTO' ? 0 : isUfficiale ? vgfFinaleCertificato : safeAmount,
      dettagli: detailText,
      visibleToUids: buildVisibleAuditUids(request, safeActorUid),
      azienda: request.azienda,
    });
  } catch (auditError) {
    console.warn('[VGF] Impossibile registrare audit log dopo firma salvata:', auditError);
  }
}

export async function toggleVgfFreeze(params: {
  request: VgfRequestDoc;
  freeze: boolean;
  motivoBlocco: string;
  actor: UserProfileDoc;
}): Promise<void> {
  const { request, freeze, actor } = params;
  const { uid: safeActorUid, name: safeActorName } = resolveActorIdentity(actor);
  const reason = params.motivoBlocco.trim().slice(0, 600);
  try {
    await updateDoc(doc(db, 'vgf_requests', request.id), {
      congelato: freeze,
      motivoBlocco: freeze ? reason || 'Blocco amministrativo Direzione' : '',
      congelatoDaUid: freeze ? safeActorUid : '',
      congelatoDaNome: freeze ? safeActorName : '',
      congelatoIl: freeze ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `vgf_requests/${request.id}`);
  }

  await appendAuditLog({
    requestId: request.id,
    actor,
    azione: freeze ? 'CERTIFICATO_CONGELATO' : 'CERTIFICATO_SCONGELATO',
    vgfValore: request.vgfFinaleCertificato || request.vgfProposto,
    dettagli: freeze
      ? `Certificato congelato da ${safeActorName}. Motivo: ${reason || 'Blocco Direzione'}.`
      : `Certificato sbloccato da ${safeActorName}.`,
    visibleToUids: buildVisibleAuditUids(request, safeActorUid),
    azienda: request.azienda,
  });
}

export async function deleteVgfRequest(requestId: string): Promise<void> {
  try {
    const auditSnap = await getDocs(collection(db, 'vgf_requests', requestId, 'audit_log'));
    if (auditSnap.empty) {
      await deleteDoc(doc(db, 'vgf_requests', requestId));
      return;
    }
    const batch = writeBatch(db);
    auditSnap.docs.forEach((logDoc) => {
      batch.delete(logDoc.ref);
    });
    batch.delete(doc(db, 'vgf_requests', requestId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vgf_requests/${requestId}`);
  }
}

export interface VgfWhatsAppContactsMap {
  nuovo: ApproverWhatsAppContactDoc | null;
  usato: ApproverWhatsAppContactDoc | null;
  palmucci_commerciali: ApproverWhatsAppContactDoc | null;
  nuova4m_muffi: ApproverWhatsAppContactDoc | null;
  nuova4m_parenti: ApproverWhatsAppContactDoc | null;
}

const DEFAULT_PALMUCCI_COMMERCIAL_WA_CONTACT: ApproverWhatsAppContactDoc = {
  side: 'palmucci_commerciali',
  responsabileUid: '',
  responsabileNome: PALMUCCI_COMMERCIAL_CERTIFIER_NAME,
  telefono: PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
  updatedByUid: '',
};

export async function getWhatsAppContacts(): Promise<VgfWhatsAppContactsMap> {
  try {
    const [nSnap, uSnap, cSnap, mSnap, pSnap] = await Promise.all([
      getDoc(doc(db, 'whatsapp_confermatori', 'nuovo')),
      getDoc(doc(db, 'whatsapp_confermatori', 'usato')),
      getDoc(doc(db, 'whatsapp_confermatori', 'palmucci_commerciali')),
      getDoc(doc(db, 'whatsapp_confermatori', 'nuova4m_muffi')),
      getDoc(doc(db, 'whatsapp_confermatori', 'nuova4m_parenti')),
    ]);
    const commercialData = cSnap.exists()
      ? (cSnap.data() as ApproverWhatsAppContactDoc)
      : null;
    return {
      nuovo: nSnap.exists() ? (nSnap.data() as ApproverWhatsAppContactDoc) : null,
      usato: uSnap.exists() ? (uSnap.data() as ApproverWhatsAppContactDoc) : null,
      palmucci_commerciali:
        commercialData && commercialData.telefono?.trim()
          ? commercialData
          : DEFAULT_PALMUCCI_COMMERCIAL_WA_CONTACT,
      nuova4m_muffi: mSnap.exists() ? (mSnap.data() as ApproverWhatsAppContactDoc) : null,
      nuova4m_parenti: pSnap.exists() ? (pSnap.data() as ApproverWhatsAppContactDoc) : null,
    };
  } catch {
    return {
      nuovo: null,
      usato: null,
      palmucci_commerciali: DEFAULT_PALMUCCI_COMMERCIAL_WA_CONTACT,
      nuova4m_muffi: null,
      nuova4m_parenti: null,
    };
  }
}

export async function saveWhatsAppContact(params: {
  side: ApproverWhatsAppSide;
  responsabileUid: string;
  responsabileNome: string;
  telefono: string;
  actorUid: string;
}): Promise<void> {
  const ref = doc(db, 'whatsapp_confermatori', params.side);
  try {
    const safeActorUid = (auth.currentUser?.uid || params.actorUid || '').trim().slice(0, 128);
    await setDoc(ref, {
      side: params.side,
      responsabileUid: (params.responsabileUid || '').trim().slice(0, 128) || safeActorUid,
      responsabileNome: (params.responsabileNome || '').trim().slice(0, 120) || 'Referente',
      telefono: (params.telefono || '').trim().slice(0, 32),
      updatedByUid: safeActorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `whatsapp_confermatori/${params.side}`);
  }
}

export const DEFAULT_BUYBACK_CLAUSES: BuybackClausesSettingsDoc = {
  costoEccedenzaKm: 0.2,
  tolleranzaKm: 0,
  sogliaDecadenzaKmPercent: 10,
  giorniPreavviso: 60,
  speseVolturaACarico: 'CLIENTE',
  franchigiaDanni: 250,
  penaleMancataManutenzione: 500,
  battistradaMinMm: 3,
  manutenzioneReteUfficiale: true,
  foroCompetente: 'Prato',
  clausoleAggiuntive: '',
};

export function subscribeBuybackClausesSettings(
  onData: (clauses: BuybackClausesSettingsDoc) => void
): Unsubscribe {
  const ref = doc(db, 'buyback_settings', 'default');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_BUYBACK_CLAUSES);
        return;
      }
      const raw = snap.data() as Partial<BuybackClausesSettingsDoc>;
      onData({
        ...DEFAULT_BUYBACK_CLAUSES,
        ...raw,
      });
    },
    () => {
      onData(DEFAULT_BUYBACK_CLAUSES);
    }
  );
}

export async function saveBuybackClausesSettings(
  clauses: Omit<BuybackClausesSettingsDoc, 'updatedBy' | 'updatedAt'>,
  actorUid: string
): Promise<void> {
  const ref = doc(db, 'buyback_settings', 'default');
  const payload = {
    costoEccedenzaKm: Math.max(0, Math.min(50, Math.round((Number(clauses.costoEccedenzaKm) || 0) * 100) / 100)),
    tolleranzaKm: Math.max(0, Math.min(20000, Math.round(Number(clauses.tolleranzaKm) || 0))),
    sogliaDecadenzaKmPercent: Math.max(1, Math.min(100, Math.round(Number(clauses.sogliaDecadenzaKmPercent) || 10))),
    giorniPreavviso: Math.max(1, Math.min(180, Math.round(Number(clauses.giorniPreavviso) || 60))),
    speseVolturaACarico: clauses.speseVolturaACarico === 'CONCESSIONARIA' ? 'CONCESSIONARIA' : 'CLIENTE',
    franchigiaDanni: Math.max(0, Math.min(10000, Math.round((Number(clauses.franchigiaDanni) || 0) * 100) / 100)),
    penaleMancataManutenzione: Math.max(0, Math.min(10000, Math.round((Number(clauses.penaleMancataManutenzione) || 0) * 100) / 100)),
    battistradaMinMm: Math.max(1.6, Math.min(10, Math.round((Number(clauses.battistradaMinMm) || 3) * 10) / 10)),
    manutenzioneReteUfficiale: Boolean(clauses.manutenzioneReteUfficiale),
    foroCompetente: (clauses.foroCompetente || 'Prato').trim().slice(0, 80) || 'Prato',
    clausoleAggiuntive: (clauses.clausoleAggiuntive || '').trim().slice(0, 800),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'buyback_settings/default');
  }
}

