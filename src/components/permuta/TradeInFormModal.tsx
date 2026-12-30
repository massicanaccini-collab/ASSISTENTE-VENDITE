import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  TRADE_IN_FUEL_OPTIONS,
  TRADE_IN_GEARBOX_OPTIONS,
  TRADE_IN_PHOTO_SLOTS,
  TRADE_IN_PURCHASE_TYPES,
  TRADE_IN_RESALE_CHANNELS,
  TRADE_IN_VAT_DECLARATION_META,
  TRADE_IN_VAT_REGIMES,
  TRADE_IN_WORKSHOP_TEST_THRESHOLD,
} from '../../constants/packages';
import {
  buildTradeInWhatsAppUrl,
  compressImageFileToDataUrl,
  compressImageOrScanToDataUrls,
  createTradeInWithPhotos,
  getTradeInWhatsAppRecipients,
  loadTradeInPhotos,
  updateTradeInWithPhotos,
} from '../../services/tradeInService';
import type {
  ClientEntityType,
  TradeInCompany,
  TradeInDamageMarker,
  TradeInDoc,
  TradeInPhotoSlotKey,
  TradeInPurchaseType,
  TradeInResaleChannel,
  TradeInVatRegime,
  TradeInWhatsAppConfigDoc,
  UserProfileDoc,
} from '../../types';
import { SCAN_IMAGE_ACCEPT } from '../../utils/scanFileConverter';
import { ClientTypeSelector } from '../ClientTypeSelector';
import { CarDamageMap } from './CarDamageMap';

interface TradeInFormModalProps {
  userProfile: UserProfileDoc;
  whatsAppConfig: TradeInWhatsAppConfigDoc;
  initialTradeIn?: TradeInDoc;
  onClose: () => void;
  onCreated?: (created: TradeInDoc) => void;
  onUpdated?: (updated: TradeInDoc) => void;
}

function parseInitialCustomer(doc?: TradeInDoc): {
  customerType: ClientEntityType;
  customerSurname: string;
  customerFirstName: string;
  customerCompanyName: string;
} {
  if (!doc) {
    return {
      customerType: 'PRIVATO',
      customerSurname: '',
      customerFirstName: '',
      customerCompanyName: '',
    };
  }
  const customerType: ClientEntityType =
    doc.customerType === 'AZIENDA' || doc.customerType === 'DITTA_INDIVIDUALE'
      ? doc.customerType
      : 'PRIVATO';
  const rawName = (doc.customerName || '').trim();
  if (customerType === 'AZIENDA') {
    return {
      customerType,
      customerSurname: '',
      customerFirstName: '',
      customerCompanyName: rawName,
    };
  }
  const parts = rawName.split(/\s+/).filter(Boolean);
  return {
    customerType,
    customerSurname: parts[0] || '',
    customerFirstName: parts.slice(1).join(' '),
    customerCompanyName: '',
  };
}

function parseInitialFuelAndGearbox(raw?: string): { fuel: string; gearbox: string } {
  const parts = (raw || '')
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);
  const matchedFuel =
    TRADE_IN_FUEL_OPTIONS.find((opt) => opt.toLowerCase() === (parts[0] || '').toLowerCase()) ||
    TRADE_IN_FUEL_OPTIONS[0];
  const matchedGearbox =
    TRADE_IN_GEARBOX_OPTIONS.find((opt) => opt.toLowerCase() === (parts[1] || '').toLowerCase()) ||
    TRADE_IN_GEARBOX_OPTIONS[0];
  return { fuel: matchedFuel, gearbox: matchedGearbox };
}

