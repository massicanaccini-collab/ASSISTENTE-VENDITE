# Security Specification — Gruppo Palmucci Certificazione Valore Permuta

## 1. Data Invariants
1. Every `tradeIns/{tradeInId}` document must have an ID matching `^[a-zA-Z0-9_\-]+$` (6–64 chars) matching its `id` field.
2. Newly created `tradeIns` documents must start in terminal-eligible state `'IN ATTESA'` with `certifiedValue == null`, `certificateCode == null`, `certifiedAt == null`, and `managerNotes == ''`.
3. `createdAt` and `updatedAt` on creation must strictly equal `request.time`.
4. `photoSlots` is strictly bounded (`size() <= 9`) and may only contain the 9 allowlisted slot keys (`frontale`, `retro`, `lato_sx`, `lato_dx`, `interni`, `targa`, `cruscotto`, `chilometri`, `libretto`), with `photoCount == photoSlots.size()`.
5. Subcollection `/tradeIns/{tradeInId}/photos/{slotKey}` documents may only use one of the 9 allowlisted `slotKey` names, must match `data.slot == slotKey`, must contain a valid JPEG/image data URL `<= 650000` bytes, and require the parent `tradeIn` document to exist (`exists` or `existsAfter`).
6. Updates to `/tradeIns/{tradeInId}` are restricted strictly to the certification transition (`existing().status == 'IN ATTESA'` -> `incoming().status == 'CERTIFICATO'`), modifying only `['status', 'certifiedValue', 'managerNotes', 'certificateCode', 'certifiedAt', 'updatedAt']`. Once `'CERTIFICATO'`, the document is terminally locked against further client writes.
7. Client deletes on `tradeIns` and `photos` are permanently denied (`allow delete: if false`).

## 2. Dirty Dozen Adversarial Payloads
1. **Pre-certified creation**: Create `tradeIns` with `status: 'CERTIFICATO'` -> `PERMISSION_DENIED`.
2. **Ghost field injection on create**: Create `tradeIns` with extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
3. **Client-forged timestamp on create**: Create `tradeIns` with `createdAt` != `request.time` -> `PERMISSION_DENIED`.
4. **Invalid purchaseType**: Create `tradeIns` with `purchaseType: 'Noleggio'` -> `PERMISSION_DENIED`.
5. **Oversized string DoS**: Create `tradeIns` with `conditionNotes` > 1200 chars -> `PERMISSION_DENIED`.
6. **Unbounded photoSlots array**: Create `tradeIns` with 10 entries or unknown slot `'motore'` in `photoSlots` -> `PERMISSION_DENIED`.
7. **Invalid document ID poisoning**: Create `tradeIns` with ID containing spaces or > 64 chars -> `PERMISSION_DENIED`.
8. **Orphaned photo write**: Write `/tradeIns/nonexistent/photos/frontale` without parent document -> `PERMISSION_DENIED`.
9. **Invalid photo slot key**: Write `/tradeIns/{id}/photos/invalid_slot` -> `PERMISSION_DENIED`.
10. **Photo payload > 650KB / non-data-url**: Write photo with `dataUrl: 'javascript:alert(1)'` -> `PERMISSION_DENIED`.
11. **Re-certifying / tampering terminal state**: Update `tradeIns` where `existing().status == 'CERTIFICATO'` -> `PERMISSION_DENIED`.
12. **Mutating immutable fields during certification**: Update `proposedValue` or `licensePlate` during certification -> `PERMISSION_DENIED`.
