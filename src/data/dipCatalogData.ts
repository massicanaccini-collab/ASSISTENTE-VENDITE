import type { FinanziariaKey } from '../components/BrandLogos';
import type { DipPolicyCategory, DipProviderId } from '../types';

export interface DipPolicyItem {
  id: string;
  code: string;
  name: string;
  category: DipPolicyCategory;
  insurer: string;
  appliesTo: string;
  summary: string;
  coverages: string[];
  exclusionsAndDeductibles: string[];
  sellerNotes: string;
  officialUrl: string;
  officialUrlLabel: string;
}

export interface DipProviderConfig {
  id: DipProviderId;
  name: string;
  shortName: string;
  subtitle: string;
  logoKey: FinanziariaKey;
  accentHex: string;
  insurersSummary: string;
  description: string;
  portalUrl: string;
  portalLabel: string;
  trasparenzaUrl: string;
  trasparenzaLabel: string;
  policies: DipPolicyItem[];
}

export const ALL_DIP_PROVIDER_IDS: DipProviderId[] = [
  'inside_2_0',
  'stellantis_fs',
  'avvera',
  'deutsche_bank',
  'santander',
  'findomestic',
  'ca_autobank',
];

export const DIP_CATEGORY_META: Record<
  DipPolicyCategory,
  { label: string; shortLabel: string }
> = {
  CVT: {
    label: 'CVT · Furto, Incendio & Eventi',
    shortLabel: 'CVT / F&I',
  },
  CREDITO_PROTETTO: {
    label: 'Credito Protetto (CPI)',
    shortLabel: 'Credito Protetto',
  },
  KASKO_COLLISIONE: {
    label: 'Kasko, Collisione & Minikasko',
    shortLabel: 'Kasko / Collisione',
  },
  SERVIZI_ACCESSORI: {
    label: 'Servizi Accessori, GAP & Assistenza',
    shortLabel: 'Servizi & GAP',
  },
  SET_COMPLETO: {
    label: 'Set Informativo Completo / Pacchetto',
    shortLabel: 'Set Completo',
  },
};

