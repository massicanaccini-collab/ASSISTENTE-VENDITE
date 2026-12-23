import type {
  DealershipCompanyId,
  DealershipSettingsDoc,
  FormulaCode,
  InsurancePackage,
  SuiteAppId,
  SuiteRole,
  TradeInCompany,
  TradeInDamageType,
  TradeInPhotoSlotKey,
  TradeInPurchaseType,
  TradeInResaleChannel,
  TradeInVatRegime,
  UsedAgeTier,
  UsedInsurancePackage,
  VgfDurationMonths,
  VgfFuelType,
  VgfGearboxType,
  VgfSaleType,
  VgfStatus,
  VgfType,
} from '../types';

export const DEALERSHIP_ID = 'gruppo-palmucci' as const;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'massi.canaccini@gmail.com';

export const SEDI_OPTIONS: string[] = [
  'Sede Centrale · Prato',
  'Prato',
  'Pistoia',
  'Firenze',
];

export const SUITE_APP_META: Record<
  SuiteAppId,
  {
    id: SuiteAppId;
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  assistente_nuovo: {
    id: 'assistente_nuovo',
    label: 'Assistente Vendite · Nuovi e Km Zero',
    shortLabel: 'Finanziamenti Nuovi/Km0',
    description: 'Listini finanziari multi-brand, pacchetti assicurativi e quotatori nuovi/Km0.',
  },
  assistente_usato: {
    id: 'assistente_usato',
    label: "Assistente Vendite · Veicoli d'Occasione",
    shortLabel: 'Finanziamenti Usato',
    description: 'Classificazione anzianità targa (Evolution/Smart/Vintage), listini Standard e Promo.',
  },
  certificazione_vgf: {
    id: 'certificazione_vgf',
    label: 'Certificazione Valore VGF',
    shortLabel: 'Certificazione VGF',
    description: 'Pratiche VGF, doppia firma digitale Resp. Nuovo/Usato, congelamento e certificati PDF.',
  },
  certificazione_permuta: {
    id: 'certificazione_permuta',
    label: 'Gestione e Certificazione Permuta',
    shortLabel: 'Certificazione Permuta',
    description:
      'Schede perizia permuta con mappa danni, 9 foto, firma cliente, certificazione Resp. Usato e blocco Direzione.',
  },
};

export const ALL_SUITE_APPS: SuiteAppId[] = [
  'assistente_nuovo',
  'assistente_usato',
  'certificazione_vgf',
  'certificazione_permuta',
];

export const SUITE_ROLE_META: Record<
  SuiteRole,
  {
    role: SuiteRole;
    label: string;
    shortLabel: string;
    description: string;
    defaultApps: SuiteAppId[];
    defaultCanManageExcel: boolean;
  }
