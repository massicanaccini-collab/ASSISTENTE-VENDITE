# Security Specification: Suite Madre Gruppo Palmucci (Assistente Vendite + Certificazione Valore VGF)

## 1. Data Invariants
1. **Single-Entry Suite Madre RBAC & Zero Pre-Inserted Users**: Only the bootstrapped Super Admin (`massi.canaccini@gmail.com`, verified email) holds automatic `admin` authority. All other collaborators must be pre-registered by the Admin in `role_invites/{inviteId}` (with exact `role`, `allowedApps`, `canManageExcel`, `sede`) or explicitly activated by Admin in `users/{userId}`. Uninvited self-registrations are strictly sandboxed to `role: 'venditore'`, `active: false`, `allowedApps: []`, `canManageExcel: false` until approved by Admin.
2. **PII Isolation**: User emails and personal phone numbers live exclusively in `users/{userId}` and `role_invites/{inviteId}` (readable only by owner or Admin). `staff_directory/{userId}` stores only non-PII routing fields (`uid`, `displayName`, `role`, `sede`, `active`).
3. **Assistente Vendite Catalog Integrity**: Only verified Admins (`isAdmin()`) or explicitly granted Excel Managers can create/update/delete `brands/{brandId}`, `brands/{brandId}/tables/{formulaId}`, and `settings/dealership`. Authenticated dealership users can read brands and tables.
4. **VGF Request & Dual-Approval Integrity**: Active users with allowed roles (not `titolare` or `back_office`) can create `vgf_requests/{requestId}` only with `venditoreUid == request.auth.uid`, `stato == 'IN_ATTESA'`, `isUfficiale == false`, `congelato == false`, and both signatures pending. Only `resp_nuovo` (or `admin`) can sign `approvazioneNuovo`, only `resp_usato` (or `admin`) can sign `approvazioneUsato`, and `titolare` (or `admin`) can exclusively freeze/unfreeze `congelato`.
5. **Terminal State & Freeze Locking**: Once `vgf_requests/{requestId}` is frozen (`congelato == true`) or reaches terminal status (`CERTIFICATO` / `RESPINTO`), non-admin edits and signatures are blocked.
6. **Append-Only Audit Trail**: Records under `vgf_requests/{requestId}/audit_log/{logId}` are append-only (`update` and `delete` strictly forbidden) and Master-Gated against the parent `vgf_requests/{requestId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Role Escalation on Create (`users/{uid}`)**: Uninvited user attempts to create `users/{uid}` with `role: 'admin'` or `active: true` or `canManageExcel: true`. -> **PERMISSION_DENIED**
2. **Self-Role / Module Escalation on Update (`users/{uid}`)**: Seller attempts `update` on own `users/{uid}` changing `role`, `allowedApps`, `active`, or `canManageExcel`. -> **PERMISSION_DENIED**
3. **PII Scraping (`users/{otherUid}`)**: Non-admin user attempts `get` or `list` on `users` or `role_invites` for another user's email. -> **PERMISSION_DENIED**
4. **Unverified Admin Email Spoofing**: Token with `email: 'massi.canaccini@gmail.com'` and `email_verified: false` attempts admin write. -> **PERMISSION_DENIED**
5. **Non-Admin Excel Tampering (`brands/{brandId}/tables/L`)**: Seller attempts to write or delete a financing table. -> **PERMISSION_DENIED**
6. **VGF Identity Spoofing (`vgf_requests/{id}`)**: User creates a VGF request with `venditoreUid` set to another colleague's UID. -> **PERMISSION_DENIED**
7. **Pre-Approved VGF Creation**: User creates a VGF request with `stato: 'CERTIFICATO'` or `isUfficiale: true`. -> **PERMISSION_DENIED**
8. **Shadow Field Injection**: Payload includes an undeclared key (`bypassed: true`) on `users`, `role_invites`, `brands`, or `vgf_requests`. -> **PERMISSION_DENIED**
9. **ID Poisoning**: Document creation with path ID > 128 chars or path traversal chars (`../admin`). -> **PERMISSION_DENIED**
10. **Cross-Role VGF Sign-Off**: `resp_usato` attempts to sign `approvazioneNuovo`, or `venditore` attempts to sign either approval. -> **PERMISSION_DENIED**
11. **Terminal / Frozen VGF Tampering**: Non-admin attempts to update `vgfFinaleCertificato` on a `CERTIFICATO` or `congelato: true` request. -> **PERMISSION_DENIED**
12. **Audit Log Mutation**: Any user attempts `update` or `delete` on `vgf_requests/{id}/audit_log/{logId}` or creates an orphaned log for a non-existent request. -> **PERMISSION_DENIED**

## 3. Gestione e Certificazione Permuta Invariants & RBAC
7. **Open Seller Access & Strict Read-Only Roles**: All active logged-in Suite users can read `/tradeIns/{tradeInId}` and `/tradeIns/{tradeInId}/photos/{slotKey}`. Creating new trade-ins is allowed for sellers (`venditore`, `venditore_nuovo`, `venditore_usato`), `resp_nuovo`, `resp_usato`, and `admin`, while `back_office` and `titolare` are strictly denied creation (`PERMISSION_DENIED`).
8. **Exclusive Responsabile Usato Certification**: Transitioning `/tradeIns/{tradeInId}` from `IN ATTESA` to `CERTIFICATO` (with `certificateCode` matching `^PERM-[0-9]{4}-[A-Z0-9]{6}$`) is strictly restricted to `role == 'resp_usato'` ONLY — even `admin` (`massi.canaccini@gmail.com`), `titolare`, `back_office`, `resp_nuovo`, and sellers are strictly denied (`PERMISSION_DENIED`). Certification is also blocked while `isFrozen == true`.
9. **Exclusive Titolare Freeze/Unfreeze**: Freezing or unfreezing a trade-in (`isFrozen`, `frozenNote`, `frozenAt`, `frozenByName`) is strictly restricted to `role == 'titolare'` ONLY without modifying valuation fields.
10. **Photo Subcollection Atomicity & Immutability**: `/tradeIns/{tradeInId}/photos/{slotKey}` accepts only the 9 allowlisted slots (`frontale`, `retro`, `lato_sx`, `lato_dx`, `interni`, `targa`, `cruscotto`, `chilometri`, `libretto`), JPEG/PNG/WebP data URLs `<= 650000` bytes, and requires the parent `tradeIn` doc to exist (`exists` or `existsAfter`). Client deletes on `tradeIns` and `photos` are permanently denied.
11. **Permuta Adversarial Payloads**:
    - Admin (`massi.canaccini@gmail.com`) attempts to certify a `tradeIn` -> **PERMISSION_DENIED**
    - `titolare` or `back_office` attempts to create a `tradeIn` -> **PERMISSION_DENIED**
    - `resp_usato` attempts to certify a frozen `tradeIn` (`isFrozen: true`) -> **PERMISSION_DENIED**
    - Non-`titolare` attempts to freeze/unfreeze a `tradeIn` -> **PERMISSION_DENIED**
    - Seller creates pre-certified `tradeIn` (`status: 'CERTIFICATO'`) or spoofs `sellerUid` -> **PERMISSION_DENIED**
    - Orphaned photo write or photo slot outside the 9 allowlisted keys -> **PERMISSION_DENIED**

