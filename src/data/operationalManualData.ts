export type ManualRoleTag = 'tutti' | 'venditori' | 'responsabili' | 'back_office' | 'admin';

export interface ManualStep {
  title: string;
  description: string;
  actor?: string;
}

export interface ManualTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ManualFaqItem {
  question: string;
  answer: string;
}

export interface ManualSection {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  category: string;
  audience: ManualRoleTag[];
  audienceLabel: string;
  summary: string;
  prerequisites?: string[];
  steps: ManualStep[];
  rules?: string[];
  tables?: ManualTable[];
  tips?: string[];
  faqs?: ManualFaqItem[];
}

export const MANUAL_ROLE_FILTERS: Array<{ id: ManualRoleTag; label: string }> = [
  { id: 'tutti', label: 'Tutti i ruoli' },
  { id: 'venditori', label: 'Venditori' },
  { id: 'responsabili', label: 'Responsabili & Certificatori' },
  { id: 'back_office', label: 'Back Office' },
  { id: 'admin', label: 'Direzione & Admin' },
];

export const OPERATIONAL_MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'accesso-ruoli',
    number: '01',
    title: 'Accesso, Primo Avvio e Ruoli Aziendali',
    shortTitle: 'Accesso e Ruoli',
    category: 'Fondamentali Suite',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Tutti gli operatori',
    summary:
      'La Suite Operativa Gruppo Palmucci utilizza un accesso unico (Single Sign-On): una volta effettuato il login con la propria email aziendale, nominativo, sede, ruolo e moduli abilitati vengono applicati automaticamente in tutte le sezioni.',
    steps: [
      {
        title: 'Primo accesso e impostazione password',
        actor: 'Nuovo collaboratore',
        description:
          'Nella schermata iniziale clicca su "Imposta la tua password", inserisci Nome e Cognome, la stessa email aziendale già autorizzata dall’Amministratore e scegli una password di almeno 6 caratteri. In alternativa puoi accedere direttamente con "Accedi con Google".',
      },
      {
        title: 'Attivazione automatica o attesa abilitazione',
        actor: 'Sistema / Amministratore',
        description:
          'Se la tua email è già stata pre-autorizzata, accedi subito alla Scrivania Suite con il ruolo e i moduli assegnati. Se invece l’email non era stata invitata in anticipo, comparirà la schermata "Account in attesa di abilitazione" fino all’attivazione da parte dell’F&I Manager.',
      },
      {
        title: 'Navigazione dalla Scrivania Suite',
        actor: 'Tutti gli utenti attivi',
        description:
          'La Scrivania Suite mostra le notifiche urgenti in alto e le schede di tutti i moduli abilitati per il tuo profilo. Puoi passare da un modulo all’altro anche dalla barra di navigazione superiore (su smartphone trovi la barra scorrevole orizzontale sotto il logo).',
      },
      {
        title: 'Recupero password dimenticata',
        actor: 'Tutti gli utenti',
        description:
          'Nella schermata di login clicca su "Password dimenticata?", inserisci la tua email aziendale e apri il link ricevuto via posta per reimpostare la password in autonomia.',
      },
    ],
    tables: [
      {
        caption: 'Mappa dei ruoli operativi e relative competenze nella Suite',
        headers: ['Ruolo', 'Competenze principali', 'Moduli tipici'],
        rows: [
          [
            'Venditore / Venditore Nuovo / Venditore Usato',
            'Consultazione listini, creazione istruttorie finanziarie, richieste VGF, perizie permute e riepiloghi sconti; risposta alle comunicazioni Back Office.',
            'Assistente Vendite, Gestione Finanziamenti, VGF, Permuta, Riepiloghi Sconti, Comunicazioni BO',
          ],
          [
            'Responsabile Nuovo (resp_nuovo)',
            'Validazione digitale lato Nuovo sulle pratiche VGF Palmucci, certificazione Riepiloghi Sconti Nuovo/Km0 (se designato) e modifica pratiche in attesa.',
            'Tutti i moduli abilitati + validazione VGF e Riepiloghi Sconti',
          ],
          [
            'Responsabile Usato (resp_usato)',
            'Certificazione esclusiva Permute Palmucci, validazione lato Usato sulle pratiche VGF Palmucci e certificazione Riepiloghi Sconti Usato / quota Usato.',
            'Tutti i moduli abilitati + certificazione Permute, VGF e Riepiloghi Sconti',
          ],
          [
            'Certificatori Nuova 4M (M. Muffi / M. Parenti)',
            'Validazione dedicata delle pratiche Nuova 4M S.r.l. su VGF, Permute e Riepiloghi Sconti secondo la matrice aziendale.',
            'VGF Nuova 4M, Permute Nuova 4M, Riepiloghi Sconti Nuova 4M',
          ],
          [
            'Back Office (Generale / Palmucci / Nuova 4M)',
            'Controllo pratiche di competenza aziendale, modifica o riapertura Riepiloghi Sconti ai venditori, gestione modelli e invio Comunicazioni Back Office.',
            'Riepiloghi Sconti, Comunicazioni BO, Consultazione VGF e Permute',
          ],
          [
            'Titolare / Direzione',
            'Supervisione completa di tutte le società, congelamento e sblocco pratiche certificate (VGF, Permute, Riepiloghi Sconti).',
            'Consultazione globale + Congelamento / Sblocco Direzione',
          ],
          [
            'Amministratore Suite (Admin)',
            'Gestione utenze, inviti email, assegnazione ruoli/moduli, caricamento listini Excel, configurazione numeri WhatsApp e manutenzione completa.',
            'Tutti i moduli + Gestione Utenze & Ruoli',
          ],
        ],
      },
    ],
    tips: [
      'Le società gestite nella Suite sono tre: Dott. M. Palmucci S.p.A., Palmucci S.r.l. e Nuova 4M S.r.l. Verifica sempre di aver selezionato la società corretta prima di inviare una pratica.',
      'Dopo un aggiornamento della Suite, premi Ctrl+F5 (Windows) o Cmd+Shift+R (Mac) per caricare sempre l’ultima versione aggiornata.',
    ],
  },
  {
    id: 'assistente-vendite',
    number: '02',
    title: 'Assistente Vendite (Nuovo, Km Zero e Usato)',
    shortTitle: 'Assistente Vendite',
    category: 'Modulo 01 · Finanziamenti',
    audience: ['tutti', 'venditori', 'responsabili', 'admin'],
    audienceLabel: 'Venditori · Responsabili · Admin',
    summary:
      'Strumento di consultazione rapida dei listini finanziari mensili per Dott. M. Palmucci S.p.A. e Nuova 4M S.r.l., suddiviso nei reparti Veicoli Nuovi / Km Zero e Veicoli d’Occasione, completo di pacchetti assicurativi e portali quotatori.',
    steps: [
      {
        title: 'Scegli società e reparto',
        actor: 'Venditore',
        description:
          'Aprendo Assistente Vendite seleziona l’azienda (Dott. M. Palmucci S.p.A. o Nuova 4M S.r.l.) e poi entra in "Veicoli Nuovi e Km Zero" oppure "Veicoli d’Occasione". Puoi cambiare reparto in qualsiasi momento dalla barra secondaria in alto.',
      },
      {
        title: 'Consultazione Listini Nuovo e Km Zero',
        actor: 'Venditore Nuovo',
        description:
          'Seleziona il marchio nella colonna laterale sinistra (es. FIAT, Lancia, Jeep, Alfa Romeo, Leapmotor, FAW per Palmucci; Volvo, Mazda, DR, EVO per Nuova 4M). Consulta le tabelle suddivise nelle formule L, V, D, E filtrando per modello, durata o campagna.',
      },
      {
        title: 'Sblocco automatico Fasce Anzianità Usato',
        actor: 'Venditore Usato',
        description:
          'Nel reparto Veicoli d’Occasione inserisci obbligatoriamente Targa (almeno 5 caratteri) e Data di Immatricolazione. La Suite calcola in automatico la fascia corretta (EVOLUTION, SMART o VINTAGE) e blocca le fasce non applicabili per evitare errori di tasso o prodotto. Usa "Sblocca" per passare a una nuova vettura.',
      },
      {
        title: 'Pacchetti Assicurativi e Quotatori Rapidi',
        actor: 'Venditore',
        description:
          'Dalla barra secondaria clicca su "Pacchetti Assicurativi" per consultare coperture, premi e voucher (Stellantis F.S., Insidea, Deutsche Bank, Avvera) oppure su "Quotatori Rapidi" per aprire direttamente i portali esterni delle finanziarie convenzionate (inclusi Agos e Compass per l’Usato).',
      },
      {
        title: 'Consultazione D.I.P. Assicurativi (7 Partner)',
        actor: 'Tutti i Venditori · F&I Manager / Admin',
        description:
          'Dalla barra principale o da Pacchetti Assicurativi apri "D.I.P. Assicurativi" per consultare schede precontrattuali, garanzie, esclusioni e fascicoli PDF di Inside 2.0 (Bene Assicurazioni), Stellantis F.S. (Unipol Top, Plus, Easy e servizi collegati), Avvera, Deutsche Bank, Santander, Findomestic e CA Auto Bank. Admin e utenti abilitati possono caricare nuovi PDF o link ufficiali sempre sincronizzati.',
      },
      {
        title: 'Aggiornamento mensile listini Excel',
        actor: 'F&I Manager / Utenti abilitati Excel',
        description:
          'Gli utenti con permesso "Gestione Excel" possono aprire l’area di importazione per caricare i file Excel mensili per singolo marchio o per Usato Standard / Promo, aggiornando subito le tabelle per tutti i venditori.',
      },
    ],
    rules: [
      'Nel reparto Usato le fasce di anzianità sono vincolanti: non è possibile consultare un listino appartenente a una fascia diversa da quella calcolata dalla data di immatricolazione.',
      'I listini caricati nel cloud si sincronizzano in tempo reale per tutte le sedi (Prato, Pistoia, Firenze).',
    ],
  },
  {
    id: 'gestione-finanziamenti',
    number: '03',
    title: 'Gestione Finanziamenti (Istruttoria e Documenti)',
    shortTitle: 'Gestione Finanziamenti',
    category: 'Modulo 02 · Pratiche Finanziarie',
    audience: ['tutti', 'venditori', 'back_office', 'admin'],
    audienceLabel: 'Venditori · Referenti Finanziamenti · Admin',
    summary:
      'Flusso digitale completo per raccogliere i dati dell’istruttoria finanziaria del cliente, allegare le scansioni documentali ordinate per categoria e inviare la pratica ai referenti dedicati per la valutazione.',
    steps: [
      {
        title: 'Compila una nuova istruttoria',
        actor: 'Venditore',
        description:
          'Clicca su "Nuova Istruttoria", seleziona la società (Palmucci S.p.A., Palmucci S.r.l. o Nuova 4M S.r.l.), inserisci i dati anagrafici, lavorativi e reddituali del cliente, i dettagli del veicolo e i parametri finanziari (finanziaria, importo, durata, rata, anticipo).',
      },
      {
        title: 'Salva in Bozza o completa i documenti',
        actor: 'Venditore',
        description:
          'Puoi salvare la pratica in stato "Bozza" se mancano alcuni dati o allegati e riprenderla in seguito. Carica le scansioni nelle 5 cartelle dedicate: Anagrafici, Reddito, SECCI, Privacy (obbligatoria tranne per Stellantis) e Altri Documenti.',
      },
      {
        title: 'Invia per Valutazione',
        actor: 'Venditore',
        description:
          'Quando istruttoria e allegati sono completi, invia la pratica in stato "In Valutazione". Il sistema notifica automaticamente i referenti finanziamenti della società selezionata.',
      },
      {
        title: 'Presa in carico, integrazioni ed esito',
        actor: 'Referente Valutazione Finanziamenti',
        description:
          'Il referente esamina dati e allegati e può aggiornare lo stato in "In Lavorazione", "Integrazione Richiesta" (indicando esattamente i documenti mancanti al venditore), "Approvata" oppure "Respinta". In caso di integrazione il venditore riapre la pratica, carica i documenti richiesti e reinvia.',
      },
    ],
    tables: [
      {
        caption: 'Referenti ufficiali per la valutazione delle pratiche di finanziamento',
        headers: ['Società', 'Referenti Valutazione', 'Notifiche attive'],
        rows: [
          [
            'Dott. M. Palmucci S.p.A. / Palmucci S.r.l.',
            'Enrico Gori (enrico.gori@palmucci.it) · Referenti Back Office Palmucci',
            'Notifica live + badge in Scrivania Suite',
          ],
          [
            'Nuova 4M S.r.l.',
            'Silvia Bondi (silvia.bondi@nuova4m.it) · Eleonora Bacarelli (eleonora.bacarelli@palmucci.it) · Referenti Back Office Nuova 4M',
            'Notifica live + badge in Scrivania Suite',
          ],
        ],
      },
    ],
    tips: [
      'Usa i filtri per stato (Bozza, In Valutazione, Integrazione Richiesta, Approvata) e la barra di ricerca per ritrovare subito una pratica per protocollo, cliente o targa.',
    ],
  },
  {
    id: 'certificazione-vgf',
    number: '04',
    title: 'Certificazione Valore VGF (Doppia Firma Digitale)',
    shortTitle: 'Certificazione VGF',
    category: 'Modulo 03 · Valore Futuro Garantito',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Venditori · Resp. Nuovo & Usato · Direzione',
    summary:
      'Gestisce l’intero ciclo di approvazione del Valore Garantito Futuro: apertura richiesta, doppia validazione digitale con codice univoco (senza firma a mano libera col mouse), sollecito WhatsApp con link mobile, congelamento Direzione, Certificato PDF e Patto di Riacquisto.',
    steps: [
      {
        title: 'Apri una nuova richiesta VGF',
        actor: 'Venditore',
        description:
          'Clicca su "Nuova Richiesta VGF", seleziona Azienda, Formula VGF (Free Value, Rateale Fidelizzante, Fiat Più Promo, Lancia Più Promo, Jeep Excellence Promo, Liberamente Alfa Promo, Leap Value Promo o Safe & Free), dati cliente, veicolo, prezzo di vendita, durata (24/36/48/60 mesi), km annui e VGF proposto.',
      },
      {
        title: 'Invia sollecito WhatsApp con link diretto da telefono',
        actor: 'Venditore',
        description:
          'Dalla scheda dettaglio della pratica puoi cliccare su "Sollecita WhatsApp" sul lato Nuovo e/o lato Usato. Il messaggio precompilato include automaticamente il link diretto che permette al Responsabile di aprire e certificare la pratica direttamente dal proprio smartphone.',
      },
      {
        title: 'Doppia validazione con codice digitale',
        actor: 'Resp. Nuovo & Resp. Usato (o M. Muffi & M. Parenti per Nuova 4M)',
        description:
          'Ogni responsabile clicca su "Firma / Valida" nel proprio riquadro, sceglie Approva, Rettifica importo o Respingi, inserisce eventuali note e conferma. Il sistema registra automaticamente il nominativo del responsabile, data/ora e un codice di firma digitale univoco (es. VGF-N-XXXXXX / VGF-U-XXXXXX) senza bisogno di firmare col mouse.',
      },
      {
        title: 'Gestione rettifica importo',
        actor: 'Responsabile',
        description:
          'Se uno dei due responsabili rettifica il valore VGF a un importo diverso rispetto all’altra firma già apposta, la firma dell’altro lato viene automaticamente riportata "In attesa" affinché entrambi validino esattamente lo stesso importo finale.',
      },
      {
        title: 'Emissione Certificato Ufficiale PDF e Patto di Riacquisto',
        actor: 'Venditore / Back Office / Responsabili',
        description:
          'Solo quando entrambi i lati risultano validati (e la pratica non è congelata) lo stato diventa "CERTIFICATO" e si abilita lo scarico del Certificato VGF Ufficiale in PDF con entrambi i nomi e codici di firma. Dalla stessa schermata è possibile compilare e stampare il Patto di Riacquisto.',
      },
      {
        title: 'Congelamento / Sblocco pratica',
        actor: 'Titolare / Admin',
        description:
          'La Direzione può congelare una pratica in qualsiasi momento indicando il motivo del blocco: finché è congelata non sono consentite firme, modifiche né emissione del certificato.',
      },
    ],
    tables: [
      {
        caption: 'Matrice firme richieste per l’emissione del Certificato VGF',
        headers: ['Società', 'Firma Lato Nuovo', 'Firma Lato Usato', 'Congelamento'],
        rows: [
          [
            'Dott. M. Palmucci S.p.A. / Palmucci S.r.l.',
            'Responsabile Nuovo (o Admin)',
            'Responsabile Usato (o Admin)',
            'Titolare o Admin',
          ],
          [
            'Nuova 4M S.r.l.',
            'Massimiliano Parenti (massimiliano.parenti@palmucci.it)',
            'Maurizio Muffi (maurizio.muffi@nuova4m.it)',
            'Titolare o Admin',
          ],
        ],
      },
    ],
    rules: [
      'Alcune formule promozionali (es. Fiat Più Promo, Lancia Più Promo, Jeep Excellence Promo, Liberamente Alfa Promo) mostrano automaticamente un avviso giallo operativo sulle condizioni di restituzione a Stellantis.',
      'Se il venditore o un responsabile modifica i dati economici della pratica prima della certificazione finale, eventuali firme parziali vengono azzerate e richieste nuovamente.',
      'Ogni azione (creazione, aggiornamento, firma, rettifica, congelamento) rimane tracciata in modo permanente nel Registro di Controllo (Audit Log).',
    ],
  },
  {
    id: 'certificazione-permuta',
    number: '05',
    title: 'Gestione e Certificazione Permuta',
    shortTitle: 'Certificazione Permuta',
    category: 'Modulo 04 · Perizia & Ritiro Usato',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Venditori · Resp. Usato · Direzione',
    summary:
      'Consente a tutti i venditori di raccogliere una perizia fotografica e tecnica completa del veicolo in permuta e ottenere la certificazione ufficiale di ritiro dal Responsabile Usato, con PDF pronto per la firma autografa del cliente.',
    steps: [
      {
        title: 'Inserisci trattativa e dati tecnici della permuta',
        actor: 'Venditore',
        description:
          'Clicca su "Nuova Permuta" e compila: Azienda, Cliente Acquirente, Tipologia Acquisto (Nuovo, Km Zero, Usato), Modello acquistato, Marca/Modello permuta, Targa, Data immatricolazione, Chilometri, Alimentazione e Cambio (due menu separati con tutte le motorizzazioni e cambio Manuale/Automatico).',
      },
      {
        title: 'Regime IVA, destinazione rivendita e condizioni critiche',
        actor: 'Venditore',
        description:
          'Seleziona il Regime IVA (IVA del Margine, IVA 22% o IVA Detr. 40%: la dichiarazione fiscale corretta verrà inserita in automatico sul PDF), la destinazione rivendita (Commerciante o Privato), la Data rientro previsto, eventuale ritiro con carroattrezzi, stato vettura alluvionata (Sì/No obbligatorio), stato pneumatici, doppia chiave, rientro VGF o rottamazione.',
      },
      {
        title: 'Mappa danni e caricamento fino a 9 fotografie',
        actor: 'Venditore',
        description:
          'Segna sulla sagoma auto eventuali ammaccature, graffi o danni gravi e carica fino a 9 foto (Frontale, Posteriore, Fiancata SX, Fiancata DX, Interni, Targa, Cruscotto, Chilometri, Libretto). Le immagini vengono compresse automaticamente per un caricamento rapido anche da smartphone.',
      },
      {
        title: 'Avviso WhatsApp al Responsabile Usato',
        actor: 'Venditore',
        description:
          'Appena inviata la scheda (stato "IN ATTESA"), clicca sul pulsante WhatsApp per inviare il riepilogo della permuta completo di link diretto che apre subito la pratica sul telefono del certificatore.',
      },
      {
        title: 'Certificazione ufficiale esclusiva',
        actor: 'Resp. Usato Palmucci / M. Muffi o M. Parenti (Nuova 4M)',
        description:
          'Il certificatore verifica perizia, foto e danni, inserisce il Valore Certificato, eventuali note e spunta se la vettura è stata provata dal Responsabile Officina (opzione evidenziata automaticamente per valori da € 9.500 in su). Alla conferma viene emesso il codice univoco PERM-AAAA-XXXXXX.',
      },
      {
        title: 'Stampa Certificato PDF in pagina unica',
        actor: 'Venditore / Back Office',
        description:
          'Una volta certificata (e non congelata dal Titolare), scarica il Certificato PDF in pagina unica contenente valutazione certificata, dichiarazione fiscale IVA, mappa danni e riquadro di accettazione per la firma autografa del cliente.',
      },
    ],
    tables: [
      {
        caption: 'Autorizzazioni di certificazione e congelamento Permute',
        headers: ['Società', 'Chi può certificare', 'Chi può congelare / sbloccare'],
        rows: [
          [
            'Dott. M. Palmucci S.p.A. / Palmucci S.r.l.',
            'Esclusivamente Responsabile Usato (ruolo resp_usato)',
            'Esclusivamente Titolare (ruolo titolare)',
          ],
          [
            'Nuova 4M S.r.l.',
            'Maurizio Muffi (maurizio.muffi@nuova4m.it) oppure Massimiliano Parenti (massimiliano.parenti@palmucci.it)',
            'Esclusivamente Titolare (ruolo titolare)',
          ],
        ],
      },
    ],
    rules: [
      'Se si spunta "Destinata a Rottamazione", il valore proposto viene automaticamente azzerato a € 0.',
      'Per permute di valore proposto uguale o superiore a € 9.500 è previsto il flag di verifica "Vettura provata da Resp. Officina".',
      'Le schede già certificate non possono essere modificate dal venditore: in caso di errore va aperta una nuova scheda o richiesto blocco al Titolare.',
    ],
  },
  {
    id: 'riepiloghi-sconti',
    number: '06',
    title: 'Riepiloghi Sconti (Nuovo / Km Zero e Usato)',
    shortTitle: 'Riepiloghi Sconti',
    category: 'Modulo 05 · Controllo Marginalità & Sconti',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Venditori · Back Office · Certificatori · Direzione',
    summary:
      'Raccolta strutturata dei fogli sconti e marginalità in due sezioni distinte (Nuovo / Km Zero e Usato), con controllo attivo del Back Office, riapertura guidata al venditore, certificazione digitale con codice e stampa PDF certificato.',
    steps: [
      {
        title: 'Seleziona la sezione corretta: Nuovo / Km Zero oppure Usato',
        actor: 'Venditore',
        description:
          'In alto nel modulo scegli la scheda "Nuovo / Km Zero" oppure "Usato", poi clicca su "Nuovo Riepilogo". Compila società, modello, listino, campagne/sconti, permuta (con sezione Responsabile Usato dedicata), servizi finanziari/assicurativi e invia.',
      },
      {
        title: 'Verifica, modifica o riapertura da parte del Back Office',
        actor: 'Back Office Palmucci / Nuova 4M',
        description:
          'Il Back Office di competenza controlla i numeri inseriti. Può correggere direttamente il riepilogo oppure cliccare su "Riapri per correzione venditore" inserendo una nota esplicativa: al venditore compare subito un banner arancione nella Scrivania Suite per aprire, correggere e reinviare il documento.',
      },
      {
        title: 'Sollecito WhatsApp con link mobile e Certificazione Digitale',
        actor: 'Venditore / Back Office / Certificatori',
        description:
          'È possibile sollecitare su WhatsApp il responsabile competente con link diretto da smartphone. Il certificatore apre la pratica, controlla tutti i valori e conferma con firma digitale a codice univoco (senza firma con il mouse).',
      },
      {
        title: 'Doppia validazione quando è richiesta verifica Responsabile Usato',
        actor: 'Certificatore Nuovo + Certificatore Usato',
        description:
          'Sui Riepiloghi Nuovo / Km Zero che includono una valutazione usato/permuta soggetta a verifica, il sistema richiede sia la firma del Certificatore Nuovo sia la validazione del Responsabile Usato prima di emettere il certificato definitivo.',
      },
      {
        title: 'Gestione Catalogo Sconti e Modelli Palmucci S.p.A.',
        actor: 'Admin / Back Office Palmucci',
        description:
          'Tramite i pulsanti dedicati nella barra del modulo è possibile aggiornare i cataloghi opzioni/campagne e l’elenco dei modelli Palmucci S.p.A. selezionabili dai venditori.',
      },
    ],
    tables: [
      {
        caption: 'Matrice completa dei certificatori Riepiloghi Sconti',
        headers: ['Sezione e Società', 'Certificatore Principale', 'Alternativa / Seconda Firma'],
        rows: [
          [
            'Nuovo / Km Zero — Palmucci S.p.A. e Palmucci S.r.l.',
            'Simone Petroni (simone.petroni@palmucci.it)',
            'Maurizio Meoni (maurizio.meoni@palmucci.it)',
          ],
          [
            'Nuovo / Km Zero — Nuova 4M S.r.l. (senza usato)',
            'Massimiliano Parenti (massimiliano.parenti@palmucci.it)',
            'Solo Massimiliano Parenti',
          ],
          [
            'Nuovo / Km Zero — Nuova 4M S.r.l. (con usato/permuta)',
            'Massimiliano Parenti (massimiliano.parenti@palmucci.it)',
            'Doppia firma: + Maurizio Muffi (maurizio.muffi@nuova4m.it) oppure Massimiliano Parenti in sua assenza',
          ],
          [
            'Validazione Responsabile Usato su Nuovo / Km Zero (Palmucci)',
            'Stefano Palmucci (stefano.palmucci@palmucci.it)',
            'Christian Mendola (christian.mendola@palmucci.it)',
          ],
          [
            'Usato — Palmucci S.p.A. e Palmucci S.r.l.',
            'Stefano Palmucci (stefano.palmucci@palmucci.it)',
            '—',
          ],
          [
            'Usato — Nuova 4M S.r.l.',
            'Massimiliano Parenti (massimiliano.parenti@palmucci.it)',
            'Doppia firma: + Maurizio Muffi (maurizio.muffi@nuova4m.it) oppure Massimiliano Parenti in sua assenza',
          ],
        ],
      },
    ],
    tips: [
      'Il certificato PDF stampabile è disponibile sia per il formato Nuovo / Km Zero sia per il formato Usato e riporta in calce nome del responsabile e codice di firma digitale.',
    ],
  },
  {
    id: 'comunicazioni-backoffice',
    number: '07',
    title: 'Comunicazioni Back Office',
    shortTitle: 'Comunicazioni BO',
    category: 'Modulo 06 · Segnalazioni Contratti',
    audience: ['tutti', 'venditori', 'back_office', 'admin'],
    audienceLabel: 'Back Office · Venditori · Admin',
    summary:
      'Canale interno dedicato per inviare e tracciare segnalazioni mirate dal Back Office verso i venditori su documentazione mancante, anomalie contrattuali o integrazioni richieste su Nuovo/Km Zero e Usato.',
    steps: [
      {
        title: 'Invia una segnalazione a un venditore',
        actor: 'Back Office / Admin',
        description:
          'Clicca su "Nuova Comunicazione", scegli il venditore destinatario, la società, il reparto (Nuovo/Km0 o Usato), la categoria (Documentazione mancante, Correzione contratto, ecc.), la priorità (Normale o Urgente), eventuali riferimenti cliente/veicolo/pratica e il testo del messaggio.',
      },
      {
        title: 'Ricezione immediata da parte del venditore',
        actor: 'Venditore',
        description:
          'Il venditore riceve una notifica live (toast, badge nella barra superiore e banner rosso in Scrivania Suite). Aprendo la comunicazione può confermare la presa visione ("Segna come letto").',
      },
      {
        title: 'Risposta rapida o personalizzata',
        actor: 'Venditore',
        description:
          'Il venditore può rispondere con un clic usando le risposte rapide ("Documentazione inviata / caricata", "Contratto corretto e aggiornato", "Preso in carico, sistemo oggi") oppure scrivendo un messaggio dettagliato. Lo stato passa automaticamente a "Risposto".',
      },
      {
        title: 'Follow-up e chiusura definitiva',
        actor: 'Back Office / Admin',
        description:
          'Il Back Office verifica l’integrazione ricevuta: può aggiungere una nota di follow-up oppure chiudere la segnalazione nello stato "Risolto", mantenendo lo storico sempre consultabile.',
      },
    ],
    rules: [
      'Il Back Office Palmucci gestisce le comunicazioni relative a Palmucci S.p.A. / Palmucci S.r.l.; il Back Office Nuova 4M gestisce Nuova 4M S.r.l.; il Back Office Generale e l’Admin operano su tutte le società.',
      'Le comunicazioni con priorità "Urgente" vengono evidenziate in cima all’elenco e nel contatore delle azioni da gestire.',
    ],
  },
  {
    id: 'vendite-backoffice',
    number: '08',
    title: 'SUITE REPARTO BACK OFFICE — Vendite, Campagne & Ripianamenti',
    shortTitle: 'Suite Back Office',
    category: 'Sezione Dedicata · Palmucci S.p.A. & Nuova 4M S.r.l.',
    audience: ['tutti', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Ref. Back Office & F&I Manager (Operativi) · Resp. Vendite Nuovo/Usato & Titolari (Solo Visione)',
    summary:
      'Sezione dedicata collocata in evidenza nella riga superiore della Scrivania Suite per registrare tutte le vendite divise esclusivamente tra Dott. M. Palmucci S.p.A. e Nuova 4M S.r.l., gestire le campagne Casa Madre, monitorare ripianamenti e note di credito ed esportare i prospetti in Excel.',
    steps: [
      {
        title: 'Seleziona l’azienda (Palmucci S.p.A. o Nuova 4M S.r.l.)',
        actor: 'Ref. Back Office · F&I Manager · Resp. Vendite · Titolari',
        description:
          'In cima alla sezione scegli la società operativa. Il Back Office Palmucci accede esclusivamente a Palmucci S.p.A., il Back Office Nuova 4M accede esclusivamente a Nuova 4M S.r.l., mentre Back Office Generale, F&I Manager, Responsabili Vendite (Nuovo/Usato) e Titolari possono consultare entrambe.',
      },
      {
        title: 'Inserisci una nuova vendita e le relative campagne Casa Madre',
        actor: 'Ref. Back Office / F&I Manager',
        description:
          'Clicca su "Registra Vendita", compila i dati di contratto, cliente, veicolo (marca, modello, targa/telaio), venditore, canale (Nuovo, Km0, Usato, Noleggio LT) e riepilogo economico. Nella stessa scheda puoi aggiungere una o più righe di campagna o ripianamento (Casa Madre, Bonus Finanziaria, Incentivo Rottamazione, Premio Obiettivo).',
      },
      {
        title: 'Monitora e incassa i ripianamenti nel registro dedicato',
        actor: 'Ref. Back Office / F&I Manager',
        description:
          'Passa alla scheda "Campagne & Ripianamenti" per visualizzare tutte le pratiche con crediti attesi o da incassare. Quando arriva la nota di credito da Casa Madre, usa il pulsante rapido "Segna Incassata" inserendo il numero di Nota Credito: i totali e il residuo si aggiornano automaticamente.',
      },
      {
        title: 'Esporta i dati mensili in Excel (.xlsx)',
        actor: 'Tutti gli abilitati alla sezione',
        description:
          'Usa i filtri per mese, canale o stato ripianamento e clicca su "Esporta Excel": il file generato contiene due fogli distinti ("Registro Vendite" e "Campagne e Ripianamenti") pronti per il controllo amministrativo.',
      },
    ],
    rules: [
      'Operatività piena (inserimento, modifica, incasso campagne, eliminazione): Referenti Back Office (per la propria azienda o tutte se Back Office Generale) e F&I Manager.',
      'Solo visione (consultazione, filtri ed export Excel senza modifica): Responsabile Vendite Nuovo, Responsabile Vendite Usato e Titolari.',
      'I venditori non vedono né la sezione in Scrivania Suite né i dati nel database cloud.',
    ],
  },
  {
    id: 'notifiche-whatsapp-mobile',
    number: '09',
    title: 'Notifiche Live, Solleciti WhatsApp e Certificazione da Telefono',
    shortTitle: 'Notifiche & Mobile',
    category: 'Operatività Trasversale',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Tutti gli operatori',
    summary:
      'Come funzionano la campanella notifiche, i contatori per modulo, la configurazione dei numeri WhatsApp dei confermatori e l’apertura diretta delle pratiche da smartphone.',
    steps: [
      {
        title: 'Centro Notifiche (Campanella in alto a destra)',
        actor: 'Tutti gli utenti',
        description:
          'La campanella distingue due tipologie: "Da Fare" (azioni che richiedono il tuo intervento, come pratiche da firmare, riepiloghi riaperti o messaggi BO non risolti) e "Novità" (aggiornamenti informativi che puoi segnare come letti). Cliccando su qualsiasi voce si apre direttamente il modulo interessato.',
      },
      {
        title: 'Sollecito WhatsApp con link diretto mobile',
        actor: 'Venditori / Back Office',
        description:
          'Su VGF, Permute e Riepiloghi Sconti ogni pulsante WhatsApp genera un messaggio già formattato con i dati chiave della pratica e il link diretto (es. ?module=vgf&id=...).',
      },
      {
        title: 'Certificazione rapida da smartphone',
        actor: 'Responsabili / Certificatori',
        description:
          'Toccando il link ricevuto su WhatsApp dal telefono, la Suite apre direttamente la pratica corretta (se non eri già loggato, ricorda la pratica e la apre automaticamente subito dopo il login). Verifica i dati, clicca "Firma / Valida" o "Certifica" e conferma.',
      },
      {
        title: 'Configurazione numeri WhatsApp confermatori',
        actor: 'Admin / Responsabili autorizzati',
        description:
          'All’interno dei moduli VGF, Permuta e Riepiloghi Sconti è presente il pulsante "Numeri WhatsApp" per salvare i cellulari dei confermatori (in formato internazionale senza +, es. 393331234567) così i venditori inviano il sollecito con un solo clic.',
      },
    ],
    tips: [
      'Su tutta la Suite la validazione dei responsabili utilizza esclusivamente firma digitale con codice univoco e nominativo stampato sul certificato PDF: è veloce, sicura e perfetta anche dallo schermo dello smartphone.',
    ],
  },
  {
    id: 'amministrazione-faq',
    number: '10',
    title: 'Gestione Utenze, Ruoli e Risoluzione Problemi (FAQ)',
    shortTitle: 'Admin & FAQ',
    category: 'Amministrazione & Supporto',
    audience: ['tutti', 'venditori', 'responsabili', 'back_office', 'admin'],
    audienceLabel: 'Admin · Supporto Operativo Tutti',
    summary:
      'Procedure riservate all’Amministratore per gestire collaboratori e permessi, seguite dalle risposte rapide ai problemi più frequenti riscontrati durante l’operatività quotidiana.',
    steps: [
      {
        title: 'Pre-autorizza un nuovo collaboratore (Invito Email)',
        actor: 'Amministratore',
        description:
          'Apri "Utenze & Ruoli", crea un invito inserendo l’email aziendale esatta, Nome e Cognome, Sede, Ruolo, i moduli abilitati e l’eventuale flag "Gestione Excel". Quando il collaboratore si registrerà con quella stessa email sarà attivo all’istante.',
      },
      {
        title: 'Approva richieste in attesa o modifica permessi esistenti',
        actor: 'Amministratore',
        description:
          'Gli utenti che si registrano senza invito compaiono in attesa di abilitazione con un contatore rosso. Puoi attivarli, cambiare ruolo o sede, aggiungere/rimuovere moduli oppure disattivare un account in qualsiasi momento con effetto immediato.',
      },
      {
        title: 'Eliminazione definitiva pratiche di prova',
        actor: 'Amministratore Principale',
        description:
          'Solo l’account amministratore principale può eliminare definitivamente pratiche VGF, Permute (incluse le foto), Riepiloghi Sconti o Comunicazioni Back Office errate o di test.',
      },
    ],
    faqs: [
      {
        question: 'Compare "Missing or insufficient permissions" quando invio o valido una pratica: cosa faccio?',
        answer:
          'Prima di tutto esegui un aggiornamento forzato della pagina (Ctrl+F5 su Windows, Cmd+Shift+R su Mac, oppure chiudi e riapri la scheda su smartphone) per essere sicuro di usare l’ultima versione pubblicata. Verifica inoltre che la società selezionata sulla pratica (Palmucci S.p.A., Palmucci S.r.l. o Nuova 4M S.r.l.) corrisponda alle tue abilitazioni di ruolo.',
      },
      {
        question: 'Non vedo un modulo nella Scrivania Suite o un pulsante di certificazione.',
        answer:
          'La visibilità di alcuni moduli (come Assistente Vendite Nuovo/Usato) dipende dalle abilitazioni assegnate al tuo profilo, mentre i pulsanti di firma/certificazione compaiono solo al ruolo e alla società designati (es. solo Responsabile Usato certifica le permute Palmucci). Chiedi all’Amministratore la verifica del profilo in "Utenze & Ruoli".',
      },
      {
        question: 'Il PDF del certificato VGF o Permuta risulta bloccato o non scaricabile.',
        answer:
          'Il certificato ufficiale VGF si sblocca solo dopo entrambe le firme (Lato Nuovo + Lato Usato) e se la pratica non è congelata dalla Direzione. Il certificato Permuta si sblocca dopo la validazione del Responsabile Usato (o M. Muffi / M. Parenti per Nuova 4M) e in assenza di congelamento.',
      },
      {
        question: 'Nel reparto Usato dell’Assistente Vendite le fasce Evolution / Smart / Vintage sono bloccate.',
        answer:
          'È il comportamento corretto di sicurezza: inserisci una targa valida (almeno 5 caratteri) e la data completa di immatricolazione del veicolo; il sistema sbloccherà automaticamente l’unica fascia di anzianità consentita.',
      },
      {
        question: 'Come condivido questo Manuale Operativo con colleghi o nuovi assunti?',
        answer:
          'Usa il pulsante "Copia link online" oppure "Invia su WhatsApp" in alto in questa pagina. Il link apre direttamente il manuale online consultabile da chiunque, sia da PC sia da smartphone, anche prima di effettuare il login alla Suite.',
      },
    ],
  },
];