export const DIP_PROVIDERS_CATALOG: DipProviderConfig[] = [
  // ==========================================================================
  // 1. INSIDE 2.0 (Bene Assicurazioni)
  // ==========================================================================
  {
    id: 'inside_2_0',
    name: 'INSIDE 2.0 · Bene Assicurazioni',
    shortName: 'INSIDE 2.0',
    subtitle: 'Programma Insidea · Polizze CVT, Kasko, GAP e Servizi Veicolo',
    logoKey: 'insidea',
    accentHex: '#0B1F42',
    insurersSummary: 'Bene Assicurazioni S.p.A. Società Benefit (gestione programma Insidea)',
    description:
      'Set Informativi e D.I.P. / D.I.P. Aggiuntivi Danni per tutte le coperture Inside 2.0 emesse tramite Preventivatore Insidea su veicoli Nuovi, Km Zero e Usati (anche abbinate a finanziamenti Deutsche Bank, Avvera, Findomestic, Santander o vendita contanti).',
    portalUrl: 'https://preventivatore.insidea.it/login',
    portalLabel: 'Preventivatore Insidea',
    trasparenzaUrl: 'https://www.bene.it/set-informativi',
    trasparenzaLabel: 'Set Informativi Bene Assicurazioni',
    policies: [
      {
        id: 'inside-fi-base',
        code: 'DIP-INS-01',
        name: 'Incendio, Furto e Rapina · Inside 2.0',
        category: 'CVT',
        insurer: 'Bene Assicurazioni S.p.A.',
        appliesTo: 'Nuovo · Km Zero · Usato (Pacchetti Bronze / Silver / Gold / Platinum)',
        summary:
          'Copertura base Corpi Veicoli Terrestri contro furto totale e parziale, rapina, incendio, esplosione e scoppio del veicolo assicurato.',
        coverages: [
          'Furto totale, tentato furto e furto parziale di parti e accessori stabilmente fissati',
          'Rapina e danni subiti dal veicolo durante la circolazione successiva al furto/rapina',
          'Incendio, esplosione, scoppio e azione del fulmine',
          'Valore a Nuovo (su veicoli nuovi/km0 secondo durata scelta in polizza: 12 / 24 / 36 mesi)',
        ],
        exclusionsAndDeductibles: [
          'Verificare sempre sul D.I.P. Aggiuntivo lo scoperto/franchigia furto (ridotto o azzerato presso rete convenzionata Gruppo Palmucci)',
          'Esclusi danni da dolo dell’assicurato o mancata consegna delle doppie chiavi in caso di furto totale',
          'Per furto parziale di batterie trazione/componenti elettronici verificare limiti di indennizzo sul Set Informativo',
        ],
        sellerNotes:
          'Consegnare sempre al cliente il D.I.P. Danni, D.I.P. Aggiuntivo e Condizioni di Assicurazione generati dal Preventivatore Insidea prima della sottoscrizione.',
        officialUrl: 'https://www.bene.it/set-informativi',
        officialUrlLabel: 'Set Informativi Bene.it',
      },
      {
        id: 'inside-eventi-cristalli',
        code: 'DIP-INS-02',
        name: 'Eventi Naturali, Socio-Politici, Atti Vandalici & Cristalli',
        category: 'CVT',
        insurer: 'Bene Assicurazioni S.p.A.',
        appliesTo: 'Nuovo · Km Zero · Usato (Pacchetti Silver / Gold / Platinum)',
        summary:
          'Garanzie accessorie CVT a protezione del veicolo contro eventi atmosferici (grandine, trombe d’aria, alluvioni), atti vandalici e rottura cristalli.',
        coverages: [
          'Eventi atmosferici/naturali: grandine, tempeste, uragani, inondazioni, frane, caduta neve/ghiaccio',
          'Eventi socio-politici: tumulti popolari, scioperi, sommosse, atti vandalici e dolosi di terzi',
          'Rottura accidentale parabrezza, lunotto posteriore e vetri laterali con riparazione o sostituzione',
          'Azzeramento o riduzione franchigia in caso di riparazione presso carrozzeria ufficiale concessionaria',
        ],
        exclusionsAndDeductibles: [
          'Esclusi i danni da semplice rigatura senza atto vandalico denunciato o normale usura',
          'Verificare massimale annuo cristalli e eventuale esclusione tetti panoramici se non espressamente inclusi',
          'Obbligo denuncia alle Autorità per atti vandalici/socio-politici',
        ],
        sellerNotes:
          'Evidenziare sempre al cliente il vantaggio riparazione presso la carrozzeria del Gruppo Palmucci per la gestione diretta e la riduzione/abbattimento franchigia.',
        officialUrl: 'https://www.bene.it/set-informativi',
        officialUrlLabel: 'Set Informativi Bene.it',
      },
      {
        id: 'inside-kasko-collisione',
        code: 'DIP-INS-03',
        name: 'Collisione (Minikasko) & Kasko Completa · Inside 2.0',
        category: 'KASKO_COLLISIONE',
        insurer: 'Bene Assicurazioni S.p.A.',
        appliesTo: 'Nuovo · Km Zero · Usato (Pacchetti Gold Collisione / Platinum Kasko)',
        summary:
          'Protezione danni diretti al veicolo in caso di collisione con altro veicolo identificato (Minikasko) oppure urto, ribaltamento e uscita di strada anche con colpa (Kasko completa).',
        coverages: [
          'Collisione (Minikasko): danni da scontro con altro veicolo a motore identificato (con CID o verbale)',
          'Kasko Completa: danni da urto contro ostacoli fissi/mobili, ribaltamento, uscita di strada durante la circolazione',
          'Ripristino presso rete ufficiale con ricambi originali e gestione sinistro agevolata',
          'Integrabile con Urto Animali Selvatici e Veicoli non assicurati secondo modulo sottoscritto',
        ],
        exclusionsAndDeductibles: [
          'Esclusa guida in stato di ebbrezza/stupefacenti o da parte di conducente non abilitato',
          'Nella formula Collisione il veicolo controparte deve essere obbligatoriamente identificato',
          'Controllare sempre massimale di indennizzo e franchigia/scoperto su preventivo Insidea',
        ],
        sellerNotes:
          'Nei listini Palmucci la Collisione è il cuore del livello Gold Insidea, mentre la Kasko completa caratterizza il pacchetto Platinum Insidea.',
        officialUrl: 'https://www.bene.it/set-informativi',
        officialUrlLabel: 'Set Informativi Bene.it',
      },
      {
        id: 'inside-gap-valore',
        code: 'DIP-INS-04',
        name: 'Valore a Nuovo / GAP & Protezione Franchigie',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Bene Assicurazioni S.p.A.',
        appliesTo: 'Nuovo · Km Zero · Usato Finanziato',
        summary:
          'Integrazione economica in caso di danno totale o furto totale per colmare la differenza tra valore commerciale e prezzo di acquisto/fattura o debito residuo.',
        coverages: [
          'Integrazione Valore a Nuovo / Valore di Acquisto in fattura fino alla durata contrattuale prevista',
          'Rimborso spese immatricolazione / passaggio di proprietà su riacquisto presso concessionaria',
          'Spese di parcheggio, traino, duplicato chiavi e rifacimento documenti di circolazione',
          'Eventuale copertura perdita chiavi, danni tappezzeria e rimborso bollo non goduto',
        ],
        exclusionsAndDeductibles: [
          'Operante solo in presenza di danno totale o furto totale indennizzato dalla garanzia principale',
          'Richiede riacquisto del veicolo sostitutivo secondo i termini indicati nel Set Informativo per le estensioni dealer',
        ],
        sellerNotes:
          'Fondamentale da illustrare su finanziamenti con maxirata o durate 48–84 mesi per proteggere il cliente dal deprezzamento.',
        officialUrl: 'https://www.bene.it/set-informativi',
        officialUrlLabel: 'Set Informativi Bene.it',
      },
      {
        id: 'inside-assistenza-infortuni-tutela',
        code: 'DIP-INS-05',
        name: 'Assistenza Stradale, Auto Sostitutiva, Infortuni Conducente & Tutela Legale',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Bene Assicurazioni S.p.A. / Partner Assistenza Insidea',
        appliesTo: 'Tutti i Pacchetti Inside 2.0',
        summary:
          'Servizi di mobilità H24, veicolo sostitutivo in caso di guasto/furto/sinistro, tutela infortuni del conducente e assistenza legale circolazione.',
        coverages: [
          'Soccorso stradale H24 Italia/Europa, traino fino alla concessionaria/officina convenzionata',
          'Auto sostitutiva in caso di fermo per guasto, sinistro o furto (giorni secondo pacchetto)',
          'Infortuni del conducente (morte e invalidità permanente con eventuale rimborso spese mediche)',
          'Tutela legale per controversie connesse alla circolazione stradale e difesa penale',
          'Dispositivi telematici / antifurto satellitare (ove previsti dal pacchetto Inside 2.0)',
        ],
        exclusionsAndDeductibles: [
          'Per l’assistenza stradale è obbligatorio chiamare preventivamente la Centrale Operativa',
          'Verificare la franchigia invalidità permanente (es. 3%–5%) nella sezione Infortuni Conducente',
        ],
        sellerNotes:
          'Ricordare al cliente il numero verde di centrale operativa riportato sul certificato Insidea consegnato alla consegna vettura.',
        officialUrl: 'https://www.bene.it/set-informativi',
        officialUrlLabel: 'Set Informativi Bene.it',
      },
    ],
  },

  // ==========================================================================
  // 2. STELLANTIS F.S. (Unipol Top, Plus, Easy + Servizi Collegati)
  // ==========================================================================
  {
    id: 'stellantis_fs',
    name: 'STELLANTIS F.S. · Unipol & Servizi',
    shortName: 'Stellantis F.S.',
    subtitle: 'Unipol Top, Plus, Easy, Comfort · CPI · Identicar · Manutenzione & Garanzia',
    logoKey: 'stellantis',
    accentHex: '#233A7E',
    insurersSummary: 'Unipol Assicurazioni S.p.A. · AXA/CACI (CPI) · Identicar · Stellantis Services',
    description:
      'Tutte le D.I.P. assicurative dei pacchetti Unipol abbinati ai finanziamenti Stellantis Financial Services (Easy, Plus, Top e soluzioni Usato) insieme a tutti i servizi assicurativi e di mobilità collegati al contratto di finanziamento.',
    portalUrl: 'https://it-dealer-finance.stellantis.com/',
    portalLabel: 'Stellantis Dealer Finance',
    trasparenzaUrl: 'https://www.stellantis-financial-services.it/trasparenza',
    trasparenzaLabel: 'Trasparenza Stellantis F.S.',
    policies: [
      {
        id: 'sfs-unipol-easy',
        code: 'DIP-SFS-EASY',
        name: 'Unipol EASY · Incendio, Furto e Servizi Base',
        category: 'CVT',
        insurer: 'Unipol Assicurazioni S.p.A.',
        appliesTo: 'Finanziamenti Stellantis F.S. (Nuovo · Km Zero · Usato)',
        summary:
          'Formula d’ingresso CVT Stellantis Financial Services con copertura Furto & Incendio e servizi essenziali di ripristino.',
        coverages: [
          'Furto totale e parziale, rapina e danni da tentato furto',
          'Incendio, esplosione, scoppio e fulmine',
          'Valore a Nuovo fino a 12/24 mesi (secondo durata e condizioni campagna Stellantis F.S.)',
          'Rimborso spese accessorie (immatricolazione, duplicato documenti, chiavi secondo D.I.P.)',
        ],
        exclusionsAndDeductibles: [
          'NON include Eventi Naturali, Atti Vandalici, Cristalli né Collisione/Kasko',
          'Franchigia/scoperto ridotto o azzerato in caso di riparazione o riacquisto presso rete ufficiale Stellantis',
          'Esclusi danni da dolo, guerre, o furto agevolato da chiavi lasciate incustodite a bordo',
        ],
        sellerNotes:
          'Indicata per clienti che richiedono la sola protezione Furto/Incendio base abbinata al finanziamento Stellantis F.S.',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Stellantis F.S.',
      },
      {
        id: 'sfs-unipol-plus',
        code: 'DIP-SFS-PLUS',
        name: 'Unipol PLUS · Furto/Incendio + Eventi, Vandalici & Cristalli',
        category: 'CVT',
        insurer: 'Unipol Assicurazioni S.p.A.',
        appliesTo: 'Finanziamenti Stellantis F.S. (Pacchetto Silver / Gold Base)',
        summary:
          'Formula intermedia completa di Incendio & Furto, Eventi Naturali/Atmosferici, Eventi Socio-Politici, Atti Vandalici e Cristalli.',
        coverages: [
          'Tutte le garanzie della formula Unipol EASY (Furto totale/parziale, Rapina, Incendio)',
          'Eventi Naturali / Atmosferici: grandine, tempeste, trombe d’aria, alluvioni, frane, valanghe',
          'Eventi Socio-Politici e Atti Vandalici',
          'Rottura Cristalli (parabrezza, lunotto, vetri laterali) con gestione diretta presso rete autorizzata',
          'Urto contro animali selvatici e garanzie accessorie (verificare dettaglio edizione D.I.P.)',
        ],
        exclusionsAndDeductibles: [
          'NON comprende la Kasko / Collisione con colpa (disponibile in Unipol TOP)',
          'Scoperti e minimi di franchigia si applicano per sinistro; riduzioni dedicate presso carrozzeria ufficiale concessionaria',
          'Verificare massimale annuo Cristalli e limiti per singolo evento naturale',
        ],
        sellerNotes:
          'È la combinazione più richiesta nei piani finanziari Stellantis: verificare sempre l’edizione del D.I.P. scaricata dal portale Dealer Finance.',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Stellantis F.S.',
      },
      {
        id: 'sfs-unipol-top',
        code: 'DIP-SFS-TOP',
        name: 'Unipol TOP · Protezione Totale con Collisione / Kasko',
        category: 'KASKO_COLLISIONE',
        insurer: 'Unipol Assicurazioni S.p.A.',
        appliesTo: 'Finanziamenti Stellantis F.S. (Pacchetti Gold Collisione / Platinum Kasko)',
        summary:
          'Formula top di gamma Stellantis F.S. / Unipol: include tutte le garanzie Easy e Plus con aggiunta di Collisione con veicolo identificato o Kasko Completa e massime protezioni accessorie.',
        coverages: [
          'Tutte le garanzie Unipol EASY + Unipol PLUS (F&I, Eventi Naturali, Socio-Politici, Vandalici, Cristalli)',
          'Collisione con altro veicolo identificato (Minikasko) oppure Kasko Completa (urto, ribaltamento, uscita di strada)',
          'Estensione Valore a Nuovo e rimborso spese accessorie (immatricolazione, chiavi, traino, parcheggio)',
          'Tutela urto con veicoli non assicurati e urto animali selvatici (secondo fascicolo attivo)',
          'Vantaggio esclusivo azzeramento/riduzione franchigie presso officine e carrozzerie ufficiali Gruppo Palmucci',
        ],
        exclusionsAndDeductibles: [
          'Verificare attentamente se il preventivo selezionato su Dealer Finance include Collisione (veicolo identificato) o Kasko Totale',
          'Esclusa guida in stato di ebbrezza, sotto effetto di stupefacenti o partecipazione a gare/competizioni',
          'Rispettare i termini di denuncia sinistro e utilizzare rete ufficiale per i benefici su franchigia',
        ],
        sellerNotes:
          'Corrisponde ai pacchetti Top / Platinum dei listini mensili Stellantis F.S. Consegnare al cliente D.I.P. Danni + D.I.P. Aggiuntivo Unipol.',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Stellantis F.S.',
      },
      {
        id: 'sfs-cpi',
        code: 'DIP-SFS-CPI',
        name: 'Protezione del Credito (CPI) · Stellantis F.S.',
        category: 'CREDITO_PROTETTO',
        insurer: 'Compagnie Partner Vita & Danni Stellantis F.S. (es. CACI / AXA / Unipol)',
        appliesTo: 'Tutti i finanziamenti Stellantis F.S. (Lineare · Valore VGF · Flex)',
        summary:
          'Polizza facoltativa a protezione del rimborso del finanziamento in caso di eventi imprevisti che incidono sulla capacità di reddito del contraente.',
        coverages: [
          'Decesso da malattia o infortunio (estinzione del debito residuo alla data dell’evento)',
          'Invalidità Totale Permanente (ITP) da infortunio o malattia',
          'Inabilità Temporanea Totale (ITT) al lavoro per lavoratori autonomi / dipendenti (copertura rate mensili)',
          'Perdita Involontaria di Impiego (PII) per dipendenti privati a tempo indeterminato e Ricovero Ospedaliero per non lavoratori/pensionati',
        ],
        exclusionsAndDeductibles: [
          'Polizza sempre FACOLTATIVA: il cliente ha diritto di recesso entro 60 giorni dalla decorrenza',
          'Verificare limiti di età alla sottoscrizione e alla scadenza del finanziamento',
          'Sono presenti periodi di carenza (es. 60–90 gg per malattia/perdita impiego) e franchigie temporali (es. 30–60 gg)',
          'Escluse malattie preesistenti non dichiarate o diagnosticate prima dell’adesione',
        ],
        sellerNotes:
          'Consegnare SEMPRE il D.I.P. Vita, il D.I.P. Danni e il D.I.P. Aggiuntivo CPI prima della firma del finanziamento e verificare la coerenza lavorativa del cliente (dipendente vs autonomo vs pensionato).',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Trasparenza CPI Stellantis F.S.',
      },
      {
        id: 'sfs-identicar',
        code: 'DIP-SFS-ID',
        name: 'Identicar · Marchiatura Vetri, Antifurto & Servizi Sicurezza',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Identicar S.r.l. / Partner Assicurativi Convenzionati',
        appliesTo: 'Nuovo · Km Zero · Usato Stellantis F.S.',
        summary:
          'Sistema di identificazione indelebile vetri (Code/I.Car) con registrazione banca dati europea e pacchetti assicurativi/assistenza accessori (es. I.Car Code, Zero Pensieri, Mobility).',
        coverages: [
          'Marchiatura indelebile dei cristalli con codice identificativo e registrazione banca dati antifurto',
          'Rimborso franchigia / scoperto furto o ripristino in caso di furto totale o parziale (secondo formula)',
          'Servizi di mobilità, auto sostitutiva, rimborso spese duplicato chiavi/documenti e assistenza dedicata',
          'Integrazione valore in caso di riacquisto presso la concessionaria di origine (se previsto dal certificato)',
        ],
        exclusionsAndDeductibles: [
          'Attivazione valida solo previa esecuzione effettiva della marchiatura vetri e attivazione certificato prima della consegna',
          'Verificare durata del servizio (12 / 24 / 36 / 48 mesi) e massimali rimborso sul modulo Identicar',
        ],
        sellerNotes:
          'Inserito frequentemente nei pacchetti Stellantis F.S.: verificare sul preventivo Dealer Finance se è incluso Identicar base o esteso.',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Servizi Collegati Stellantis F.S.',
      },
      {
        id: 'sfs-servizi-manutenzione-gap',
        code: 'DIP-SFS-SRV',
        name: 'Servizi Collegati Stellantis F.S. · GAP, Estensione Garanzia & Manutenzione',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Stellantis Services (FlexCare) · Unipol · Partner Mobilità',
        appliesTo: 'Finanziamenti e Leasing Stellantis F.S.',
        summary:
          'Insieme dei servizi finanziabili nel contratto Stellantis F.S.: copertura GAP/Valore a Nuovo, Estensione Garanzia (Extended Care), Manutenzione Programmata (Service Care), Pneumatici e Assistenza Stradale.',
        coverages: [
          'GAP / Valore a Nuovo: copertura differenza tra valore residuo/commerciale e prezzo di fattura in caso di perdita totale',
          'Estensione Garanzia Meccanica / Elettrica (FlexCare Extended Care) fino a 5/6 anni secondo chilometraggio',
          'Manutenzione Programmata (Service Care / Service Care Plus): tagliandi ordinari e parti soggette ad usura presso rete ufficiale',
          'Assistenza Stradale H24 e Vettura Sostitutiva, Protezione Pneumatici / Cerchi e Infortuni Conducente',
        ],
        exclusionsAndDeductibles: [
          'I contratti di manutenzione ed estensione garanzia decadono se non vengono rispettati gli intervalli di tagliando previsti dal Costruttore',
          'Verificare sempre il chilometraggio massimo del piano FlexCare scelto in sede di contratto',
        ],
        sellerNotes:
          'Ottimo strumento di fidelizzazione sulle formule Valore (VGF) 36/48 mesi per garantire la conformità del piano tagliandi al momento del riacquisto.',
        officialUrl: 'https://www.stellantis-financial-services.it/trasparenza',
        officialUrlLabel: 'Documenti Servizi Stellantis F.S.',
      },
    ],
  },

  // ==========================================================================
  // 3. AVVERA (Gruppo Credem)
  // ==========================================================================
  {
    id: 'avvera',
    name: 'AVVERA · Gruppo Credem',
    shortName: 'AVVERA',
    subtitle: 'Polizze su Finanziamenti Finalizzati Auto: CVT, Credito Protetto, GAP e Servizi',
    logoKey: 'avvera',
    accentHex: '#006847',
    insurersSummary: 'Credemvita S.p.A. · Credemassicurazioni S.p.A. · Zurich Insurance / Partner CVT',
    description:
      'Set Informativi e D.I.P. di tutte le coperture assicurative distribuite sui finanziamenti finalizzati auto Avvera (Gruppo Credem): Credito Protetto / Prestito Protetto, polizze CVT Auto (Incendio, Furto, Eventi, Cristalli, Collisione/Kasko) e servizi accessori.',
    portalUrl: 'https://crea.avverafinanziamenti.it/sales-network-fe/dashboard',
    portalLabel: 'Portale Crea Avvera',
    trasparenzaUrl: 'https://www.avverafinanziamenti.it/trasparenza',
    trasparenzaLabel: 'Trasparenza Avvera',
    policies: [
      {
        id: 'avvera-cpi',
        code: 'DIP-AVV-CPI',
        name: 'Credito Protetto / Prestito Protetto · Avvera (CPI)',
        category: 'CREDITO_PROTETTO',
        insurer: 'Credemvita S.p.A. & Credemassicurazioni S.p.A.',
        appliesTo: 'Tutti i Finanziamenti Finalizzati Auto Avvera',
        summary:
          'Copertura assicurativa collettiva facoltativa abbinata ai prestiti finalizzati Avvera a tutela del rimborso del finanziamento per eventi Vita e Danni.',
        coverages: [
          'Ramo Vita (Credemvita): Decesso da qualsiasi causa con liquidazione del capitale residuo assicurato',
          'Invalidità Permanente Totale (IPT) da infortunio o malattia',
          'Inabilità Temporanea Totale al lavoro (ITT) per lavoratori autonomi e dipendenti',
          'Perdita Involontaria di Impiego (PII) per dipendenti del settore privato e Ricovero Ospedaliero per non lavoratori',
        ],
        exclusionsAndDeductibles: [
          'Adesione facoltativa non vincolante per la concessione del prestito; recesso esercitabile entro 60 giorni',
          'Applicazione periodi di carenza e franchigie temporali per ITT, PII e ricovero come da D.I.P. Aggiuntivo',
          'Escluse patologie preesistenti e limiti anagrafici all’ingresso/scadenza piano di ammortamento',
        ],
        sellerNotes:
          'Stampare dal portale Crea Avvera il Modulo di Adesione e il Set Informativo Credemvita/Credemassicurazioni aggiornato prima della firma digitale.',
        officialUrl: 'https://www.avverafinanziamenti.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Avvera',
      },
      {
        id: 'avvera-cvt',
        code: 'DIP-AVV-CVT',
        name: 'Polizza CVT Auto Avvera · Incendio, Furto, Eventi e Cristalli',
        category: 'CVT',
        insurer: 'Zurich Insurance / Compagnie Partner Convenzionate Avvera',
        appliesTo: 'Finanziamenti Finalizzati Auto Nuove, Km Zero e Usate Avvera',
        summary:
          'Copertura Corpi Veicoli Terrestri finanziabile nella rata Avvera a protezione del valore del veicolo per tutta la durata scelta (24 / 36 / 48 / 60 mesi).',
        coverages: [
          'Furto totale, furto parziale e rapina',
          'Incendio, esplosione, scoppio e azione del fulmine',
          'Eventi naturali/atmosferici (grandine, inondazioni, frane, trombe d’aria) e Eventi socio-politici / Atti vandalici',
          'Rottura cristalli e garanzie accessorie (spese immatricolazione, rifacimento chiavi, traino)',
        ],
        exclusionsAndDeductibles: [
          'Verificare tabella franchigie e scoperti differenziati tra rete convenzionata e carrozzerie generiche',
          'Controllare durata Valore a Nuovo e criteri di indennizzo su veicoli usati (valore commerciale / fattura)',
        ],
        sellerNotes:
          'Nel Gruppo Palmucci verificare se sulla pratica Avvera viene abbinata la CVT interna Avvera oppure la polizza Inside 2.0 (Bene Assicurazioni) e consegnare il corrispondente D.I.P.',
        officialUrl: 'https://www.avverafinanziamenti.it/trasparenza',
        officialUrlLabel: 'Set Informativi Avvera',
      },
      {
        id: 'avvera-kasko',
        code: 'DIP-AVV-KSK',
        name: 'Collisione (Minikasko) & Kasko Completa · Avvera',
        category: 'KASKO_COLLISIONE',
        insurer: 'Compagnie Partner Auto Avvera',
        appliesTo: 'Finanziamenti Auto Nuove & Usate di Fascia Alta',
        summary:
          'Estensione danni da circolazione abbinabile alla CVT Avvera per coprire collisioni con veicoli identificati o danni accidentali completi.',
        coverages: [
          'Collisione con altro veicolo a motore identificato (Minikasko)',
          'Kasko completa: urto, ribaltamento, uscita di strada anche con responsabilità del conducente',
          'Integrazione con urto animali selvatici e danni da veicoli non assicurati (secondo pacchetto)',
        ],
        exclusionsAndDeductibles: [
          'Esclusa guida in stato di ebbrezza/stupefacenti o conducente privo di patente valida',
          'Applicazione scoperto percentuale e minimo di franchigia indicati nel D.I.P. Aggiuntivo Danni',
        ],
        sellerNotes:
          'Verificare sempre l’importo del massimale e la durata (spesso 12/24/36 mesi rispetto alla durata del finanziamento).',
        officialUrl: 'https://www.avverafinanziamenti.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Avvera',
      },
      {
        id: 'avvera-gap-assistenza',
        code: 'DIP-AVV-SRV',
        name: 'GAP, Assistenza Stradale & Infortuni Conducente · Avvera',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Credemassicurazioni S.p.A. / Partner Assistenza',
        appliesTo: 'Finanziamenti Finalizzati Auto Avvera',
        summary:
          'Garanzie complementari per proteggere il capitale investito in caso di perdita totale del veicolo e tutelare il conducente durante la circolazione.',
        coverages: [
          'GAP (Guaranteed Asset Protection): indennizzo integrativo in caso di furto totale o danno totale',
          'Assistenza Stradale H24 con traino e auto sostitutiva in caso di guasto o sinistro',
          'Infortuni del Conducente (morte e invalidità permanente) e Tutela Legale circolazione',
        ],
        exclusionsAndDeductibles: [
          'Consultare massimali per singolo sinistro e giorni massimi di auto sostitutiva sul D.I.P.',
          'GAP operante solo previa liquidazione di danno totale o furto totale da parte della copertura principale',
        ],
        sellerNotes:
          'Tutte le condizioni precontrattuali vengono allegate automaticamente nel plico SECCI / D.I.P. emesso su Crea Avvera.',
        officialUrl: 'https://www.avverafinanziamenti.it/trasparenza',
        officialUrlLabel: 'Documentazione Precontrattuale Avvera',
      },
    ],
  },

  // ==========================================================================
  // 4. DEUTSCHE BANK (db easy)
  // ==========================================================================
  {
    id: 'deutsche_bank',
    name: 'DEUTSCHE BANK · db easy',
    shortName: 'Deutsche Bank',
    subtitle: 'Polizze sui Finanziamenti Finalizzati Auto db easy: CPI, CVT e Servizi',
    logoKey: 'deutsche-bank',
    accentHex: '#0018A8',
    insurersSummary: 'Zurich / Cardif / Amissima / Partner Assicurativi Deutsche Bank S.p.A.',
    description:
      'D.I.P. e Set Informativi delle coperture assicurative facoltative abbinate ai finanziamenti finalizzati auto Deutsche Bank (divisione db easy): Protezione del Credito (CPI), polizze CVT Auto e coperture accessorie conducente/assistenza.',
    portalUrl: 'https://dbeasy.it',
    portalLabel: 'Portale db easy',
    trasparenzaUrl: 'https://www.dbeasy.it/trasparenza',
    trasparenzaLabel: 'Trasparenza Deutsche Bank db easy',
    policies: [
      {
        id: 'db-cpi',
        code: 'DIP-DB-CPI',
        name: 'Protezione del Credito (CPI) · db easy Finanziamenti Finalizzati',
        category: 'CREDITO_PROTETTO',
        insurer: 'Compagnie Partner Vita & Danni Deutsche Bank (db easy)',
        appliesTo: 'Tutti i Finanziamenti Finalizzati Auto Deutsche Bank',
        summary:
          'Copertura facoltativa sul prestito finalizzato che tutela il cliente e gli eredi in caso di decesso, invalidità permanente, inabilità temporanea o perdita di impiego.',
        coverages: [
          'Decesso da infortunio o malattia: rimborso del debito residuo del finanziamento',
          'Invalidità Totale Permanente (ITP) pari o superiore alla soglia prevista dal Set Informativo',
          'Inabilità Temporanea Totale al lavoro (ITT) con pagamento delle rate mensili in scadenza',
          'Perdita Involontaria di Impiego (PII) per dipendenti privati o Ricovero Ospedaliero per non lavoratori/pensionati',
        ],
        exclusionsAndDeductibles: [
          'Facoltativa e non necessaria per ottenere il finanziamento; diritto di recesso entro 60 giorni',
          'Verificare periodi di carenza (es. 60/90 gg), franchigie e numero massimo di rate indennizzabili per singolo sinistro',
          'Escluse patologie preesistenti e limiti massimi di età alla scadenza del contratto',
        ],
        sellerNotes:
          'Consegnare sempre al cliente il Fascicolo Precontrattuale CPI (D.I.P. Vita, D.I.P. Danni e D.I.P. Aggiuntivo) insieme al SECCI db easy.',
        officialUrl: 'https://www.dbeasy.it/trasparenza',
        officialUrlLabel: 'Trasparenza db easy',
      },
      {
        id: 'db-cvt',
        code: 'DIP-DB-CVT',
        name: 'CVT Auto db easy · Furto, Incendio, Eventi Naturali & Cristalli',
        category: 'CVT',
        insurer: 'Compagnie Partner Auto Convenzionate Deutsche Bank',
        appliesTo: 'Finanziamenti Auto Nuove, Km Zero e Usate db easy',
        summary:
          'Copertura Corpi Veicoli Terrestri abbinabile al prestito finalizzato auto per proteggere la vettura contro furto, incendio, eventi atmosferici, vandalici e rottura vetri.',
        coverages: [
          'Furto totale, furto parziale e rapina',
          'Incendio, esplosione, scoppio e fulmine',
          'Eventi atmosferici/naturali (grandine, trombe d’aria, alluvioni) e Eventi socio-politici / Atti vandalici',
          'Cristalli e coperture complementari (spese immatricolazione, duplicato chiavi, traino)',
        ],
        exclusionsAndDeductibles: [
          'Verificare franchigie/scoperti in base alla provincia di residenza e all’utilizzo di carrozzeria convenzionata',
          'Controllare se il cliente ha scelto CVT interna Deutsche Bank oppure pacchetto Inside 2.0 (Bene Assicurazioni)',
        ],
        sellerNotes:
          'Molte pratiche Deutsche Bank in Palmucci utilizzano i pacchetti Insidea (Inside 2.0): verifica sempre quale polizza è finanziata nel preventivo e consegna il D.I.P. corretto.',
        officialUrl: 'https://www.dbeasy.it/trasparenza',
        officialUrlLabel: 'Documenti Assicurativi db easy',
      },
      {
        id: 'db-kasko-collisione',
        code: 'DIP-DB-KSK',
        name: 'Collisione (Minikasko) & Kasko · db easy Auto',
        category: 'KASKO_COLLISIONE',
        insurer: 'Compagnie Partner Auto Deutsche Bank',
        appliesTo: 'Finanziamenti Auto Nuove & Usate db easy',
        summary:
          'Estensione danni diretti al veicolo in caso di collisione con altro veicolo identificato o urto accidentale durante la circolazione.',
        coverages: [
          'Danni materiali diretti da collisione con altro veicolo a motore identificato (Minikasko)',
          'Kasko completa (ove selezionata): urto, ribaltamento, uscita di strada con responsabilità del conducente',
          'Eventuale copertura urto con animali selvatici',
        ],
        exclusionsAndDeductibles: [
          'Applicazione scoperto/franchigia minima e massimale di indennizzo secondo scheda di polizza',
          'Esclusi danni causati da conducente non abilitato o in stato di ebbrezza/stupefacenti',
        ],
        sellerNotes:
          'Verificare sul preventivo db easy la durata effettiva della garanzia Collisione/Kasko rispetto alla durata del piano finanziario.',
        officialUrl: 'https://www.dbeasy.it/trasparenza',
        officialUrlLabel: 'Trasparenza db easy',
      },
      {
        id: 'db-tutela-assistenza',
        code: 'DIP-DB-SRV',
        name: 'Tutela Conducente, GAP & Assistenza Stradale · db easy',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Compagnie Partner Servizi & Assistenza Deutsche Bank',
        appliesTo: 'Finanziamenti Finalizzati Auto db easy',
        summary:
          'Servizi assicurativi integrativi di protezione persona e mobilità collegati al finanziamento auto Deutsche Bank.',
        coverages: [
          'Infortuni del Conducente (morte, invalidità permanente e rimborso spese sanitarie da sinistro)',
          'Assistenza Stradale H24, soccorso meccanico e auto sostitutiva',
          'GAP / Valore a Nuovo integrativo in caso di perdita totale del veicolo',
        ],
        exclusionsAndDeductibles: [
          'Verificare massimali, franchigie di invalidità permanente e durata dell’assistenza sul D.I.P. dedicato',
        ],
        sellerNotes:
          'Scaricare sempre la versione vigente del Set Informativo dal portale db easy o dalla sezione Trasparenza prima della firma.',
        officialUrl: 'https://www.dbeasy.it/trasparenza',
        officialUrlLabel: 'Trasparenza db easy',
      },
    ],
  },

  // ==========================================================================
  // 5. SANTANDER (Santander Consumer Bank)
  // ==========================================================================
  {
    id: 'santander',
    name: 'SANTANDER · Consumer Bank',
    shortName: 'Santander',
    subtitle: 'Polizze Auto Finanziamenti Finalizzati: Credito Protetto, CVT, Kasko & Assistenza',
    logoKey: 'santander',
    accentHex: '#EC0000',
    insurersSummary: 'CNP Santander Insurance · Nobis · Zurich · Europ Assistance',
    description:
      'Tutti i D.I.P. e Set Informativi delle polizze abbinate ai finanziamenti finalizzati auto Santander Consumer Bank: Credito Protetto (CPI CNP Santander / Nobis), CVT Auto (Furto & Incendio, Eventi, Cristalli, Kasko/Collisione) e pacchetti Assistenza/GAP.',
    portalUrl: 'https://www.santanderconsumer.it',
    portalLabel: 'Portale Santander Consumer',
    trasparenzaUrl: 'https://www.santanderconsumer.it/trasparenza',
    trasparenzaLabel: 'Trasparenza & Set Informativi Santander',
    policies: [
      {
        id: 'santander-cpi',
        code: 'DIP-SAN-CPI',
        name: 'Credito Protetto / Credit Life · Santander Consumer Bank (CPI)',
        category: 'CREDITO_PROTETTO',
        insurer: 'CNP Santander Insurance Life & Europe / Nobis Compagnia di Assicurazioni',
        appliesTo: 'Tutti i Finanziamenti Finalizzati Auto Santander',
        summary:
          'Polizza collettiva facoltativa a protezione del finanziamento auto Santander in caso di decesso, invalidità permanente, inabilità temporanea, perdita di impiego o ricovero.',
        coverages: [
          'Decesso da malattia o infortunio: liquidazione del capitale residuo assicurato',
          'Invalidità Permanente Totale (IPT) da infortunio o malattia',
          'Inabilità Temporanea Totale (ITT) con rimborso rate mensili fino ai limiti contrattuali',
          'Perdita Involontaria d’Impiego (PII) per dipendenti privati e Ricovero Ospedaliero per lavoratori non dipendenti / non lavoratori',
        ],
        exclusionsAndDeductibles: [
          'Copertura facoltativa: diritto di recesso esercitabile entro 60 giorni dalla decorrenza',
          'Carenze (tipicamente 60–90 gg) e franchigie temporali per ITT, PII e ricovero come da D.I.P. Aggiuntivo',
          'Escluse malattie preesistenti e vincoli anagrafici all’adesione e a scadenza',
        ],
        sellerNotes:
          'Controllare sempre se il prodotto selezionato nel preventivo Santander è CNP Santander oppure Nobis e consegnare il corrispondente Set Informativo prima della firma.',
        officialUrl: 'https://www.santanderconsumer.it/trasparenza',
        officialUrlLabel: 'Trasparenza Santander',
      },
      {
        id: 'santander-cvt',
        code: 'DIP-SAN-CVT',
        name: 'CVT Auto Santander · Incendio, Furto, Eventi & Cristalli',
        category: 'CVT',
        insurer: 'Zurich Insurance / Compagnie Partner Auto Santander',
        appliesTo: 'Finanziamenti Auto Nuove, Km Zero e Usate Santander',
        summary:
          'Polizza Corpi Veicoli Terrestri pluriennale abbinata al finanziamento Santander con moduli modulabili (Base F&I, Eventi Naturali, Socio-Politici, Atti Vandalici, Cristalli).',
        coverages: [
          'Furto totale, furto parziale e rapina',
          'Incendio, esplosione, scoppio e fulmine',
          'Eventi atmosferici/naturali (grandine, alluvioni, tempeste, frane) ed Eventi socio-politici / Atti vandalici',
          'Rottura cristalli (parabrezza, lunotto, vetri laterali) e copertura urto animali selvatici',
          'Valore a Nuovo (su auto nuove/km0 fino a 24/36 mesi secondo formula)',
        ],
        exclusionsAndDeductibles: [
          'Franchigie e scoperti ridotti o azzerati presso carrozzerie/officine convenzionate della rete dealer',
          'Verificare limiti di indennizzo per furto parziale e cristalli sul D.I.P. Aggiuntivo',
        ],
        sellerNotes:
          'Illustrare sempre la differenza tra valore a nuovo e valore commerciale dopo i primi 24 mesi e consegnare D.I.P. + Condizioni prima dell’emissione.',
        officialUrl: 'https://www.santanderconsumer.it/trasparenza',
        officialUrlLabel: 'Set Informativi Santander',
      },
      {
        id: 'santander-kasko',
        code: 'DIP-SAN-KSK',
        name: 'Collisione (Minikasko) & Kasko Completa · Santander',
        category: 'KASKO_COLLISIONE',
        insurer: 'Zurich Insurance / Partner Auto Santander',
        appliesTo: 'Finanziamenti Auto Nuove & Usate Santander',
        summary:
          'Garanzie danni da circolazione abbinabili alla CVT Santander per proteggere il veicolo da collisione con terzi identificati o kasko totale.',
        coverages: [
          'Collisione con altro veicolo a motore identificato (Minikasko)',
          'Kasko completa: urto, ribaltamento e uscita di strada anche con colpa',
          'Copertura danni da collisione con veicoli non assicurati (secondo pacchetto scelto)',
        ],
        exclusionsAndDeductibles: [
          'Verificare scoperto % e minimo di franchigia applicabile in caso di sinistro',
          'Esclusa guida in stato di ebbrezza/stupefacenti o conducente privo di patente valida',
        ],
        sellerNotes:
          'Verifica sempre durata e massimale della garanzia Collisione/Kasko sul prospetto di preventivo Santander.',
        officialUrl: 'https://www.santanderconsumer.it/trasparenza',
        officialUrlLabel: 'Trasparenza Santander',
      },
      {
        id: 'santander-assistenza-gap',
        code: 'DIP-SAN-SRV',
        name: 'Assistenza Stradale, Auto Sostitutiva, GAP & Protezione Franchigia',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Europ Assistance / Nobis / Partner Servizi Santander',
        appliesTo: 'Finanziamenti Auto Santander Consumer Bank',
        summary:
          'Servizi di assistenza stradale, veicolo sostitutivo, GAP / protezione valore e rimborso franchigie abbinabili ai finanziamenti Santander.',
        coverages: [
          'Assistenza Stradale H24 Italia/Europa e traino presso officina autorizzata',
          'Auto sostitutiva per guasto, sinistro o furto secondo durata del modulo',
          'GAP / Rimborso Franchigie e spese accessorie (immatricolazione, duplicato chiavi, rifacimento documenti)',
          'Infortuni del conducente e Tutela Legale circolazione (ove inclusi)',
        ],
        exclusionsAndDeductibles: [
          'L’assistenza stradale richiede sempre l’attivazione preventiva tramite Centrale Operativa',
          'Verificare giorni massimi di auto sostitutiva e limiti di indennizzo sul D.I.P.',
        ],
        sellerNotes:
          'Tutti i fascicoli D.I.P. Santander aggiornati sono consultabili anche nella sezione Trasparenza Assicurativa del sito ufficiale.',
        officialUrl: 'https://www.santanderconsumer.it/trasparenza',
        officialUrlLabel: 'Area Trasparenza Santander',
      },
    ],
  },

  // ==========================================================================
  // 6. FINDOMESTIC (Gruppo BNP Paribas)
  // ==========================================================================
  {
    id: 'findomestic',
    name: 'FINDOMESTIC · Gruppo BNP Paribas',
    shortName: 'Findomestic',
    subtitle: 'Polizze Auto su Finanziamenti Finalizzati: Cardif CPI, Veicolo/Valore Sereno, CVT & Kasko',
    logoKey: 'findomestic',
    accentHex: '#00915A',
    insurersSummary: 'BNP Paribas Cardif Vita & Assicurazioni · Nobis · Unipol Assicurazioni',
    description:
      'Set Informativi e D.I.P. di tutte le coperture assicurative abbinate ai finanziamenti finalizzati auto Findomestic Banca: Credito Protetto Cardif (BNP Paribas), CVT Furto & Incendio (Veicolo Sereno Nobis / Valore Sereno Unipol), Garanzie Accessorie, Kasko e Servizi.',
    portalUrl: 'https://partner.findomestic.it/dealer',
    portalLabel: 'Portale Dealer Findomestic',
    trasparenzaUrl: 'https://www.findomestic.it/servizi/trasparenza.shtml',
    trasparenzaLabel: 'Trasparenza & Condizioni Findomestic',
    policies: [
      {
        id: 'findomestic-cpi',
        code: 'DIP-FND-CPI',
        name: 'Credito Protetto / Protezione Finanziamento · BNP Paribas Cardif',
        category: 'CREDITO_PROTETTO',
        insurer: 'Cardif Vita S.p.A. & Cardif Assurances Risques Divers (Gruppo BNP Paribas)',
        appliesTo: 'Tutti i Finanziamenti Finalizzati Auto Findomestic',
        summary:
          'Copertura assicurativa facoltativa Cardif abbinata al prestito finalizzato Findomestic a tutela del rimborso del capitale e delle rate in caso di imprevisti.',
        coverages: [
          'Decesso da infortunio o malattia (estinzione del debito residuo assicurato)',
          'Invalidità Totale Permanente (ITP) da infortunio o malattia',
          'Inabilità Temporanea Totale al lavoro (ITT) per dipendenti e lavoratori autonomi',
          'Perdita Involontaria di Impiego (PII) per dipendenti privati a tempo indeterminato e Ricovero Ospedaliero per non lavoratori',
        ],
        exclusionsAndDeductibles: [
          'Polizza sempre facoltativa; recesso esercitabile entro 60 giorni dalla decorrenza senza penali',
          'Verificare periodi di carenza (es. 60/90 gg), franchigie temporali e numero massimo di rate indennizzabili',
          'Escluse malattie preesistenti e limiti anagrafici indicati nel D.I.P. Aggiuntivo Cardif',
        ],
        sellerNotes:
          'Consegnare sempre al cliente il Set Informativo Cardif (D.I.P. Vita + D.I.P. Danni + D.I.P. Aggiuntivo) generato in fase di pre-contratto su Findomestic Dealer.',
        officialUrl: 'https://www.findomestic.it/servizi/trasparenza.shtml',
        officialUrlLabel: 'Trasparenza Findomestic',
      },
      {
        id: 'findomestic-cvt',
        code: 'DIP-FND-CVT',
        name: 'CVT Auto Findomestic · Veicolo Sereno / Valore Sereno (Furto, Incendio & Eventi)',
        category: 'CVT',
        insurer: 'Nobis Compagnia di Assicurazioni / Unipol Assicurazioni S.p.A.',
        appliesTo: 'Finanziamenti Auto Nuove, Km Zero e Usate Findomestic',
        summary:
          'Polizze Corpi Veicoli Terrestri dedicate ai finanziamenti auto Findomestic per la tutela del veicolo contro furto, incendio, eventi naturali, sociopolitici e rottura cristalli.',
        coverages: [
          'Furto totale, furto parziale e rapina',
          'Incendio, esplosione, scoppio e fulmine',
          'Eventi atmosferici/naturali (grandine, trombe d’aria, alluvioni) ed Eventi socio-politici / Atti vandalici',
          'Rottura cristalli con riparazione o sostituzione presso centri convenzionati / concessionaria',
          'Valore a Nuovo / Valore di acquisto in fattura secondo anzianità veicolo e durata polizza',
        ],
        exclusionsAndDeductibles: [
          'Controllare scoperti e franchigie minime previste in base a provincia e rete riparativa',
          'Verificare sul preventivo Findomestic quale compagnia (Nobis o Unipol) emette la copertura scelta',
        ],
        sellerNotes:
          'Verificare sempre se sull’operazione Usato Findomestic è inserita la CVT Findomestic o la copertura Inside 2.0 (Bene Assicurazioni).',
        officialUrl: 'https://www.findomestic.it/servizi/trasparenza.shtml',
        officialUrlLabel: 'Condizioni Assicurative Findomestic',
      },
      {
        id: 'findomestic-kasko',
        code: 'DIP-FND-KSK',
        name: 'Collisione (Minikasko) & Kasko Completa · Findomestic Auto',
        category: 'KASKO_COLLISIONE',
        insurer: 'Nobis / Unipol / Partner CVT Findomestic',
        appliesTo: 'Finanziamenti Auto Nuove & Usate Findomestic',
        summary:
          'Coperture opzionali danni da circolazione integrabili nella polizza CVT Findomestic per sinistri con veicolo identificato o kasko integrale.',
        coverages: [
          'Collisione con altro veicolo a motore identificato (Minikasko)',
          'Kasko Completa (ove sottoscritta): danni da urto, ribaltamento e uscita di strada',
          'Urto animali selvatici e danni da veicoli non assicurati (secondo fascicolo)',
        ],
        exclusionsAndDeductibles: [
          'Applicazione di scoperto percentuale e franchigia fissa per singolo sinistro',
          'Esclusi sinistri in stato di ebbrezza/stupefacenti o con conducente non abilitato',
        ],
        sellerNotes:
          'Chiarire sempre al cliente la distinzione tra Collisione (richiede controparte identificata) e Kasko Totale.',
        officialUrl: 'https://www.findomestic.it/servizi/trasparenza.shtml',
        officialUrlLabel: 'Trasparenza Findomestic',
      },
      {
        id: 'findomestic-servizi',
        code: 'DIP-FND-SRV',
        name: 'GAP, Assistenza Stradale, Auto Sostitutiva & Infortuni Conducente',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'Cardif / Nobis / Partner Assistenza Findomestic',
        appliesTo: 'Finanziamenti Finalizzati Auto Findomestic',
        summary:
          'Pacchetto servizi accessori di protezione finanziaria del valore del veicolo (GAP), soccorso stradale H24 e tutela del conducente.',
        coverages: [
          'GAP / Integrazione valore in caso di furto totale o danno totale antieconomico',
          'Assistenza stradale H24, traino e vettura sostitutiva',
          'Spese accessorie (immatricolazione, passaggio di proprietà, duplicato chiavi e documenti)',
          'Infortuni del conducente e Tutela Legale (secondo combinazione scelta)',
        ],
        exclusionsAndDeductibles: [
          'Consultare massimali, durata e obbligo di chiamata alla Centrale Operativa per l’assistenza',
        ],
        sellerNotes:
          'I Set Informativi integrali aggiornati sono sempre disponibili nella sezione Trasparenza Findomestic e nel portale Dealer.',
        officialUrl: 'https://www.findomestic.it/servizi/trasparenza.shtml',
        officialUrlLabel: 'Trasparenza Findomestic',
      },
    ],
  },

  // ==========================================================================
  // 7. CA AUTO BANK
  // ==========================================================================
  {
    id: 'ca_autobank',
    name: 'CA AUTO BANK · Crédit Agricole',
    shortName: 'CA Auto Bank',
    subtitle: 'CVT Light & Perfect · Credito Protetto CPI · GAP · Servizi Accessori Auto',
    logoKey: 'ca-autobank',
    accentHex: '#007D8F',
    insurersSummary: 'Genertel / Generali Italia · Sara Assicurazioni · Crédit Agricole Assurances (CACI)',
    description:
      'Tutti i D.I.P. e Set Informativi delle coperture assicurative abbinate ai finanziamenti finalizzati e leasing CA Auto Bank: CVT Light & Perfect (Furto/Incendio, Eventi, Cristalli, Kasko/Collisione), Credito Protetto CPI, GAP Guaranteed Asset Protection e servizi accessori.',
    portalUrl: 'https://www.ca-autobank.it',
    portalLabel: 'Portale CA Auto Bank',
    trasparenzaUrl: 'https://www.ca-autobank.it/trasparenza/',
    trasparenzaLabel: 'Trasparenza & Set Informativi CA Auto Bank',
    policies: [
      {
        id: 'ca-cvt-light-perfect',
        code: 'DIP-CA-CVT',
        name: 'CVT Light & CVT Perfect · Furto, Incendio, Eventi & Cristalli',
        category: 'CVT',
        insurer: 'Genertel S.p.A. / Generali Italia / Sara Assicurazioni / Partner CA Auto Bank',
        appliesTo: 'Finanziamenti e Leasing Auto Nuove, Km Zero e Usate CA Auto Bank',
        summary:
          'Soluzioni Corpi Veicoli Terrestri CA Auto Bank strutturate su livelli crescenti (Light per Furto & Incendio essenziale, Perfect con estensione Eventi Naturali, Socio-Politici, Atti Vandalici e Cristalli).',
        coverages: [
          'CVT Light: Furto totale e parziale, rapina, incendio, esplosione, scoppio e fulmine',
          'CVT Perfect: integra Eventi Naturali/Atmosferici (grandine, alluvioni, tempeste), Eventi Socio-Politici, Atti Vandalici e Rottura Cristalli',
          'Valore a Nuovo (su veicoli nuovi/km0 fino a 24/36 mesi secondo piano sottoscritto)',
          'Garanzie complementari: spese immatricolazione, traino, duplicato chiavi, urto animali selvatici (secondo edizione D.I.P.)',
        ],
        exclusionsAndDeductibles: [
          'Verificare franchigie e scoperti differenziati tra rete convenzionata e officine esterne',
          'Esclusi danni da dolo, gare/competizioni o mancata consegna doppie chiavi in caso di furto',
        ],
        sellerNotes:
          'Consegnare sempre al cliente il Set Informativo specifico della compagnia emittente (Genertel/Generali/Sara) riportato nel modulo precontrattuale CA Auto Bank.',
        officialUrl: 'https://www.ca-autobank.it/trasparenza/',
        officialUrlLabel: 'Area Trasparenza CA Auto Bank',
      },
      {
        id: 'ca-kasko-collisione',
        code: 'DIP-CA-KSK',
        name: 'Collisione (Minikasko) & Kasko Completa · CA Auto Bank',
        category: 'KASKO_COLLISIONE',
        insurer: 'Genertel / Generali Italia / Sara Assicurazioni',
        appliesTo: 'Finanziamenti e Leasing Auto CA Auto Bank',
        summary:
          'Estensioni danni da circolazione abbinabili ai piani CVT CA Auto Bank per la massima serenità contro collisioni e danni accidentali al veicolo.',
        coverages: [
          'Collisione (Minikasko): danni da scontro con altro veicolo a motore identificato',
          'Kasko Completa: danni da urto, ribaltamento, uscita di strada anche con responsabilità del conducente',
          'Danni da collisione con veicoli non assicurati e urto con fauna selvatica (secondo opzione)',
        ],
        exclusionsAndDeductibles: [
          'Applicazione scoperto % e minimo fisso di franchigia; riduzione presso rete ufficiale concessionaria',
          'Esclusa guida in stato di ebbrezza/stupefacenti o da conducente senza patente valida',
        ],
        sellerNotes:
          'Particolarmente consigliata nei piani con maxirata/VFG e nei contratti di leasing per tutelare il valore di riscatto del veicolo.',
        officialUrl: 'https://www.ca-autobank.it/trasparenza/',
        officialUrlLabel: 'Set Informativi CA Auto Bank',
      },
      {
        id: 'ca-cpi',
        code: 'DIP-CA-CPI',
        name: 'Credito Protetto (CPI) · CA Auto Bank / Crédit Agricole Assurances',
        category: 'CREDITO_PROTETTO',
        insurer: 'CACI Life / CACI Non-Life (Crédit Agricole Assurances)',
        appliesTo: 'Tutti i Finanziamenti Finalizzati Auto CA Auto Bank',
        summary:
          'Copertura assicurativa facoltativa Crédit Agricole Assurances a protezione del finanziamento contro decesso, invalidità permanente, inabilità temporanea, perdita di impiego e ricovero.',
        coverages: [
          'Decesso da malattia o infortunio: estinzione del capitale residuo assicurato',
          'Invalidità Permanente Totale (IPT) da infortunio o malattia',
          'Inabilità Temporanea Totale al lavoro (ITT) con rimborso delle rate mensili',
          'Perdita Involontaria di Impiego (PII) per dipendenti privati e Ricovero Ospedaliero per non lavoratori',
        ],
        exclusionsAndDeductibles: [
          'Polizza facoltativa non condizionante l’erogazione del finanziamento; recesso entro 60 giorni',
          'Periodi di carenza e franchigie temporali per ITT, PII e ricovero come da D.I.P. Aggiuntivo CACI',
          'Escluse malattie preesistenti e limiti di età all’ingresso/scadenza piano',
        ],
        sellerNotes:
          'Verificare la categoria lavorativa del cliente prima di selezionare il pacchetto CPI su CA Auto Bank e consegnare i D.I.P. CACI Vita e Danni.',
        officialUrl: 'https://www.ca-autobank.it/trasparenza/',
        officialUrlLabel: 'Trasparenza CPI CA Auto Bank',
      },
      {
        id: 'ca-gap-servizi',
        code: 'DIP-CA-GAP',
        name: 'GAP (Guaranteed Asset Protection) & Servizi Accessori · CA Auto Bank',
        category: 'SERVIZI_ACCESSORI',
        insurer: 'CACI / Partner Assistenza & Servizi CA Auto Bank',
        appliesTo: 'Finanziamenti e Leasing Auto CA Auto Bank',
        summary:
          'Protezione finanziaria del valore del veicolo (GAP) in caso di furto totale o danno totale, abbinabile a marchiatura/antifurto, assistenza stradale, auto sostitutiva e tutela conducente.',
        coverages: [
          'GAP (Guaranteed Asset Protection): rimborso della differenza tra indennizzo assicurativo (valore commerciale) e prezzo di acquisto / debito residuo',
          'Assistenza Stradale H24 Italia/Europa e Auto Sostitutiva',
          'Servizi accessori: perdita chiavi, duplicato documenti di circolazione (DU), rimborso franchigie e spese di immatricolazione',
          'Infortuni Conducente e Tutela Legale circolazione (ove attivati)',
        ],
        exclusionsAndDeductibles: [
          'La garanzia GAP interviene esclusivamente in caso di danno totale o furto totale liquidato dalla polizza primaria',
          'Verificare il massimale massimo di indennizzo GAP sul D.I.P. dedicato',
        ],
        sellerNotes:
          'Molto apprezzata su veicoli con finanziamento a lunga durata o leasing per azzerare lo scoperto economico in caso di perdita totale.',
        officialUrl: 'https://www.ca-autobank.it/trasparenza/',
        officialUrlLabel: 'Documenti GAP & Servizi CA Auto Bank',
      },
    ],
  },
];