export const TradeInFormModal: React.FC<TradeInFormModalProps> = ({
  userProfile,
  whatsAppConfig,
  initialTradeIn,
  onClose,
  onCreated,
  onUpdated,
}) => {
  const isEditMode = Boolean(initialTradeIn);
  const initialCustomer = parseInitialCustomer(initialTradeIn);
  const initialFuelGearbox = parseInitialFuelAndGearbox(initialTradeIn?.fuelAndGearbox);
  const initialOwnerIsDifferent = Boolean(
    initialTradeIn &&
      initialTradeIn.tradeInOwner &&
      initialTradeIn.tradeInOwner.trim().toLowerCase() !==
        (initialTradeIn.customerName || '').trim().toLowerCase()
  );

  const [company, setCompany] = useState<TradeInCompany>(
    initialTradeIn?.company || 'PALMUCCI SPA'
  );
  const [customerType, setCustomerType] = useState<ClientEntityType>(initialCustomer.customerType);
  const [customerSurname, setCustomerSurname] = useState(initialCustomer.customerSurname);
  const [customerFirstName, setCustomerFirstName] = useState(initialCustomer.customerFirstName);
  const [customerCompanyName, setCustomerCompanyName] = useState(
    initialCustomer.customerCompanyName
  );
  const [purchaseType, setPurchaseType] = useState<TradeInPurchaseType>(
    initialTradeIn?.purchaseType || 'Nuovo'
  );
  const [purchasedModel, setPurchasedModel] = useState(initialTradeIn?.purchasedModel || '');

  const [tradeInBrandModel, setTradeInBrandModel] = useState(
    initialTradeIn?.tradeInBrandModel || ''
  );
  const [licensePlate, setLicensePlate] = useState(initialTradeIn?.licensePlate || '');
  const [tradeInColor, setTradeInColor] = useState(initialTradeIn?.tradeInColor || '');
  const [registrationDate, setRegistrationDate] = useState(
    initialTradeIn?.registrationDate || ''
  );
  const [revisionExpiryDate, setRevisionExpiryDate] = useState(
    initialTradeIn?.revisionExpiryDate || ''
  );
  const [mileageKm, setMileageKm] = useState(
    initialTradeIn ? String(initialTradeIn.mileageKm) : ''
  );
  const [fuelType, setFuelType] = useState(initialFuelGearbox.fuel);
  const [gearboxType, setGearboxType] = useState(initialFuelGearbox.gearbox);
  const [vatRegime, setVatRegime] = useState<TradeInVatRegime>(
    initialTradeIn?.vatRegime || 'IVA del Margine'
  );
  const [resaleChannel, setResaleChannel] = useState<TradeInResaleChannel | ''>(
    initialTradeIn?.resaleChannel || ''
  );
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    initialTradeIn?.expectedReturnDate || ''
  );
  const [requiresTowTruck, setRequiresTowTruck] = useState(
    Boolean(initialTradeIn?.requiresTowTruck)
  );
  const [testedByWorkshopManager, setTestedByWorkshopManager] = useState(
    Boolean(initialTradeIn?.testedByWorkshopManager)
  );
  const [isFloodedVehicle, setIsFloodedVehicle] = useState<boolean | null>(
    initialTradeIn && typeof initialTradeIn.isFloodedVehicle === 'boolean'
      ? initialTradeIn.isFloodedVehicle
      : null
  );
  const [isDifferentTradeInOwner, setIsDifferentTradeInOwner] = useState(initialOwnerIsDifferent);
  const [tradeInOwner, setTradeInOwner] = useState(
    initialOwnerIsDifferent && initialTradeIn ? initialTradeIn.tradeInOwner : ''
  );
  const [tireConditionPercent, setTireConditionPercent] = useState(
    initialTradeIn ? initialTradeIn.tireConditionPercent : 60
  );
  const [hasSpareKey, setHasSpareKey] = useState(
    initialTradeIn ? Boolean(initialTradeIn.hasSpareKey) : true
  );
  const [isVgfReturn, setIsVgfReturn] = useState(Boolean(initialTradeIn?.isVgfReturn));
  const [isForScrapping, setIsForScrapping] = useState(Boolean(initialTradeIn?.isForScrapping));
  const [proposedValue, setProposedValue] = useState(
    initialTradeIn ? String(initialTradeIn.proposedValue) : ''
  );

  const [damageMarkers, setDamageMarkers] = useState<TradeInDamageMarker[]>(
    initialTradeIn ? [...(initialTradeIn.damageMarkers || [])] : []
  );
  const [conditionNotes, setConditionNotes] = useState(initialTradeIn?.conditionNotes || '');
  const [photos, setPhotos] = useState<Partial<Record<TradeInPhotoSlotKey, string>>>({});
  const [dirtyPhotoSlots, setDirtyPhotoSlots] = useState<Set<TradeInPhotoSlotKey>>(() => new Set());
  const [removedPhotoSlots, setRemovedPhotoSlots] = useState<Set<TradeInPhotoSlotKey>>(
    () => new Set()
  );
  const [loadingExistingPhotos, setLoadingExistingPhotos] = useState(
    Boolean(initialTradeIn && initialTradeIn.photoCount > 0)
  );
  const [compressingSlot, setCompressingSlot] = useState<TradeInPhotoSlotKey | null>(null);
  const [extraLibrettoSlots, setExtraLibrettoSlots] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDoc, setCreatedDoc] = useState<TradeInDoc | null>(null);

  useEffect(() => {
    if (!initialTradeIn || initialTradeIn.photoCount === 0) {
      setLoadingExistingPhotos(false);
      return;
    }
    let active = true;
    setLoadingExistingPhotos(true);
    loadTradeInPhotos(initialTradeIn.id)
      .then((loaded) => {
        if (active) {
          setPhotos(loaded);
        }
      })
      .catch(() => {
        if (active) {
          setError(
            'Impossibile caricare alcune foto già allegate. Riprova prima di salvare le modifiche.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingExistingPhotos(false);
      });
    return () => {
      active = false;
    };
  }, [initialTradeIn]);

  const vehiclePhotoSlots = TRADE_IN_PHOTO_SLOTS.filter((s) => !s.key.startsWith('libretto'));
  const allLibrettoPhotoSlots = TRADE_IN_PHOTO_SLOTS.filter((s) => s.key.startsWith('libretto'));
  const visibleLibrettoCount = Math.min(
    allLibrettoPhotoSlots.length,
    Math.max(
      2 + extraLibrettoSlots,
      photos.libretto_4 ? 4 : photos.libretto_3 ? 3 : 2
    )
  );
  const visibleLibrettoSlots = allLibrettoPhotoSlots.slice(0, visibleLibrettoCount);
  const uploadedLibrettoCount = allLibrettoPhotoSlots.filter((s) => Boolean(photos[s.key])).length;

  const resolvedCustomerName =
    customerType === 'AZIENDA'
      ? customerCompanyName.trim()
      : `${customerSurname.trim()} ${customerFirstName.trim()}`.trim();

  const uploadedPhotoCount = Object.keys(photos).length;
  const parsedProposedValue = isForScrapping
    ? 0
    : Number.parseInt(proposedValue.replace(/\D+/g, ''), 10) || 0;
  const showWorkshopTestOption =
    !isForScrapping && parsedProposedValue >= TRADE_IN_WORKSHOP_TEST_THRESHOLD;

  const handleToggleScrapping = (checked: boolean) => {
    setIsForScrapping(checked);
    if (checked) {
      setProposedValue('0');
      setTestedByWorkshopManager(false);
      setResaleChannel('');
      setExpectedReturnDate('');
      setRevisionExpiryDate('');
      setMileageKm('0');
      setTireConditionPercent(0);
      setHasSpareKey(false);
      setIsVgfReturn(false);
      setIsFloodedVehicle(false);
    } else {
      if (proposedValue === '0') {
        setProposedValue('');
      }
      if (mileageKm === '0') {
        setMileageKm('');
      }
      if (tireConditionPercent === 0) {
        setTireConditionPercent(60);
      }
      setIsFloodedVehicle(
        typeof initialTradeIn?.isFloodedVehicle === 'boolean'
          ? initialTradeIn.isFloodedVehicle
          : null
      );
    }
  };

  const markPhotoSlotsDirty = (slots: TradeInPhotoSlotKey[]) => {
    if (slots.length === 0) return;
    setDirtyPhotoSlots((prev) => {
      const next = new Set(prev);
      slots.forEach((s) => next.add(s));
      return next;
    });
    setRemovedPhotoSlots((prev) => {
      const next = new Set(prev);
      slots.forEach((s) => next.delete(s));
      return next;
    });
  };

  const handlePhotoUpload = async (
    slotKey: TradeInPhotoSlotKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setCompressingSlot(slotKey);
    try {
      if (slotKey.startsWith('libretto')) {
        const allLibrettoKeys = allLibrettoPhotoSlots.map((s) => s.key);
        const pages = await compressImageOrScanToDataUrls(file, allLibrettoKeys.length);
        const updatedKeys: TradeInPhotoSlotKey[] = [slotKey];
        setPhotos((prev) => {
          const next = { ...prev, [slotKey]: pages[0] };
          if (pages.length > 1) {
            const currentIdx = allLibrettoKeys.indexOf(slotKey);
            const followingKeys = allLibrettoKeys.slice(currentIdx + 1);
            const otherKeys = allLibrettoKeys.filter(
              (k, idx) => idx < currentIdx && !next[k]
            );
            const remainingTargets = [...followingKeys, ...otherKeys];
            pages.slice(1).forEach((pageDataUrl, idx) => {
              const targetKey = remainingTargets[idx];
              if (targetKey) {
                next[targetKey] = pageDataUrl;
                updatedKeys.push(targetKey);
              }
            });
          }
          return next;
        });
        markPhotoSlotsDirty(updatedKeys);
      } else {
        const dataUrl = await compressImageFileToDataUrl(file);
        setPhotos((prev) => ({ ...prev, [slotKey]: dataUrl }));
        markPhotoSlotsDirty([slotKey]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore elaborazione file o scansione.');
    } finally {
      setCompressingSlot(null);
    }
  };

  const handleRemovePhoto = (slotKey: TradeInPhotoSlotKey) => {
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });
    setDirtyPhotoSlots((prev) => {
      const next = new Set(prev);
      next.delete(slotKey);
      return next;
    });
    setRemovedPhotoSlots((prev) => {
      const next = new Set(prev);
      next.add(slotKey);
      return next;
    });
  };

  const handleMultiLibrettoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setError(null);
    const availableKeys = allLibrettoPhotoSlots
      .map((s) => s.key)
      .filter((k) => !photos[k]);
    const targetKeys =
      availableKeys.length > 0 ? availableKeys : allLibrettoPhotoSlots.map((s) => s.key);

    let cursor = 0;
    for (const file of files) {
      if (cursor >= targetKeys.length) break;
      setCompressingSlot(targetKeys[cursor]);
      try {
        const remainingCapacity = targetKeys.length - cursor;
        const pages = await compressImageOrScanToDataUrls(file, remainingCapacity);
        const batchUpdates: Partial<Record<TradeInPhotoSlotKey, string>> = {};
        const touchedKeys: TradeInPhotoSlotKey[] = [];
        for (const pageDataUrl of pages) {
          if (cursor >= targetKeys.length) break;
          const k = targetKeys[cursor];
          batchUpdates[k] = pageDataUrl;
          touchedKeys.push(k);
          cursor += 1;
        }
        setPhotos((prev) => ({ ...prev, ...batchUpdates }));
        markPhotoSlotsDirty(touchedKeys);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Errore elaborazione scansione libretto.');
        break;
      }
    }
    setCompressingSlot(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (customerType === 'AZIENDA') {
      if (!customerCompanyName.trim()) {
        setError('Inserisci la Ragione Sociale del cliente azienda.');
        return;
      }
    } else if (!customerSurname.trim() || !customerFirstName.trim()) {
      setError('Inserisci sia il Cognome sia il Nome del Cliente Acquirente.');
      return;
    }
    if (!purchasedModel.trim()) {
      setError("Inserisci il Modello dell'auto acquistata dal cliente.");
      return;
    }
    if (!tradeInBrandModel.trim()) {
      setError('Inserisci Marca, Modello e Allestimento della vettura in permuta.');
      return;
    }

    const cleanPlate = licensePlate.trim().toUpperCase();
    if (cleanPlate.length < 2) {
      setError('Inserisci una targa valida (almeno 2 caratteri).');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(registrationDate)) {
      setError('Seleziona la data completa di immatricolazione.');
      return;
    }
    if (
      !isForScrapping &&
      revisionExpiryDate &&
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(revisionExpiryDate)
    ) {
      setError('Seleziona una Data Scadenza Revisione valida.');
      return;
    }
    const kmNum = isForScrapping ? 0 : Number.parseInt(mileageKm.replace(/\D+/g, ''), 10);
    if (!isForScrapping && (Number.isNaN(kmNum) || kmNum < 0 || kmNum > 2000000)) {
      setError('Inserisci un chilometraggio valido (0 – 2.000.000 km).');
      return;
    }
    const propNum = isForScrapping
      ? 0
      : Number.parseInt(proposedValue.replace(/\D+/g, ''), 10);
    if (!isForScrapping && (Number.isNaN(propNum) || propNum < 0 || propNum > 10000000)) {
      setError('Inserisci un valore permuta proposto valido in euro.');
      return;
    }

    if (isDifferentTradeInOwner && !tradeInOwner.trim()) {
      setError("Inserisci il nominativo dell'intestatario della permuta.");
      return;
    }
    if (!isForScrapping && !resaleChannel) {
      setError('Seleziona obbligatoriamente se la vettura è da rivendere a Commerciante o Privato.');
      return;
    }
    if (!isForScrapping && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expectedReturnDate)) {
      setError('Seleziona obbligatoriamente la Data rientro previsto.');
      return;
    }
    if (!isForScrapping && isFloodedVehicle === null) {
      setError('Indica obbligatoriamente se la vettura è alluvionata (Sì o No).');
      return;
    }

    const resolvedTradeInOwner = isDifferentTradeInOwner
      ? tradeInOwner.trim()
      : resolvedCustomerName;

    setSubmitting(true);
    try {
      const commonFields = {
        company,
        customerType,
        customerName: resolvedCustomerName,
        purchaseType,
        purchasedModel: purchasedModel.trim(),
        tradeInBrandModel: tradeInBrandModel.trim(),
        licensePlate: cleanPlate,
        tradeInColor: company === 'NUOVA 4M SRL' ? tradeInColor.trim() : '',
        registrationDate,
        revisionExpiryDate: isForScrapping ? '' : revisionExpiryDate,
        mileageKm: isForScrapping ? 0 : kmNum,
        fuelAndGearbox: isForScrapping ? 'N/D' : `${fuelType} · ${gearboxType}`,
        vatRegime: isForScrapping ? ('IVA del Margine' as TradeInVatRegime) : vatRegime,
        resaleChannel: isForScrapping ? '' : resaleChannel,
        expectedReturnDate: isForScrapping ? '' : expectedReturnDate,
        requiresTowTruck,
        testedByWorkshopManager:
          !isForScrapping && showWorkshopTestOption ? testedByWorkshopManager : false,
        isFloodedVehicle: isForScrapping ? false : Boolean(isFloodedVehicle),
        isVgfReturn: isForScrapping ? false : isVgfReturn,
        isForScrapping,
        tireConditionPercent: isForScrapping ? 0 : tireConditionPercent,
        hasSpareKey: isForScrapping ? false : hasSpareKey,
        tradeInOwner: resolvedTradeInOwner,
        damageMarkers: isForScrapping ? [] : damageMarkers,
        conditionNotes: isForScrapping ? '' : conditionNotes,
        proposedValue: isForScrapping ? 0 : propNum,
        customerSignature: initialTradeIn?.customerSignature ?? null,
      };

      if (isEditMode && initialTradeIn) {
        const effectiveRemovedSlots = isForScrapping
          ? Array.from(
              new Set<TradeInPhotoSlotKey>([
                ...Array.from(removedPhotoSlots),
                ...(initialTradeIn.photoSlots || []),
              ])
            )
          : Array.from(removedPhotoSlots);
        const updated = await updateTradeInWithPhotos({
          ...commonFields,
          existingTradeIn: initialTradeIn,
          photos: isForScrapping ? {} : photos,
          dirtyPhotoSlots: isForScrapping ? [] : Array.from(dirtyPhotoSlots),
          removedPhotoSlots: effectiveRemovedSlots,
        });
        setCreatedDoc(updated);
        onUpdated?.(updated);
      } else {
        const saved = await createTradeInWithPhotos({
          ...commonFields,
          sellerUid: userProfile.uid,
          sellerName: userProfile.displayName,
          photos: isForScrapping ? {} : photos,
        });
        setCreatedDoc(saved);
        onCreated?.(saved);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Errore nel salvataggio della pratica permuta.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdDoc) {
    const waRecipients = getTradeInWhatsAppRecipients(createdDoc.company, whatsAppConfig);
    const isNuova4mCreated = createdDoc.company === 'NUOVA 4M SRL';
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
          <div className="bg-[#0B1F42] px-6 py-4 flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <h2 className="font-display font-bold text-base">
                {isEditMode
                  ? 'Modifiche Scheda Permuta Salvate'
                  : 'Scheda Permuta Inviata in Certificazione'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
              <p className="text-sm font-bold text-emerald-950">
                {createdDoc.tradeInBrandModel} · {createdDoc.licensePlate}
              </p>
              <p className="text-xs text-emerald-900">
                {isEditMode
                  ? 'La scheda permuta è stata aggiornata e rimane in stato '
                  : 'La pratica è stata registrata in stato '}
                <strong>IN ATTESA</strong>. La stampa del certificato ufficiale si sbloccherà
                automaticamente non appena{' '}
                {isNuova4mCreated ? (
                  <>
                    <strong>Maurizio Muffi</strong> (o, in alternativa,{' '}
                    <strong>Massimiliano Parenti</strong>)
                  </>
                ) : createdDoc.company === 'PALMUCCI SPA' ? (
                  <>
                    <strong>Stefano Palmucci</strong> (o, in alternativa,{' '}
                    <strong>Christian Mendola</strong>)
                  </>
                ) : (
                  <strong>il Responsabile Usato</strong>
                )}{' '}
                avrà certificato il valore.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {waRecipients.map((rec) => (
                <a
                  key={rec.key}
                  href={buildTradeInWhatsAppUrl(createdDoc, rec.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  {rec.label}
                </a>
              ))}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                Torna all&apos;elenco pratiche
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Header */}
        <header className="bg-[#0B1F42] px-4 sm:px-8 py-3.5 border-b border-white/10 text-white shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Torna indietro</span>
              </button>
              <div className="h-7 w-px bg-white/15 hidden sm:block shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg tracking-tight truncate">
                  {isEditMode
                    ? 'Modifica Scheda Perizia & Certificazione Permuta'
                    : 'Nuova Scheda Perizia & Certificazione Permuta'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 truncate">
                  {isEditMode
                    ? `Consulente: ${initialTradeIn?.sellerName || userProfile.displayName} · Modifica consentita fino alla certificazione ufficiale`
                    : `Consulente: ${userProfile.displayName} · Stato iniziale: IN ATTESA di certificazione Resp. Usato`}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Full-Screen Form (Scrollable Body + Pinned Footer) */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
            <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-7">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="font-medium break-words">{error}</span>
            </div>
          )}

          {/* 01. Azienda & Trattativa */}
          <section className="space-y-4">
            <div className="pb-2 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                01. Azienda e Dati Trattativa
              </h3>
              <span className="text-[11px] text-slate-500">Campi contrassegnati con * obbligatori</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Azienda del Gruppo *
                </label>
                <select
                  value={company}
                  onChange={(e) => setCompany(e.target.value as TradeInCompany)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {TRADE_IN_COMPANIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Venditore Proponente
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={initialTradeIn?.sellerName || userProfile.displayName}
                    readOnly
                    className="w-full pl-3 pr-8 py-2 text-sm bg-slate-100 border border-slate-300 rounded-lg text-slate-700 font-semibold cursor-not-allowed"
                  />
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <ClientTypeSelector
                  value={customerType}
                  onChange={setCustomerType}
                />
              </div>

              {customerType === 'AZIENDA' ? (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Ragione Sociale *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={customerCompanyName}
                    onChange={(e) => setCustomerCompanyName(e.target.value)}
                    placeholder="Es. Rossi Impianti S.r.l."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Cognome Cliente *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={customerSurname}
                      onChange={(e) => setCustomerSurname(e.target.value)}
                      placeholder="Es. Rossi"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Nome Cliente *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={customerFirstName}
                      onChange={(e) => setCustomerFirstName(e.target.value)}
                      placeholder="Es. Mario"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Tipologia Acquisto *
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  {TRADE_IN_PURCHASE_TYPES.map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setPurchaseType(pt)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        purchaseType === pt
                          ? 'bg-[#0B1F42] text-white'
                          : 'text-slate-600 hover:text-[#0B1F42]'
                      }`}
                    >
                      {pt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Modello Auto Acquistata dal Cliente *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={purchasedModel}
                  onChange={(e) => setPurchasedModel(e.target.value)}
                  placeholder="Es. Fiat 600 Hybrid La Prima / Volvo EX30 Ultra"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {company === 'NUOVA 4M SRL' && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0B1F42]">
                <strong>Instradamento Certificazione Nuova 4M S.r.l.:</strong> la permuta potrà
                essere certificata esclusivamente da{' '}
                <strong className="font-mono">{NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}</strong> o, in
                alternativa, da{' '}
                <strong className="font-mono">{NUOVA_4M_BACKUP_CERTIFIER_EMAIL}</strong>.
              </div>
            )}
          </section>

          {/* 02. Scheda Tecnica Permuta */}
          <section className="space-y-4">
            <div className="pb-2 border-b border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                02. Scheda Tecnica Vettura in Permuta
              </h3>
            </div>

            {/* Flag prominente in rosso: Destinata alla rottamazione */}
            <label
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl border-2 cursor-pointer select-none transition-colors ${
                isForScrapping
                  ? 'bg-[#B00014] border-[#8A0010] text-white shadow-sm'
                  : 'bg-red-50 border-[#B00014] text-[#B00014] hover:bg-red-100/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={isForScrapping}
                  onChange={(e) => handleToggleScrapping(e.target.checked)}
                  className="w-5 h-5 rounded border-2 border-[#B00014] accent-[#B00014] shrink-0 cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold uppercase tracking-wide">
                    {isForScrapping
                      ? 'DESTINATA ALLA ROTTAMAZIONE — ATTIVA'
                      : 'DESTINATA ALLA ROTTAMAZIONE'}
                  </div>
                  <p
                    className={`text-xs mt-0.5 font-medium ${
                      isForScrapping ? 'text-red-100' : 'text-[#930011]'
                    }`}
                  >
                    {isForScrapping
                      ? 'Valore permuta impostato automaticamente a € 0. Compila solo i dati essenziali del veicolo.'
                      : 'Spunta questa opzione se la vettura in permuta è destinata a rottamazione (valore € 0 e scheda semplificata).'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider shrink-0 ${
                  isForScrapping
                    ? 'bg-white text-[#B00014]'
                    : 'bg-[#B00014] text-white'
                }`}
              >
                {isForScrapping ? 'VALORE € 0' : 'ROTTAMAZIONE'}
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Marca, Modello e Allestimento Permuta *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={tradeInBrandModel}
                  onChange={(e) => setTradeInBrandModel(e.target.value)}
                  placeholder="Es. Jeep Renegade 1.6 Mjt Limited 130cv"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">Targa *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={20}
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value.toUpperCase())}
                  placeholder="ES. GB123CD"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg"
                />
              </div>

              {company === 'NUOVA 4M SRL' && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Colore Vettura in Permuta
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={tradeInColor}
                    onChange={(e) => setTradeInColor(e.target.value)}
                    placeholder="Es. Grigio Grafite / Bianco Perlato"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Data Immatricolazione *
                </label>
                <input
                  type="date"
                  required
                  value={registrationDate}
                  onChange={(e) => setRegistrationDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              {!isForScrapping && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Scadenza Revisione
                    </label>
                    <input
                      type="date"
                      value={revisionExpiryDate}
                      onChange={(e) => setRevisionExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Chilometraggio Attuale (km) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={2000000}
                      value={mileageKm}
                      onChange={(e) => setMileageKm(e.target.value)}
                      placeholder="Es. 68500"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Alimentazione e Cambio *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Alimentazione"
                        value={fuelType}
                        onChange={(e) => {
                          const nextFuel = e.target.value;
                          setFuelType(nextFuel);
                          if (nextFuel === 'Elettrica') {
                            setGearboxType('Automatico');
                          }
                        }}
                        className="w-full px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {TRADE_IN_FUEL_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Cambio"
                        value={gearboxType}
                        onChange={(e) => setGearboxType(e.target.value)}
                        className="w-full px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {TRADE_IN_GEARBOX_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Regime Fiscale IVA *
                    </label>
                    <select
                      value={vatRegime}
                      onChange={(e) => setVatRegime(e.target.value as TradeInVatRegime)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      {TRADE_IN_VAT_REGIMES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1.5">
                  Intestatario Permuta
                </label>
                <label className="inline-flex items-start gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none mb-2">
                  <input
                    type="checkbox"
                    checked={isDifferentTradeInOwner}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsDifferentTradeInOwner(checked);
                      if (!checked) setTradeInOwner('');
                    }}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#0B1F42] shrink-0"
                  />
                  <span>Diverso da intestatario acquisto</span>
                </label>
                {isDifferentTradeInOwner ? (
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={tradeInOwner}
                    onChange={(e) => setTradeInOwner(e.target.value)}
                    placeholder="Nome e Cognome / Ragione Sociale intestatario permuta"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                ) : (
                  <div className="px-3 py-2 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-600 truncate">
                    Coincide con acquirente:{' '}
                    <strong className="text-[#0B1F42]">
                      {resolvedCustomerName || 'da inserire sopra'}
                    </strong>
                  </div>
                )}
              </div>

              {!isForScrapping && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Valore Permuta Proposto (€) *
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        required
                        min={0}
                        max={10000000}
                        value={proposedValue}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setProposedValue(nextVal);
                          const nextNum = Number.parseInt(nextVal.replace(/\D+/g, ''), 10) || 0;
                          if (nextNum < TRADE_IN_WORKSHOP_TEST_THRESHOLD) {
                            setTestedByWorkshopManager(false);
                          }
                        }}
                        placeholder="Es. 12500"
                        className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Destinazione Rivendita (vincolante) */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Vettura da rivendere a *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                      {TRADE_IN_RESALE_CHANNELS.map((channel) => (
                        <button
                          key={channel}
                          type="button"
                          onClick={() => setResaleChannel(channel)}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            resaleChannel === channel
                              ? 'bg-[#0B1F42] text-white shadow-xs'
                              : 'text-slate-600 hover:text-[#0B1F42]'
                          }`}
                        >
                          {channel}
                        </button>
                      ))}
                    </div>
                    {!resaleChannel && (
                      <p className="text-[10px] text-amber-700 mt-1 font-medium">
                        Scelta obbligatoria (Commerciante o Privato)
                      </p>
                    )}
                  </div>

                  {/* Data rientro previsto (vincolante) */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Data Rientro Previsto *
                    </label>
                    <input
                      type="date"
                      required
                      value={expectedReturnDate}
                      onChange={(e) => setExpectedReturnDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              {/* Vettura Alluvionata Sì / No (vincolante) */}
              {!isForScrapping && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Vettura Alluvionata *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setIsFloodedVehicle(false)}
                      className={`py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                        isFloodedVehicle === false
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#0B1F42]'
                      }`}
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsFloodedVehicle(true)}
                      className={`py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                        isFloodedVehicle === true
                          ? 'bg-[#B00014] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#B00014]'
                      }`}
                    >
                      Sì
                    </button>
                  </div>
                  {isFloodedVehicle === false ? (
                    <p className="text-[10px] text-emerald-700 mt-1 font-medium">
                      Verrà inclusa la dichiarazione di veicolo non alluvionato sul PDF.
                    </p>
                  ) : isFloodedVehicle === true ? (
                    <p className="text-[10px] text-[#B00014] mt-1 font-medium">
                      Segnalata come vettura alluvionata (nessuna dichiarazione di esenzione).
                    </p>
                  ) : (
                    <p className="text-[10px] text-amber-700 mt-1 font-medium">
                      Seleziona obbligatoriamente Sì o No
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Conditional Workshop Manager Test Flag (value >= € 9.500) */}
            {showWorkshopTestOption && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-bold text-amber-950 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={testedByWorkshopManager}
                    onChange={(e) => setTestedByWorkshopManager(e.target.checked)}
                    className="w-4 h-4 rounded border-amber-400 text-[#0B1F42]"
                  />
                  <span>Vettura provata da resp.Officina</span>
                </label>
                <span className="text-[11px] font-semibold text-amber-900">
                  Verifica richiesta per permute con valore &ge; € 9.500
                </span>
              </div>
            )}

            {/* Tire slider + Boolean Flags */}
            <div
              className={`grid grid-cols-1 ${isForScrapping ? '' : 'md:grid-cols-2'} gap-4 pt-1`}
            >
              {!isForScrapping && (
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0B1F42]">Stato Residuo Pneumatici</span>
                    <span className="font-mono font-bold text-[#0B1F42] tabular-nums">
                      {tireConditionPercent}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={tireConditionPercent}
                    onChange={(e) => setTireConditionPercent(Number(e.target.value))}
                    className="w-full accent-[#0B1F42]"
                  />
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2.5">
                {!isForScrapping && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasSpareKey}
                      onChange={(e) => setHasSpareKey(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0B1F42]"
                    />
                    <span>Doppia chiave presente</span>
                  </label>
                )}

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresTowTruck}
                    onChange={(e) => setRequiresTowTruck(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#0B1F42]"
                  />
                  <span>Eventuale ritiro con carroattrezzi</span>
                </label>

                {!isForScrapping && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isVgfReturn}
                      onChange={(e) => setIsVgfReturn(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0B1F42]"
                    />
                    <span>Rientro da VGF</span>
                  </label>
                )}
              </div>
            </div>

            {/* Live Preview of Declarations printed on the unified PDF */}
            {!isForScrapping && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                <div className="font-bold text-[#0B1F42]">
                  Dichiarazioni integrate nel Certificato PDF (firma unica cliente):
                </div>
                <p>
                  <strong className="text-[#0B1F42]">1. Regime IVA ({vatRegime}):</strong>{' '}
                  {TRADE_IN_VAT_DECLARATION_META[vatRegime].boxLabel}
                </p>
                {isFloodedVehicle === false && (
                  <p>
                    <strong className="text-emerald-800">
                      2. Dichiarazione Veicolo Non Alluvionato:
                    </strong>{' '}
                    inclusa automaticamente sul foglio unico di firma.
                  </p>
                )}
              </div>
            )}
          </section>

          {!isForScrapping && (
            <>
              {/* 03. Mappa Danni & Note Stato d'Uso */}
              <section className="space-y-4">
                <div className="pb-2 border-b border-slate-200">
                  <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                    03. Mappa Danni Carrozzeria e Note Stato d&apos;Uso
                  </h3>
                </div>

            <CarDamageMap markers={damageMarkers} onChange={setDamageMarkers} />

            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                Note sullo stato meccanico, interni, tagliandi o danni visibili
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={conditionNotes}
                onChange={(e) => setConditionNotes(e.target.value)}
                placeholder="Indica eventuali spie accese, interventi meccanici necessari, stato interni, cronologia tagliandi..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg resize-y"
              />
            </div>
          </section>

          {/* 04. Dossier Fotografico Guidato (Vettura + Libretto multi-foto) */}
          <section className="space-y-4">
            <div className="pb-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm text-[#0B1F42] flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#B00014]" />
                  04. Dossier Fotografico Guidato
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Formati accettati: foto (JPG, PNG, WEBP, BMP) e file di scannerizzazione (PDF e TIFF).
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                {loadingExistingPhotos
                  ? 'Caricamento foto esistenti...'
                  : `${uploadedPhotoCount} / ${TRADE_IN_PHOTO_SLOTS.length} foto caricate`}
              </span>
            </div>

            {loadingExistingPhotos && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0B1F42] flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#0B1F42] shrink-0" />
                <span>Caricamento delle foto già allegate alla pratica in corso...</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {vehiclePhotoSlots.map((slot) => {
                const preview = photos[slot.key];
                const isCompressing = compressingSlot === slot.key;
                return (
                  <div
                    key={slot.key}
                    className="border border-slate-200 rounded-xl bg-[#F8FAFC] overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 flex items-center justify-center overflow-hidden">
                      {preview ? (
                        <>
                          <img
                            src={preview}
                            alt={slot.label}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(slot.key)}
                            title="Rimuovi foto"
                            className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/75 hover:bg-[#B00014] text-white cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer hover:bg-slate-200/60 transition-colors">
                          <Upload className="w-5 h-5 text-slate-400" />
                          <span className="text-[11px] font-semibold text-slate-600">
                            {isCompressing ? 'Elaborazione...' : 'Carica o Scatta'}
                          </span>
                          <span className="text-[10px] text-slate-400">{slot.hint}</span>
                          <input
                            type="file"
                            accept={SCAN_IMAGE_ACCEPT}
                            onChange={(e) => handlePhotoUpload(slot.key, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                    <div className="px-2.5 py-1.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B1F42] truncate">{slot.label}</span>
                      {preview && (
                        <label className="text-[11px] font-semibold text-[#B00014] hover:underline cursor-pointer shrink-0">
                          Sostituisci
                          <input
                            type="file"
                            accept={SCAN_IMAGE_ACCEPT}
                            onChange={(e) => handlePhotoUpload(slot.key, e)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Carta di Circolazione / Libretto — Multi-foto (Fronte, Retro, Pag. 3-4) */}
            <div className="rounded-xl border-2 border-[#0B1F42]/20 bg-slate-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display font-bold text-xs uppercase tracking-wider text-[#0B1F42]">
                    Foto Libretto / Carta di Circolazione ({uploadedLibrettoCount} / {allLibrettoPhotoSlots.length})
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Carica fronte, retro ed eventuali altre pagine (foto o scansioni PDF/TIFF: i PDF multipagina vengono divisi in automatico).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Carica più foto / scansioni</span>
                    <input
                      type="file"
                      accept={SCAN_IMAGE_ACCEPT}
                      multiple
                      onChange={handleMultiLibrettoUpload}
                      className="hidden"
                    />
                  </label>
                  {visibleLibrettoCount < allLibrettoPhotoSlots.length && (
                    <button
                      type="button"
                      onClick={() =>
                        setExtraLibrettoSlots((prev) =>
                          Math.min(allLibrettoPhotoSlots.length - 2, prev + 1)
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#0B1F42] text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi Pagina</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {visibleLibrettoSlots.map((slot) => {
                  const preview = photos[slot.key];
                  const isCompressing = compressingSlot === slot.key;
                  return (
                    <div
                      key={slot.key}
                      className="border border-slate-200 rounded-xl bg-white overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-[4/3] bg-slate-100 flex items-center justify-center overflow-hidden">
                        {preview ? (
                          <>
                            <img
                              src={preview}
                              alt={slot.label}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(slot.key)}
                              title="Rimuovi foto"
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-slate-900/75 hover:bg-[#B00014] text-white cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer hover:bg-slate-200/60 transition-colors">
                            <Upload className="w-5 h-5 text-slate-400" />
                            <span className="text-[11px] font-semibold text-slate-600">
                              {isCompressing ? 'Elaborazione...' : 'Carica o Scatta'}
                            </span>
                            <span className="text-[10px] text-slate-400">{slot.hint}</span>
                            <input
                              type="file"
                              accept={SCAN_IMAGE_ACCEPT}
                              onChange={(e) => handlePhotoUpload(slot.key, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                      <div className="px-2.5 py-1.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0B1F42] truncate">
                          {slot.label}
                        </span>
                        {preview && (
                          <label className="text-[11px] font-semibold text-[#B00014] hover:underline cursor-pointer shrink-0">
                            Sostituisci
                            <input
                              type="file"
                              accept={SCAN_IMAGE_ACCEPT}
                              onChange={(e) => handlePhotoUpload(slot.key, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
            </>
          )}

            </div>
          </div>

          {/* Sticky Full-Screen Footer Actions */}
          <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-[#0B1F42] hover:text-[#0B1F42] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Torna indietro</span>
                </button>
                <p className="text-xs text-slate-500">
                  {company === 'NUOVA 4M SRL' ? (
                    <>
                      La pratica sarà instradata a <strong>Maurizio Muffi</strong> (o, in alternativa,{' '}
                      <strong>Massimiliano Parenti</strong>) per la certificazione ufficiale.
                    </>
                  ) : (
                    <>
                      La pratica sarà inviata al <strong>Responsabile Usato</strong> per la
                      certificazione ufficiale del valore.
                    </>
                  )}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting || compressingSlot !== null || loadingExistingPhotos}
                className="px-6 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                {submitting
                  ? isEditMode
                    ? 'Salvataggio modifiche...'
                    : 'Salvataggio pratica...'
                  : loadingExistingPhotos
                    ? 'Caricamento foto...'
                    : isEditMode
                      ? 'Salva Modifiche'
                      : 'Invia Scheda in Certificazione'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
};