> = {
  admin: {
    role: 'admin',
    label: 'F&I Manager / Amministratore Suite',
    shortLabel: 'F&I Manager',
    description: 'Accesso completo a tutti i moduli, listini Excel, certificazioni VGF e gestione utenze.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: true,
  },
  titolare: {
    role: 'titolare',
    label: 'Titolare / Direzione',
    shortLabel: 'Titolare',
    description: 'Supervisione completa di tutti i moduli e potere di congelamento/sblocco pratiche VGF e Permute.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  direttore_amministrativo: {
    role: 'direttore_amministrativo',
    label: 'Direttore Amministrativo Palmucci S.p.A.',
    shortLabel: 'Dir. Amm. Palmucci',
    description:
      'Visione completa in sola lettura su tutta la Suite Madre (Palmucci S.p.A., Palmucci S.r.l. e Nuova 4M S.r.l., nessuna modifica o inserimento); accesso alla Suite Back Office su tutti i reparti riservato a Report & Statistiche.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  direttore_amministrativo_nuova4m: {
    role: 'direttore_amministrativo_nuova4m',
    label: 'Direttore Amministrativo Nuova 4M S.r.l.',
    shortLabel: 'Dir. Amm. Nuova 4M',
    description:
      'Visione in sola lettura riservata esclusivamente a Nuova 4M S.r.l. (nessuna modifica o inserimento, nessun accesso ai dati Palmucci); accesso alla Suite Back Office limitato a Report & Statistiche Nuova 4M.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  referente_bdc: {
    role: 'referente_bdc',
    label: 'Referente BDC',
    shortLabel: 'Referente BDC',
    description:
      'Accesso dedicato ed esclusivo alla piattaforma 3° Gestione BDC nella Suite Reparto Back Office.',
    defaultApps: [],
    defaultCanManageExcel: false,
  },
  addetto_ritiro_permute: {
    role: 'addetto_ritiro_permute',
    label: 'Addetto Ritiro Permute',
    shortLabel: 'Addetto Ritiro Permute',
    description:
      'Accesso esclusivo in sola consultazione alla sezione Certificazione Permuta, limitato alle sole permute certificate (nessun inserimento o modifica).',
    defaultApps: ['certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_vendite_palmucci: {
    role: 'resp_vendite_palmucci',
    label: 'Resp. Vendite Palmucci S.p.A.',
    shortLabel: 'Resp. Palmucci',
    description:
      'Responsabile Vendite per i brand Palmucci S.p.A. / S.r.l. (Nuovo + Usato). Visualizza le performance F&I del proprio brand e può vendere (conteggiato nei totali senza obiettivi personali).',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_veicoli_commerciali_palmucci: {
    role: 'resp_veicoli_commerciali_palmucci',
    label: 'Resp. Vendite Veicoli Commerciali Palmucci S.p.A.',
    shortLabel: 'Resp. Commerciali Palmucci',
    description:
      'Responsabile Vendite Veicoli Commerciali Palmucci S.p.A. (Fiat Professional e Peugeot Professional): certifica Riepiloghi Sconti e VGF (insieme al Resp. Usato Palmucci) per i veicoli commerciali e mantiene i propri obiettivi F&I nell’elenco venditori.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_vendite_nuova4m: {
    role: 'resp_vendite_nuova4m',
    label: 'Resp. Vendite Nuova 4M S.r.l.',
    shortLabel: 'Resp. Nuova 4M',
    description:
      'Responsabile Vendite per i brand Nuova 4M S.r.l. (Nuovo + Usato). Visualizza le performance F&I del proprio brand e può vendere (conteggiato nei totali senza obiettivi personali).',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_nuovo: {
    role: 'resp_nuovo',
    label: 'Resp. Vendite Nuovo Palmucci',
    shortLabel: 'Resp. Nuovo Palmucci',
    description:
      'Gestione reparto Nuovi/Km0 esclusivamente per Palmucci S.p.A. / S.r.l., firma VGF lato Nuovo Palmucci e Riepiloghi Sconti Nuovo/Km0 Palmucci.',
    defaultApps: ['assistente_nuovo', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_usato: {
    role: 'resp_usato',
    label: 'Resp. Vendite Usato Palmucci',
    shortLabel: 'Resp. Usato Palmucci',
    description:
      'Gestione reparto Usato esclusivamente per Palmucci S.p.A. / S.r.l., firma VGF lato Usato Palmucci, certificazione Permute e Riepiloghi Sconti Usato Palmucci.',
    defaultApps: ['assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_nuovo_nuova4m: {
    role: 'resp_nuovo_nuova4m',
    label: 'Resp. Vendite Nuovo Nuova 4M',
    shortLabel: 'Resp. Nuovo Nuova 4M',
    description:
      'Gestione reparto Nuovi/Km0 esclusivamente per Nuova 4M S.r.l., firma VGF lato Nuovo Nuova 4M, certificazione Permute Nuova 4M e certificazione Riepiloghi Sconti Nuova 4M.',
    defaultApps: ['assistente_nuovo', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  resp_usato_nuova4m: {
    role: 'resp_usato_nuova4m',
    label: 'Resp. Vendite Usato Nuova 4M',
    shortLabel: 'Resp. Usato Nuova 4M',
    description:
      'Gestione reparto Usato esclusivamente per Nuova 4M S.r.l., firma VGF lato Usato Nuova 4M, certificazione Permute e Riepiloghi Sconti Usato Nuova 4M.',
    defaultApps: ['assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  venditore_palmucci: {
    role: 'venditore_palmucci',
    label: 'Venditore Palmucci S.p.A.',
    shortLabel: 'Vend. Palmucci',
    description:
      'Venditore team Palmucci S.p.A.: abilitato alla vendita su tutte le aziende del Gruppo (Palmucci S.p.A. e Nuova 4M S.r.l.) con accesso alla propria dashboard Performance & Obiettivi F&I.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  venditore_nuova4m: {
    role: 'venditore_nuova4m',
    label: 'Venditore Nuova 4M S.r.l.',
    shortLabel: 'Vend. Nuova 4M',
    description:
      'Venditore team Nuova 4M S.r.l.: abilitato alla vendita su tutte le aziende del Gruppo (Nuova 4M S.r.l. e Palmucci S.p.A.) con accesso alla propria dashboard Performance & Obiettivi F&I.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  venditore_nuovo: {
    role: 'venditore_nuovo',
    label: 'Venditore Nuovo',
    shortLabel: 'Vend. Nuovo',
    description: 'Consultazione listini Nuovi/Km0, richieste VGF e schede valutazione permuta.',
    defaultApps: ['assistente_nuovo', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  venditore_usato: {
    role: 'venditore_usato',
    label: 'Venditore Usato',
    shortLabel: 'Vend. Usato',
    description: "Consultazione listini Veicoli d'Occasione, richieste VGF e schede permuta.",
    defaultApps: ['assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  venditore: {
    role: 'venditore',
    label: 'Venditore (Nuovo + Usato)',
    shortLabel: 'Venditore',
    description: 'Consultazione listini Nuovi e Usato, richieste VGF e schede valutazione permuta.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  back_office_palmucci: {
    role: 'back_office_palmucci',
    label: 'Back Office Palmucci',
    shortLabel: 'BO Palmucci',
    description:
      'Verifica, modifica, invio al Resp. Vendite Nuovo e stampa PDF certificati per Dott. M. Palmucci S.p.A. e Palmucci S.r.l., valutazione e gestione pratiche Finanziamenti Palmucci (come Enrico Gori). Gestione Contratti Back Office riservata agli operatori abilitati.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  back_office_nuova4m: {
    role: 'back_office_nuova4m',
    label: 'Back Office Nuova 4M',
    shortLabel: 'BO Nuova 4M',
    description:
      'Verifica, modifica, invio al Resp. Vendite Nuovo e stampa PDF certificati per Nuova 4M S.r.l., valutazione e gestione pratiche Finanziamenti Nuova 4M e gestione esclusiva 1° Gestione Contratti Back Office Nuova 4M.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
  back_office: {
    role: 'back_office',
    label: 'Back Office Generale (Tutte le Aziende)',
    shortLabel: 'Back Office',
    description:
      'Operatività Back Office su tutte le società del Gruppo e consultazione archivi VGF e Permuta.',
    defaultApps: ['assistente_nuovo', 'assistente_usato', 'certificazione_vgf', 'certificazione_permuta'],
    defaultCanManageExcel: false,
  },
};

export const SUITE_ROLE_ORDER: SuiteRole[] = [
  'venditore_palmucci',
  'venditore_nuova4m',
  'venditore_nuovo',
  'venditore_usato',
  'venditore',
  'resp_vendite_palmucci',
  'resp_veicoli_commerciali_palmucci',
  'resp_vendite_nuova4m',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
  'resp_usato_nuova4m',
  'back_office_palmucci',
  'back_office_nuova4m',
  'back_office',
  'referente_bdc',
  'addetto_ritiro_permute',
  'direttore_amministrativo',
  'direttore_amministrativo_nuova4m',
  'titolare',
  'admin',
];

export const BACK_OFFICE_PALMUCCI_CONTRACTS_ALLOWED_EMAILS: readonly string[] = [
  'matteo.pacini@palmucci.it',
  'giuseppe.ciruolo@palmucci.it',
  'daniel.moschetti@palmucci.it',
];

export function isBackOfficePalmucciContractsEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return BACK_OFFICE_PALMUCCI_CONTRACTS_ALLOWED_EMAILS.includes(normalized);
}

export function isDirettoreAmministrativoRole(role?: SuiteRole | null): boolean {
  return role === 'direttore_amministrativo' || role === 'direttore_amministrativo_nuova4m';
}

export function isDirettoreAmministrativoPalmucciRole(role?: SuiteRole | null): boolean {
  return role === 'direttore_amministrativo';
}

export function isDirettoreAmministrativoNuova4mRole(role?: SuiteRole | null): boolean {
  return role === 'direttore_amministrativo_nuova4m';
}

export function isReferenteBdcRole(role?: SuiteRole | null): boolean {
  return role === 'referente_bdc';
}

export function isAddettoRitiroPermuteRole(role?: SuiteRole | null): boolean {
  return role === 'addetto_ritiro_permute';
}

export function isAnyBackOfficeRole(role: SuiteRole): boolean {
  return (
    role === 'back_office' ||
    role === 'back_office_palmucci' ||
    role === 'back_office_nuova4m'
  );
}

export function canBackOfficeRoleHandleCompany(
  role: SuiteRole,
  company: TradeInCompany
): boolean {
  if (role === 'back_office') return true;
  if (role === 'back_office_palmucci') {
    return company === 'PALMUCCI SPA' || company === 'PALMUCCI SRL';
  }
  if (role === 'back_office_nuova4m') {
    return company === 'NUOVA 4M SRL';
  }
  return false;
}

export function isRespVenditePalmucciRole(role?: SuiteRole | null): boolean {
  return role === 'resp_vendite_palmucci';
}

export function isRespVeicoliCommercialiPalmucciRole(role?: SuiteRole | null): boolean {
  return role === 'resp_veicoli_commerciali_palmucci';
}

export function isRespVenditeNuova4mRole(role?: SuiteRole | null): boolean {
  return role === 'resp_vendite_nuova4m';
}

export function isRespNuovoPalmucciRole(role?: SuiteRole | null): boolean {
  return role === 'resp_nuovo';
}

export function isRespUsatoPalmucciRole(role?: SuiteRole | null): boolean {
  return role === 'resp_usato';
}

export function isRespNuovoNuova4mRole(role?: SuiteRole | null): boolean {
  return role === 'resp_nuovo_nuova4m';
}

export function isRespUsatoNuova4mRole(role?: SuiteRole | null): boolean {
  return role === 'resp_usato_nuova4m';
}

export function isAnySalesManagerRole(role?: SuiteRole | null): boolean {
  return (
    role === 'resp_vendite_palmucci' ||
    role === 'resp_veicoli_commerciali_palmucci' ||
    role === 'resp_vendite_nuova4m' ||
    role === 'resp_nuovo' ||
    role === 'resp_usato' ||
    role === 'resp_nuovo_nuova4m' ||
    role === 'resp_usato_nuova4m'
  );
}

export function isAnySellerRole(role?: SuiteRole | null): boolean {
  return (
    role === 'venditore' ||
    role === 'venditore_nuovo' ||
    role === 'venditore_usato' ||
    role === 'venditore_palmucci' ||
    role === 'venditore_nuova4m'
  );
}

export type FiBrandTeam = 'PALMUCCI' | 'NUOVA_4M' | 'GRUPPO';

export function getBrandTeamFromRole(role?: SuiteRole | null): FiBrandTeam {
  if (
    role === 'venditore_palmucci' ||
    role === 'resp_vendite_palmucci' ||
    role === 'resp_veicoli_commerciali_palmucci' ||
    role === 'resp_nuovo' ||
    role === 'resp_usato'
  ) {
    return 'PALMUCCI';
  }
  if (
    role === 'venditore_nuova4m' ||
    role === 'resp_vendite_nuova4m' ||
    role === 'resp_nuovo_nuova4m' ||
    role === 'resp_usato_nuova4m'
  ) {
    return 'NUOVA_4M';
  }
  return 'GRUPPO';
}

export type FiPerformanceScope =
  | 'NONE'
  | 'SELF_SELLER'
  | 'BRAND_PALMUCCI'
  | 'BRAND_NUOVA4M'
  | 'ALL_GROUP';

export function getUserFiPerformanceScope(
  profile?: { role?: SuiteRole | null; email?: string | null; active?: boolean } | null
): FiPerformanceScope {
  if (!profile || profile.active === false) return 'NONE';
  const email = (profile.email ?? '').trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return 'ALL_GROUP';
  if (
    profile.role === 'admin' ||
    profile.role === 'titolare' ||
    profile.role === 'direttore_amministrativo'
  ) {
    return 'ALL_GROUP';
  }
  if (
    isAnySellerRole(profile.role) ||
    profile.role === 'resp_veicoli_commerciali_palmucci'
  ) {
    return 'SELF_SELLER';
  }
  if (
    profile.role === 'resp_vendite_nuova4m' ||
    profile.role === 'resp_nuovo_nuova4m' ||
    profile.role === 'resp_usato_nuova4m' ||
    profile.role === 'direttore_amministrativo_nuova4m' ||
    (isAnySalesManagerRole(profile.role) && isNuova4mCertifierEmail(profile.email))
  ) {
    return 'BRAND_NUOVA4M';
  }
  if (
    profile.role === 'resp_vendite_palmucci' ||
    profile.role === 'resp_nuovo' ||
    profile.role === 'resp_usato'
  ) {
    return 'BRAND_PALMUCCI';
  }
  return 'NONE';
}

export const VGF_TYPE_META: Record<
  VgfType,
  { code: VgfType; label: string; shortLabel: string; note: string }
> = {
  FREE_VALUE: {
    code: 'FREE_VALUE',
    label: 'Free Value',
    shortLabel: 'Free Value',
    note: 'PATTO DI RIACQUISTO OBBLIGATORIO',
  },
  RATEALE_FIDELIZZANTE: {
    code: 'RATEALE_FIDELIZZANTE',
    label: 'Rateale Fidelizzante',
    shortLabel: 'Rateale Fidelizzante',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  FIAT_PIU_PROMO: {
    code: 'FIAT_PIU_PROMO',
    label: 'Fiat Più Promo',
    shortLabel: 'Fiat Più Promo',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  LANCIA_PIU_PROMO: {
    code: 'LANCIA_PIU_PROMO',
    label: 'Lancia Più Promo',
    shortLabel: 'Lancia Più Promo',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  JEEP_EXCELLENCE_PROMO: {
    code: 'JEEP_EXCELLENCE_PROMO',
    label: 'Jeep Excellence Promo',
    shortLabel: 'Jeep Excellence',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  LIBERAMENTE_ALFA_PROMO: {
    code: 'LIBERAMENTE_ALFA_PROMO',
    label: 'Liberamente Alfa Promo',
    shortLabel: 'Liberamente Alfa',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  LEAP_VALUE_PROMO: {
    code: 'LEAP_VALUE_PROMO',
    label: 'Leap Value Promo',
    shortLabel: 'Leap Value',
    note: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
  },
  SAFE_AND_FREE: {
    code: 'SAFE_AND_FREE',
    label: 'Safe & Free',
    shortLabel: 'Safe & Free',
    note: 'Formula Safe & Free con protezione valore futuro.',
  },
};

export function getVgfFormulaAlert(
  tipoVgf: VgfType
): { text: string; severity: 'critical' | 'warning' } | null {
  if (tipoVgf === 'FREE_VALUE') {
    return {
      text: 'PATTO DI RIACQUISTO OBBLIGATORIO',
      severity: 'critical',
    };
  }
  if (tipoVgf === 'SAFE_AND_FREE') {
    return null;
  }
  return {
    text: 'POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%',
    severity: 'warning',
  };
}

export const VGF_TYPE_ORDER: VgfType[] = [
  'FREE_VALUE',
  'RATEALE_FIDELIZZANTE',
  'FIAT_PIU_PROMO',
  'LANCIA_PIU_PROMO',
  'JEEP_EXCELLENCE_PROMO',
  'LIBERAMENTE_ALFA_PROMO',
  'LEAP_VALUE_PROMO',
  'SAFE_AND_FREE',
];

export const VGF_SALE_TYPES: Array<{ value: VgfSaleType; label: string }> = [
  { value: 'NUOVO', label: 'Nuovo' },
  { value: 'KM0', label: 'Km Zero' },
  { value: 'USATO', label: 'Usato' },
];

export const VGF_FUEL_OPTIONS: VgfFuelType[] = [
  'Benzina',
  'Diesel',
  'Mild Hybrid',
  'Full Hybrid',
  'Plug-in Hybrid',
  'Elettrica',
  'GPL/Metano',
];

export const VGF_GEARBOX_OPTIONS: VgfGearboxType[] = ['Manuale', 'Automatico'];

export const VGF_DURATION_OPTIONS: VgfDurationMonths[] = [24, 36, 48, 60];

export const VGF_STATUS_META: Record<
  VgfStatus,
  { label: string; textClass: string; dotClass: string }
> = {
  IN_ATTESA: {
    label: 'In attesa doppia firma',
    textClass: 'text-amber-800',
    dotClass: 'bg-amber-500',
  },
  PARZIALE: {
    label: 'Validazione parziale (1/2)',
    textClass: 'text-blue-800',
    dotClass: 'bg-blue-600',
  },
  CERTIFICATO: {
    label: 'Certificato ufficiale',
    textClass: 'text-emerald-800',
    dotClass: 'bg-emerald-600',
  },
  RETTIFICA_RICHIESTA: {
    label: 'Rettifica in verifica',
    textClass: 'text-orange-800',
    dotClass: 'bg-orange-500',
  },
  RESPINTO: {
    label: 'Pratica respinta',
    textClass: 'text-[#B00014]',
    dotClass: 'bg-[#B00014]',
  },
};

export const USED_BRAND_IDS = {
  STANDARD: 'usato-standard',
  PROMO: 'usato-promo',
} as const;

export const NUOVA_4M_USED_BRAND_IDS = {
  STANDARD: '4m-usato-standard',
  PROMO: '4m-usato-promo',
} as const;

export const DEALERSHIP_COMPANIES: Record<
  DealershipCompanyId,
  {
    id: DealershipCompanyId;
    name: string;
    shortName: string;
    tagline: string;
    logoSrc: string;
    usedStandardId: string;
    usedPromoId: string;
  }
> = {
  palmucci: {
    id: 'palmucci',
    name: 'Dott. M. Palmucci S.p.A.',
    shortName: 'Palmucci S.p.A.',
    tagline: 'Fiat, Jeep, Alfa Romeo, Lancia, Peugeot, Mitsubishi, Leapmotor, DFSK, FAW & Usato',
    logoSrc: '/assets/aistudio/PALMUCCI_873cd7c5.jpg',
    usedStandardId: USED_BRAND_IDS.STANDARD,
    usedPromoId: USED_BRAND_IDS.PROMO,
  },
  'nuova-4m': {
    id: 'nuova-4m',
    name: 'Nuova 4M S.r.l.',
    shortName: 'Nuova 4M S.r.l.',
    tagline: 'Volvo, Mazda, DR, EVO & Veicoli d’Occasione',
    logoSrc: '/assets/aistudio/NUOVA_4M_d697391d.jpg',
    usedStandardId: NUOVA_4M_USED_BRAND_IDS.STANDARD,
    usedPromoId: NUOVA_4M_USED_BRAND_IDS.PROMO,
  },
};

export const DEALERSHIP_COMPANY_ORDER: DealershipCompanyId[] = ['palmucci', 'nuova-4m'];

export const NUOVA_4M_BRAND_PRESETS: Array<{ id: string; name: string; accentColor: string }> = [
  { id: '4m-volvo', name: 'VOLVO', accentColor: '#0B1F42' },
  { id: '4m-mazda', name: 'MAZDA', accentColor: '#1E293B' },
  { id: '4m-dr', name: 'DR', accentColor: '#1D4ED8' },
  { id: '4m-evo', name: 'EVO', accentColor: '#B00014' },
];

export function isUsedBrandId(brandId: string): boolean {
  return (
    brandId === USED_BRAND_IDS.STANDARD ||
    brandId === USED_BRAND_IDS.PROMO ||
    brandId === NUOVA_4M_USED_BRAND_IDS.STANDARD ||
    brandId === NUOVA_4M_USED_BRAND_IDS.PROMO
  );
}

export function isNuova4mBrandId(brandId: string): boolean {
  const id = (brandId || '').toLowerCase();
  return (
    id.startsWith('4m-') ||
    id === 'volvo' ||
    id === 'mazda' ||
    id === 'dr' ||
    id === 'evo'
  );
}

export function getCompanyUsedBrandIds(companyId: DealershipCompanyId): {
  STANDARD: string;
  PROMO: string;
} {
  return companyId === 'nuova-4m' ? NUOVA_4M_USED_BRAND_IDS : USED_BRAND_IDS;
}

export const USED_PARTNER_URLS = {
  agos: 'https://agosweb.it',
  compass: 'https://ari-ocp.compassonline.it/dealer-iam/app/login',
  findomestic: 'https://incommerce.ecredit.it/grafica/accesso_tel/findonline/findonline.html',
} as const;

export const USED_TIER_ORDER: UsedAgeTier[] = ['EVOLUTION', 'SMART', 'VINTAGE'];

export const USED_TIER_META: Record<
  UsedAgeTier,
  {
    code: UsedAgeTier;
    label: string;
    ruleShort: string;
    ruleLong: string;
    accentColor: string;
  }
> = {
  EVOLUTION: {
    code: 'EVOLUTION',
    label: 'EVOLUTION',
    ruleShort: 'Anzianità ≤ 4 anni',
    ruleLong: 'Veicoli usati con anzianità immatricolativa massima di 4 anni',
    accentColor: '#0B1F42',
  },
  SMART: {
    code: 'SMART',
    label: 'SMART',
    ruleShort: 'Anzianità > 4 e ≤ 5 anni',
    ruleLong: 'Veicoli usati con anzianità superiore a 4 anni fino a 5 anni inclusi',
    accentColor: '#334155',
  },
  VINTAGE: {
    code: 'VINTAGE',
    label: 'VINTAGE',
    ruleShort: 'Anzianità oltre 5 anni',
    ruleLong: 'Veicoli usati con anzianità immatricolativa superiore a 5 anni',
    accentColor: '#B00014',
  },
};

export const USED_INSURANCE_PACKAGES: UsedInsurancePackage[] = [
  {
    id: 'used-plat',
    name: 'PLATINUM',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    stellantisCoverage: 'SET 3 TOP + KASKO + FRANCHIGIA RIMBORSATA',
    insideaCoverage:
      'FURTO E INCENDIO CLASSIC, VALORE A NUOVO = DURATA F/I, COLLISIONE E CREDITO PROTETTO',
  },
  {
    id: 'used-gold',
    name: 'GOLD',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    stellantisCoverage: 'SET 3 TOP + FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC, VALORE A NUOVO = DURATA F/I E CREDITO PROTETTO',
  },
  {
    id: 'used-silv',
    name: 'SILVER',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    stellantisCoverage: 'SET 1 TOP + FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC E VALORE A NUOVO = DURATA F/I',
  },
  {
    id: 'used-bronze',
    name: 'BRONZE',
    tier: 'bronze',
    swatchBg: '#92400E',
    stellantisCoverage: 'FURTO E INCENDIO TOP E FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC 3VN',
  },
  {
    id: 'used-basic',
    name: 'BASIC',
    tier: 'basic',
    swatchBg: '#475569',
    stellantisCoverage: 'Nessuna polizza inclusa',
    insideaCoverage: 'Nessuna polizza inclusa',
    note: 'Il pacchetto BASIC non prevede polizze assicurative abbinate.',
  },
];

export const USED_AVVERA_INSURANCE_PACKAGES: InsurancePackage[] = [
  {
    id: 'used-plat-avv',
    name: 'PLATINUM',
    provider: 'Avvera',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    coverages: ['ZURICH CVT KASKO', 'GAP', 'CPI PREMIUM', 'MANUTENZIONE PROGRAMMATA'],
  },
  {
    id: 'used-gold-avv',
    name: 'GOLD',
    provider: 'Avvera',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    coverages: ['F/I ZURICH CVT KASKO', 'GAP', 'CPI PREMIUM'],
  },
  {
    id: 'used-silv-avv',
    name: 'SILVER',
    provider: 'Avvera',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    coverages: ['F/I ZURICH CVT TOP', 'GAP', 'CPI PREMIUM'],
  },
  {
    id: 'used-bron-avv',
    name: 'BRONZE',
    provider: 'Avvera',
    tier: 'bronze',
    swatchBg: '#92400E',
    coverages: ['F/I ZURICH CVT TOP', 'GAP'],
  },
  {
    id: 'used-basic-avv',
    name: 'BASIC',
    provider: 'Avvera',
    tier: 'basic',
    swatchBg: '#475569',
    coverages: [],
    note: 'Il pacchetto BASIC non prevede polizze assicurative abbinate.',
  },
];

export const USED_INSIDEA_INSURANCE_PACKAGES: InsurancePackage[] = [
  {
    id: 'used-plat-in',
    name: 'PLATINUM INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'platinum',
    swatchBg: '#1E3A8A',
    voucherReward: 150,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
      'PACCHETTO MANUTENZIONE',
    ],
  },
  {
    id: 'used-gold-in',
    name: 'GOLD INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'gold',
    swatchBg: '#B45309',
    voucherReward: 100,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'used-silv-in',
    name: 'SILVER INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'silver',
    swatchBg: '#475569',
    voucherReward: 50,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'used-bron-in',
    name: 'BRONZE INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'bronze',
    swatchBg: '#78350F',
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'used-basic-in',
    name: 'BASIC INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'basic',
    swatchBg: '#334155',
    coverages: [],
    note: 'Il pacchetto BASIC INSIDEA non prevede polizze assicurative abbinate.',
  },
];

export const FORMULA_META: Record<
  FormulaCode,
  {
    code: FormulaCode;
    label: string;
    shortLabel: string;
    contractBadge: string;
    description: string;
    sheetExportName: string;
  }
> = {
  L: {
    code: 'L',
    label: 'Formula Lineare',
    shortLabel: 'Lineare',
    contractBadge: 'LINEARE',
    description: 'Finanziamento rateale classico a rate costanti',
    sheetExportName: 'LINEARE',
  },
  V: {
    code: 'V',
    label: 'Formula Valore (VGF)',
    shortLabel: 'Valore (VGF)',
    contractBadge: 'VGF',
    description: 'Valore Futuro Garantito con maxi-rata finale',
    sheetExportName: 'VALORE_VGF',
  },
  D: {
    code: 'D',
    label: 'Formula Flex (Rateale Steps)',
    shortLabel: 'Flex Steps',
    contractBadge: 'DOPPIO PERIODO',
    description: 'Rateale doppio periodo con step programmato',
    sheetExportName: 'FLEX_STEPS',
  },
  E: {
    code: 'E',
    label: 'Formula Leasing',
    shortLabel: 'Leasing',
    contractBadge: 'LEASING',
    description: 'Soluzioni leasing B2B e B2C con riscatto',
    sheetExportName: 'LEASING',
  },
};

export const FORMULA_ORDER: FormulaCode[] = ['L', 'V', 'D', 'E'];

export const DEFAULT_SETTINGS: DealershipSettingsDoc = {
  dealershipName: 'Dott. M. Palmucci S.p.A.',
  stellantisUrl: 'https://it-dealer-finance.stellantis.com/',
  deutscheBankUrl: 'https://dbeasy.it',
  insideaUrl: 'https://preventivatore.insidea.it/login',
  avveraUrl: 'https://partner.avverafinanziamenti.it/',
  insuranceDriveUrl:
    'https://drive.google.com/drive/folders/1Lk4F0paH0tgMyQi8nrxjA1oVP1rlp-lP?usp=drive_link',
};

export const BRAND_PRESETS: Array<{ id: string; name: string; accentColor: string }> = [
  { id: 'fiat', name: 'FIAT', accentColor: '#B00014' },
  { id: 'jeep', name: 'JEEP', accentColor: '#3F6212' },
  { id: 'alfa-romeo', name: 'ALFA ROMEO', accentColor: '#991B1B' },
  { id: 'lancia', name: 'LANCIA', accentColor: '#1E3A8A' },
  { id: 'fiat-professional', name: 'FIAT PROFESSIONAL', accentColor: '#0F172A' },
  { id: 'peugeot', name: 'PEUGEOT', accentColor: '#0F172A' },
  { id: 'mitsubishi', name: 'MITSUBISHI', accentColor: '#DC2626' },
  { id: 'leapmotor', name: 'LEAPMOTOR', accentColor: '#0369A1' },
  { id: 'dfsk', name: 'DFSK', accentColor: '#DC2626' },
  { id: 'faw', name: 'FAW', accentColor: '#1E293B' },
  { id: 'abarth', name: 'ABARTH', accentColor: '#DC2626' },
  { id: 'opel', name: 'OPEL', accentColor: '#A16207' },
  { id: 'citroen', name: 'CITROËN', accentColor: '#B91C1C' },
  { id: 'usato', name: 'USATO', accentColor: '#334155' },
];

export const INSURANCE_PACKAGES: InsurancePackage[] = [
  {
    id: 'plat',
    name: 'PLATINUM',
    provider: 'Stellantis F.S.',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'KASKO',
      'ESTENSIONE GARANZIA E MANUTENZIONE',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'gold',
    name: 'GOLD',
    provider: 'Stellantis F.S.',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'KASKO',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'silv',
    name: 'SILVER',
    provider: 'Stellantis F.S.',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'bron',
    name: 'BRONZE',
    provider: 'Stellantis F.S.',
    tier: 'bronze',
    swatchBg: '#92400E',
    coverages: [
      'SET 1 PLUS',
      'FRANCHIGIA RIMBORSATA',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'plat-avv',
    name: 'PLATINUM',
    provider: 'Avvera',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    coverages: ['ZURICH CVT KASKO', 'GAP', 'CPI PREMIUM', 'MANUTENZIONE PROGRAMMATA'],
  },
  {
    id: 'gold-avv',
    name: 'GOLD',
    provider: 'Avvera',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    coverages: ['F/I ZURICH CVT KASKO', 'GAP', 'CPI PREMIUM'],
  },
  {
    id: 'silv-avv',
    name: 'SILVER',
    provider: 'Avvera',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    coverages: ['F/I ZURICH CVT TOP', 'GAP', 'CPI PREMIUM'],
  },
  {
    id: 'bron-avv',
    name: 'BRONZE',
    provider: 'Avvera',
    tier: 'bronze',
    swatchBg: '#92400E',
    coverages: ['F/I ZURICH CVT TOP', 'GAP'],
  },
  {
    id: 'plat-in',
    name: 'PLATINUM INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'platinum',
    swatchBg: '#1E3A8A',
    voucherReward: 150,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
      'PACCHETTO MANUTENZIONE',
    ],
  },
  {
    id: 'gold-in',
    name: 'GOLD INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'gold',
    swatchBg: '#B45309',
    voucherReward: 100,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'silv-in',
    name: 'SILVER INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'silver',
    swatchBg: '#475569',
    voucherReward: 50,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'bron-in',
    name: 'BRONZE INSIDEA',
    provider: 'Deutsche Bank · Insidea',
    tier: 'bronze',
    swatchBg: '#78350F',
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
];

export interface ResolvedInsurancePackageInfo {
  id: string;
  name: string;
  provider: string;
  tier: 'platinum' | 'gold' | 'silver' | 'bronze' | 'basic';
  swatchBg: string;
  voucherReward?: number;
  coverages: string[];
  note?: string;
  departmentLabel: string;
}

export function isAvveraFinanziaria(finanziariaValue?: string): boolean {
  const upperFin = (finanziariaValue || '').trim().toUpperCase();
  return upperFin.includes('AVVERA') || upperFin.includes('CREDEM');
}

export function resolveInsurancePackageDetails(
  rawPackageValue: string,
  mode: 'new' | 'used',
  finanziariaValue?: string
): ResolvedInsurancePackageInfo | null {
  const upperVal = (rawPackageValue || '').trim().toUpperCase();
  if (!upperVal || upperVal === '-' || upperVal === '—') return null;

  const tier: ResolvedInsurancePackageInfo['tier'] | null = upperVal.includes('PLATINUM')
    ? 'platinum'
    : upperVal.includes('GOLD')
    ? 'gold'
    : upperVal.includes('SILVER')
    ? 'silver'
    : upperVal.includes('BRONZ')
    ? 'bronze'
    : upperVal.includes('BASIC')
    ? 'basic'
    : null;

  if (!tier) return null;

  const upperFin = (finanziariaValue || '').trim().toUpperCase();
  const explicitInsidea = upperVal.includes('INSIDEA');
  const explicitStellantis = upperVal.includes('STELLANTIS');
  const explicitAvvera = upperVal.includes('AVVERA');
  const finIsAvvera = isAvveraFinanziaria(finanziariaValue);

  // 1. If the listino cell explicitly specifies INSIDEA (e.g. "BRONZE INSIDEA"),
  //    ALWAYS resolve to the Insidea package, even when Finanziaria is Avvera.
  // 2. Otherwise, if the row's Finanziaria is Avvera (or package explicitly says AVVERA),
  //    resolve to the dedicated Avvera package.
  const isAvveraPackage =
    !explicitInsidea && (explicitAvvera || (!explicitStellantis && finIsAvvera));

  if (isAvveraPackage) {
    const departmentLabel =
      mode === 'used' ? "Veicoli d'Occasione" : 'Veicoli Nuovi e Km Zero';
    if (mode === 'used') {
      const pkg = USED_AVVERA_INSURANCE_PACKAGES.find((p) => p.tier === tier);
      if (!pkg) return null;
      return {
        id: pkg.id,
        name: pkg.name,
        provider: pkg.provider,
        tier: pkg.tier,
        swatchBg: pkg.swatchBg,
        voucherReward: pkg.voucherReward,
        coverages: pkg.coverages,
        note: pkg.note,
        departmentLabel,
      };
    }

    if (tier === 'basic') {
      return {
        id: 'new-basic-avv',
        name: 'BASIC',
        provider: 'Avvera',
        tier: 'basic',
        swatchBg: '#475569',
        coverages: [],
        note: 'Il pacchetto BASIC non prevede polizze assicurative abbinate.',
        departmentLabel,
      };
    }

    const pkg = INSURANCE_PACKAGES.find((p) => p.tier === tier && p.provider === 'Avvera');
    if (!pkg) return null;
    return {
      id: pkg.id,
      name: pkg.name,
      provider: pkg.provider,
      tier: pkg.tier,
      swatchBg: pkg.swatchBg,
      voucherReward: pkg.voucherReward,
      coverages: pkg.coverages,
      note: pkg.note,
      departmentLabel,
    };
  }

  const finIsStellantis =
    upperFin.includes('STELLANTIS') || upperFin.includes('FCA') || upperFin.includes('PSA');
  const finIsNonStellantis =
    Boolean(upperFin) &&
    !finIsStellantis &&
    (upperFin.includes('DEUTSCHE') ||
      upperFin.includes('DB ') ||
      upperFin.includes('AGOS') ||
      upperFin.includes('COMPASS') ||
      upperFin.includes('FINDOMESTIC') ||
      upperFin.includes('INSIDEA'));

  const isInsidea = explicitInsidea || (!explicitStellantis && finIsNonStellantis);

  if (mode === 'used') {
    if (isInsidea) {
      const pkg = USED_INSIDEA_INSURANCE_PACKAGES.find((p) => p.tier === tier);
      if (!pkg) return null;
      return {
        id: pkg.id,
        name: pkg.name,
        provider: pkg.provider,
        tier: pkg.tier,
        swatchBg: pkg.swatchBg,
        voucherReward: pkg.voucherReward,
        coverages: pkg.coverages,
        note: pkg.note,
        departmentLabel: "Veicoli d'Occasione",
      };
    }

    const pkg = USED_INSURANCE_PACKAGES.find((p) => p.tier === tier);
    if (!pkg) return null;
    const coverages = pkg.note
      ? []
      : pkg.stellantisCoverage
          .split(/\s*\+\s*|\s+E\s+(?=FRANCHIGIA)/i)
          .map((item) => item.trim())
          .filter(Boolean);
    return {
      id: pkg.id,
      name: `${pkg.name} STELLANTIS`,
      provider: 'Stellantis F.S.',
      tier: pkg.tier,
      swatchBg: pkg.swatchBg,
      voucherReward: pkg.voucherReward,
      coverages,
      note: pkg.note,
      departmentLabel: "Veicoli d'Occasione",
    };
  }

  if (tier === 'basic') {
    return {
      id: isInsidea ? 'new-basic-in' : 'new-basic',
      name: isInsidea ? 'BASIC INSIDEA' : 'BASIC',
      provider: isInsidea ? 'Deutsche Bank · Insidea' : 'Stellantis F.S.',
      tier: 'basic',
      swatchBg: '#475569',
      coverages: [],
      note: 'Il pacchetto BASIC non prevede polizze assicurative abbinate.',
      departmentLabel: 'Veicoli Nuovi e Km Zero',
    };
  }

  const targetProvider = isInsidea ? 'Deutsche Bank · Insidea' : 'Stellantis F.S.';
  const pkg = INSURANCE_PACKAGES.find((p) => p.tier === tier && p.provider === targetProvider);
  if (!pkg) return null;
  return {
    id: pkg.id,
    name: pkg.name,
    provider: pkg.provider,
    tier: pkg.tier,
    swatchBg: pkg.swatchBg,
    voucherReward: pkg.voucherReward,
    coverages: pkg.coverages,
    note: pkg.note,
    departmentLabel: 'Veicoli Nuovi e Km Zero',
  };
}

// ============================================================================
// Gestione e Certificazione Permuta Constants
// ============================================================================

export const PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL = 'stefano.palmucci@palmucci.it';
export const PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL = 'christian.mendola@palmucci.it';
export const PALMUCCI_TRADEIN_CERTIFIER_EMAILS = [
  PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL,
  PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL,
] as const;

export function isPalmucciTradeInPrimaryCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL;
}

export function isPalmucciTradeInBackupCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL;
}

export function isPalmucciTradeInCertifierEmail(email?: string | null): boolean {
  return (
    isPalmucciTradeInPrimaryCertifierEmail(email) ||
    isPalmucciTradeInBackupCertifierEmail(email)
  );
}

export const NUOVA_4M_PRIMARY_CERTIFIER_EMAIL = 'maurizio.muffi@nuova4m.it';
export const NUOVA_4M_BACKUP_CERTIFIER_EMAIL = 'massimiliano.parenti@palmucci.it';
export const NUOVA_4M_BACKUP_CERTIFIER_EMAILS = [
  'massimiliano.parenti@palmucci.it',
  'massimiliano.parenti@nuova4m.it',
] as const;
export const NUOVA_4M_CERTIFIER_EMAILS = [
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  ...NUOVA_4M_BACKUP_CERTIFIER_EMAILS,
] as const;

export function isNuova4mPrimaryCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === NUOVA_4M_PRIMARY_CERTIFIER_EMAIL;
}

export function isNuova4mBackupCertifierEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return (NUOVA_4M_BACKUP_CERTIFIER_EMAILS as readonly string[]).includes(normalized);
}

export function isNuova4mCertifierEmail(email?: string | null): boolean {
  return isNuova4mPrimaryCertifierEmail(email) || isNuova4mBackupCertifierEmail(email);
}

// ============================================================================
// Riepiloghi Sconti (Nuovo / Km Zero & Usato) — Certificatori Aziendali
// ============================================================================
export const RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL = 'simone.petroni@palmucci.it';
export const RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL = 'maurizio.meoni@palmucci.it';
export const RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL = 'massimiliano.parenti@palmucci.it';
export const RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL = 'stefano.palmucci@palmucci.it';
export const RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL = 'christian.mendola@palmucci.it';
export const RIEPILOGO_USED_CERTIFIER_EMAIL = RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL;
export const RIEPILOGO_USED_CERTIFIER_EMAILS = [
  RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
] as const;

// Certificatori dedicati Riepilogo Sconti USATO
export const RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL = 'stefano.palmucci@palmucci.it';
export const RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL = 'maurizio.muffi@nuova4m.it';
export const RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL = 'massimiliano.parenti@palmucci.it';

// ============================================================================
// Veicoli Commerciali Palmucci S.p.A. (Fiat Professional & Peugeot Professional)
// Certificatore primario: Andrea Alongi · Alternativa: Simone Petroni
// ============================================================================
export const PALMUCCI_COMMERCIAL_CERTIFIER_NAME = 'Andrea Alongi';
export const PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL = 'andrea.alongi@palmucci.it';
export const PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP = '393349930097';

export function isPalmucciCommercialBrand(marca?: string | null): boolean {
  const norm = String(marca || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  if (!norm) return false;
  return /\bFIAT\s+PROF/.test(norm) || /\bPEUGEOT\s+PROF/.test(norm);
}

export function isPalmucciCommercialCertifierEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!normalized) return false;
  return normalized === PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL || normalized.includes('alongi');
}

export function isPalmucciCommercialCertifierProfile(
  profile?: { role?: SuiteRole | null; email?: string | null; displayName?: string | null } | null
): boolean {
  if (!profile) return false;
  if (profile.role === 'resp_veicoli_commerciali_palmucci') return true;
  if (isPalmucciCommercialCertifierEmail(profile.email)) return true;
  return false;
}

export function isRiepilogoPalmucciPrimaryCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL;
}

export function isRiepilogoPalmucciBackupCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL;
}

export function isRiepilogoPalmucciCertifierEmail(email?: string | null): boolean {
  return (
    isRiepilogoPalmucciPrimaryCertifierEmail(email) ||
    isRiepilogoPalmucciBackupCertifierEmail(email)
  );
}

export function isRiepilogoNuova4mCertifierEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return (
    normalized === RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL ||
    normalized === 'massimiliano.parenti@nuova4m.it'
  );
}

export function isRiepilogoUsedCertifierEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return (
    normalized === RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL ||
    normalized === RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL
  );
}

export function isRiepilogoUsatoPalmucciCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL;
}

export function isRiepilogoUsatoNuova4mPrimaryCertifierEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL;
}

export function isRiepilogoUsatoNuova4mCertifierEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return (
    normalized === RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL ||
    normalized === RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL ||
    normalized === 'massimiliano.parenti@nuova4m.it'
  );
}

export function isAnyRiepilogoUsatoCertifierEmail(email?: string | null): boolean {
  return (
    isRiepilogoUsatoPalmucciCertifierEmail(email) ||
    isRiepilogoUsatoNuova4mCertifierEmail(email)
  );
}

export function isStrictlyUsatoCertifierEmail(email?: string | null): boolean {
  return isRiepilogoUsatoNuova4mPrimaryCertifierEmail(email);
}

export function isAnyRiepilogoCertifierEmail(email?: string | null): boolean {
  return (
    isRiepilogoPalmucciCertifierEmail(email) ||
    isPalmucciCommercialCertifierEmail(email) ||
    isRiepilogoNuova4mCertifierEmail(email) ||
    isAnyRiepilogoUsatoCertifierEmail(email) ||
    isRiepilogoUsedCertifierEmail(email)
  );
}

export function isAnyRiepilogoApproverEmail(email?: string | null): boolean {
  return isAnyRiepilogoCertifierEmail(email) || isRiepilogoUsedCertifierEmail(email);
}

export function canEmailCertifyRiepilogoForCompany(
  email: string | null | undefined,
  company: TradeInCompany,
  tipoVettura?: 'NUOVA' | 'KMZERO' | 'USATO' | '',
  marca?: string | null
): boolean {
  if (company === 'NUOVA 4M SRL') {
    // Per Nuova 4M S.r.l. la firma principale (Resp. Nuovo / Direzione) è SEMPRE di Massimiliano Parenti.
    // Quando c'è usato (pratica USATO oppure Nuovo/Km0 con permuta di valore) si aggiunge la firma obbligatoria
    // lato Usato di Maurizio Muffi (gestita tramite canEmailCertifyRiepilogoUsedForCompany).
    return isRiepilogoNuova4mCertifierEmail(email);
  }
  if (isPalmucciCommercialBrand(marca)) {
    // Per Palmucci S.p.A. / S.r.l. Veicoli Commerciali (Fiat Professional / Peugeot Professional):
    // certifica Andrea Alongi oppure, in sua assenza, Simone Petroni.
    return (
      isPalmucciCommercialCertifierEmail(email) ||
      isRiepilogoPalmucciPrimaryCertifierEmail(email)
    );
  }
  if (tipoVettura === 'USATO') {
    return isRiepilogoUsatoPalmucciCertifierEmail(email);
  }
  return isRiepilogoPalmucciCertifierEmail(email);
}

export function canEmailCertifyRiepilogoUsedForCompany(
  email: string | null | undefined,
  company: TradeInCompany,
  tipoVettura?: 'NUOVA' | 'KMZERO' | 'USATO' | '',
  marca?: string | null
): boolean {
  if (company === 'NUOVA 4M SRL') {
    // Per Nuova 4M S.r.l. certifica lato Usato Maurizio Muffi oppure, in sua assenza, Massimiliano Parenti.
    return isRiepilogoUsatoNuova4mCertifierEmail(email);
  }
  if (tipoVettura === 'USATO') {
    // Per Palmucci Usato Veicoli Commerciali (Fiat Professional / Peugeot Professional):
    // doppia certificazione con Resp. Usato Palmucci (Stefano Palmucci / alt. Christian Mendola).
    return isPalmucciCommercialBrand(marca) ? isRiepilogoUsedCertifierEmail(email) : false;
  }
  return isRiepilogoUsedCertifierEmail(email);
}

export const TRADE_IN_COMPANIES: Array<{
  value: TradeInCompany;
  label: string;
  shortLabel: string;
}> = [
  { value: 'PALMUCCI SPA', label: 'Dott. M. Palmucci S.p.A.', shortLabel: 'Palmucci S.p.A.' },
  { value: 'NUOVA 4M SRL', label: 'Nuova 4M S.r.l.', shortLabel: 'Nuova 4M S.r.l.' },
  { value: 'PALMUCCI SRL', label: 'Palmucci S.r.l.', shortLabel: 'Palmucci S.r.l.' },
];

export function getSuiteCompanyMeta(company?: TradeInCompany | null): {
  value: TradeInCompany;
  label: string;
  shortLabel: string;
} {
  return TRADE_IN_COMPANIES.find((c) => c.value === company) || TRADE_IN_COMPANIES[0];
}

// ============================================================================
// Gestione Finanziamenti — Referenti Valutazione Pratiche
// ============================================================================

export const FINANCING_PALMUCCI_EVALUATOR_EMAIL = 'enrico.gori@palmucci.it';

export const FINANCING_NUOVA4M_EVALUATOR_EMAILS = [
  'silvia.bondi@nuova4m.it',
  'eleonora.bacarelli@palmucci.it',
] as const;

export function isFinancingPalmucciEvaluatorEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === FINANCING_PALMUCCI_EVALUATOR_EMAIL;
}

export function isFinancingNuova4mEvaluatorEmail(email?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return (FINANCING_NUOVA4M_EVALUATOR_EMAILS as readonly string[]).includes(normalized);
}

export function isAnyFinancingEvaluatorEmail(email?: string | null): boolean {
  return (
    isFinancingPalmucciEvaluatorEmail(email) ||
    isFinancingNuova4mEvaluatorEmail(email)
  );
}

export function canEmailEvaluateFinancingCompany(
  email: string | null | undefined,
  company: TradeInCompany
): boolean {
  if (company === 'NUOVA 4M SRL') {
    return isFinancingNuova4mEvaluatorEmail(email);
  }
  return isFinancingPalmucciEvaluatorEmail(email);
}

export function getFinancingEvaluatorEmailsForCompany(company: TradeInCompany): string[] {
  if (company === 'NUOVA 4M SRL') {
    return [...FINANCING_NUOVA4M_EVALUATOR_EMAILS];
  }
  return [FINANCING_PALMUCCI_EVALUATOR_EMAIL];
}

export function getFinancingEvaluatorLabelsForCompany(company: TradeInCompany): string {
  if (company === 'NUOVA 4M SRL') {
    return 'Silvia Bondi (silvia.bondi@nuova4m.it), Eleonora Bacarelli (eleonora.bacarelli@palmucci.it) · Referenti Back Office Nuova 4M';
  }
  return 'Enrico Gori (enrico.gori@palmucci.it) · Referenti Back Office Palmucci';
}

// ============================================================================
// Isolamento Aziendale Centralizzato (Palmucci S.p.A./S.r.l. vs Nuova 4M S.r.l.)
// ============================================================================

export function isGlobalCrossCompanyProfile(
  profile?: { role?: SuiteRole | null; email?: string | null } | null
): boolean {
  if (!profile) return false;
  const email = (profile.email ?? '').trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return true;
  if (
    profile.role === 'admin' ||
    profile.role === 'titolare' ||
    profile.role === 'direttore_amministrativo'
  ) {
    return true;
  }
  if (profile.role === 'back_office') {
    if (
      isFinancingPalmucciEvaluatorEmail(email) ||
      isFinancingNuova4mEvaluatorEmail(email)
    ) {
      return false;
    }
    return true;
  }
  return false;
}

/**
 * Ritorna true se l'utente è vincolato ESCLUSIVAMENTE a Nuova 4M S.r.l.:
 * - Ruoli dedicati Nuova 4M (back_office_nuova4m, direttore_amministrativo_nuova4m, resp_nuovo_nuova4m, resp_usato_nuova4m)
 * - Certificatori Nuova 4M (Massimiliano Parenti, Maurizio Muffi) anche con eventuale ruolo legacy resp_nuovo/resp_usato
 * - Referenti finanziamenti Nuova 4M (Silvia Bondi, Eleonora Bacarelli)
 */
export function isNuova4mOnlyProfile(
  profile?: { role?: SuiteRole | null; email?: string | null } | null
): boolean {
  if (!profile || isGlobalCrossCompanyProfile(profile)) return false;
  if (
    profile.role === 'direttore_amministrativo_nuova4m' ||
    profile.role === 'back_office_nuova4m' ||
    profile.role === 'resp_vendite_nuova4m' ||
    profile.role === 'resp_nuovo_nuova4m' ||
    profile.role === 'resp_usato_nuova4m'
  ) {
    return true;
  }
  return (
    isNuova4mCertifierEmail(profile.email) ||
    isFinancingNuova4mEvaluatorEmail(profile.email)
  );
}

/**
 * Ritorna true se l'utente è vincolato ESCLUSIVAMENTE a Palmucci S.p.A. / Palmucci S.r.l.:
 * - Ruoli dedicati Palmucci (back_office_palmucci, resp_vendite_palmucci, resp_nuovo, resp_usato se non email certificatore Nuova 4M)
 * - Certificatori Palmucci (Petroni, Meoni, Stefano Palmucci, Christian Mendola)
 * - Referente finanziamenti Palmucci (Enrico Gori)
 * NOTA: i venditori (venditore_palmucci, venditore_nuova4m, venditore*) NON sono MAI vincolati e possono vendere su tutte le aziende.
 */
export function isPalmucciOnlyProfile(
  profile?: { role?: SuiteRole | null; email?: string | null } | null
): boolean {
  if (!profile || isGlobalCrossCompanyProfile(profile) || isNuova4mOnlyProfile(profile)) {
    return false;
  }
  if (
    profile.role === 'back_office_palmucci' ||
    profile.role === 'resp_vendite_palmucci' ||
    profile.role === 'resp_veicoli_commerciali_palmucci' ||
    profile.role === 'resp_nuovo' ||
    profile.role === 'resp_usato'
  ) {
    return true;
  }
  return (
    isPalmucciTradeInCertifierEmail(profile.email) ||
    isRiepilogoPalmucciCertifierEmail(profile.email) ||
    isPalmucciCommercialCertifierEmail(profile.email) ||
    isFinancingPalmucciEvaluatorEmail(profile.email)
  );
}

/**
 * Restituisce il DealershipCompanyId bloccato per l'utente ('palmucci' | 'nuova-4m'),
 * oppure null per utenti cross-company o venditori liberi.
 */
export function getLockedDealershipCompanyId(
  profile?: { role?: SuiteRole | null; email?: string | null } | null
): DealershipCompanyId | null {
  if (isNuova4mOnlyProfile(profile)) return 'nuova-4m';
  if (isPalmucciOnlyProfile(profile)) return 'palmucci';
  return null;
}

/**
 * Restituisce l'elenco di TradeInCompany autorizzate per filtri/selettori aziendali.
 */
export function getScopedTradeInCompanies(
  profile?: { role?: SuiteRole | null; email?: string | null } | null
): TradeInCompany[] {
  if (isNuova4mOnlyProfile(profile)) return ['NUOVA 4M SRL'];
  if (isPalmucciOnlyProfile(profile)) return ['PALMUCCI SPA', 'PALMUCCI SRL'];
  return ['PALMUCCI SPA', 'NUOVA 4M SRL', 'PALMUCCI SRL'];
}

export const TRADE_IN_PURCHASE_TYPES: TradeInPurchaseType[] = ['Nuovo', 'Km Zero', 'Usato'];

export const TRADE_IN_VAT_REGIMES: TradeInVatRegime[] = [
  'IVA del Margine',
  'IVA 22%',
  'IVA Detr. 40%',
];

export const TRADE_IN_RESALE_CHANNELS: TradeInResaleChannel[] = ['Commerciante', 'Privato'];

export const TRADE_IN_WORKSHOP_TEST_THRESHOLD = 9500;

export const TRADE_IN_VAT_DECLARATION_META: Record<
  TradeInVatRegime,
  {
    boxLabel: string;
    declarationText: string;
  }
> = {
  'IVA del Margine': {
    boxLabel: 'CESSIONE IN REGIME DEL MARGINE (ART. 36 D.L. 41/1995 — PRIVATO / IVA INDETRAIBILE)',
    declarationText:
      "Il sottoscritto cedente dichiara di essere soggetto privato consumatore, oppure soggetto passivo IVA che all'atto dell'acquisto del veicolo non ha operato alcuna detrazione dell'imposta (art. 10 n. 27-quinquies D.P.R. 633/1972 / acquisto in regime del margine); la cessione in permuta rientra pertanto nel Regime Speciale dei Beni Usati (art. 36 D.L. 41/1995).",
  },
  'IVA 22%': {
    boxLabel: 'CESSIONE SOGGETTA AD IVA ORDINARIA AL 22% (IVA ESPOSTA 100%)',
    declarationText:
      "Il sottoscritto cedente dichiara di essere soggetto passivo IVA, di aver integralmente detratto l'IVA (100%) all'atto dell'acquisto del veicolo in permuta e di impegnarsi ad emettere regolare fattura di vendita con applicazione dell'IVA ordinaria al 22% sull'intero corrispettivo pattuito.",
  },
  'IVA Detr. 40%': {
    boxLabel: 'CESSIONE CON IVA PARZIALMENTE DETRATTA AL 40% (ART. 13 C. 5 D.P.R. 633/1972)',
    declarationText:
      "Il sottoscritto cedente dichiara di essere soggetto passivo IVA e di aver detratto l'imposta all'atto dell'acquisto del veicolo nella misura parziale del 40% (art. 19-bis1 D.P.R. 633/1972); la cessione sara pertanto fatturata con base imponibile pari al 40% del corrispettivo soggetta ad IVA 22% e residuo 60% escluso da IVA ex art. 13, comma 5, D.P.R. 633/1972.",
  },
};

export const TRADE_IN_DAMAGE_TYPES: Array<{
  value: TradeInDamageType;
  label: string;
  color: string;
  bgClass: string;
}> = [
  { value: 'Ammaccatura', label: 'Ammaccatura', color: '#D97706', bgClass: 'bg-amber-600' },
  { value: 'Graffio', label: 'Graffio', color: '#2563EB', bgClass: 'bg-blue-600' },
  { value: 'Danno', label: 'Danno Grave', color: '#B00014', bgClass: 'bg-[#B00014]' },
];

export const TRADE_IN_PHOTO_SLOTS: Array<{
  key: TradeInPhotoSlotKey;
  label: string;
  hint: string;
}> = [
  { key: 'frontale', label: 'Frontale', hint: 'Vista anteriore completa' },
  { key: 'retro', label: 'Posteriore', hint: 'Vista retro e paraurti' },
  { key: 'lato_sx', label: 'Fiancata SX', hint: 'Lato guidatore' },
  { key: 'lato_dx', label: 'Fiancata DX', hint: 'Lato passeggero' },
  { key: 'interni', label: 'Interni', hint: 'Sedili e abitacolo' },
  { key: 'targa', label: 'Targa', hint: 'Dettaglio targa leggibile' },
  { key: 'cruscotto', label: 'Cruscotto', hint: 'Plancia e comandi' },
  { key: 'chilometri', label: 'Chilometri', hint: 'Quadro strumenti acceso' },
  { key: 'libretto', label: 'Libretto (Fronte)', hint: 'Carta di circolazione — fronte' },
  { key: 'libretto_retro', label: 'Libretto (Retro)', hint: 'Carta di circolazione — retro' },
  { key: 'libretto_3', label: 'Libretto (Pag. 3)', hint: 'Eventuale pagina aggiuntiva' },
  { key: 'libretto_4', label: 'Libretto (Pag. 4)', hint: 'Eventuale pagina aggiuntiva' },
];

export const TRADE_IN_FUEL_OPTIONS: string[] = [
  'Benzina',
  'Diesel',
  'Mild Hybrid',
  'Full Hybrid',
  'Plug-in Hybrid',
  'Elettrica',
  'GPL',
  'Metano',
];

export const TRADE_IN_GEARBOX_OPTIONS: string[] = ['Manuale', 'Automatico'];

export const TRADE_IN_FUEL_GEARBOX_PRESETS: string[] = [
  'Benzina · Manuale',
  'Benzina · Automatico',
  'Diesel · Manuale',
  'Diesel · Automatico',
  'Mild Hybrid · Manuale',
  'Mild Hybrid · Automatico',
  'Full Hybrid · Automatico',
  'Plug-in Hybrid · Automatico',
  'Elettrica · Automatico',
  'GPL · Manuale',
  'Metano · Manuale',
];

