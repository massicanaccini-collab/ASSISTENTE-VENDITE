import { doc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from 'firebase/firestore';
import {
  DEFAULT_RIEPILOGO_SCONTI_CATALOG,
  sanitizeRiepilogoScontiCatalog,
} from '../constants/riepilogoScontiCatalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { RiepilogoScontiCatalogDoc } from '../types';

const CATALOG_COLLECTION = 'riepilogo_sconti_settings';
const CATALOG_DOC_ID = 'default';

export function subscribeRiepilogoScontiCatalog(
  onUpdate: (catalog: RiepilogoScontiCatalogDoc) => void
): Unsubscribe {
  const ref = doc(db, CATALOG_COLLECTION, CATALOG_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_RIEPILOGO_SCONTI_CATALOG);
        return;
      }
      const raw = snap.data() as Partial<RiepilogoScontiCatalogDoc>;
      const sanitized = sanitizeRiepilogoScontiCatalog(raw);
      onUpdate({
        ...sanitized,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
        updatedAt: raw.updatedAt,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `${CATALOG_COLLECTION}/${CATALOG_DOC_ID}`);
      } catch {
        // Fallback to defaults gracefully if temporarily unavailable
      }
      onUpdate(DEFAULT_RIEPILOGO_SCONTI_CATALOG);
    }
  );
}

export async function saveRiepilogoScontiCatalog(
  catalog: Omit<RiepilogoScontiCatalogDoc, 'updatedBy' | 'updatedAt'>,
  actorUid: string
): Promise<void> {
  const ref = doc(db, CATALOG_COLLECTION, CATALOG_DOC_ID);
  const sanitized = sanitizeRiepilogoScontiCatalog(catalog);
  try {
    await setDoc(ref, {
      ...sanitized,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${CATALOG_COLLECTION}/${CATALOG_DOC_ID}`);
  }
}
