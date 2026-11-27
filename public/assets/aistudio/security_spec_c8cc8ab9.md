# Security Specification: Certificato Valore VGF

## 1. Data Invariants
1. **Identity Integrity**: Un utente può creare il proprio profilo `users/{userId}` solo se `userId == request.auth.uid`, con `email_verified == true`, e non può auto-assegnarsi un ruolo privilegiato (`resp_nuovo`, `resp_usato`, `back_office`, `titolare`, `admin`), salvo l'admin bootstrap verificato (`massi.canaccini@gmail.com`) o un invito pre-registrato verificato (`role_invites`).
2. **PII Isolation**: L'email utente e i numeri telefonici personali sono salvati esclusivamente in `users/{userId}` e `role_invites/{inviteId}`, accessibili solo al proprietario (`isOwner(userId)`) o all'amministratore (`isAdmin()`). La collezione `staff_directory/{userId}` non contiene mai campi PII. I due soli recapiti operativi aziendali dei confermatori (`whatsapp_confermatori/nuovo` e `whatsapp_confermatori/usato`) sono accessibili via `get` esclusivamente allo staff attivo verificato (`allow list: if false`) e modificabili solo da `admin` o dal rispettivo responsabile (`resp_nuovo` / `resp_usato`).
3. **VGF Creation Integrity**: Solo un utente autenticato e verificato (non `titolare` e non `back_office`) può creare una pratica `vgf_requests/{requestId}`, impostando obbligatoriamente `venditoreUid == request.auth.uid`, `stato == 'IN_ATTESA'`, `congelato == false` ed entrambe le firme iniziali in stato `'IN_ATTESA'`.
4. **Role-Segmented Sign-off & Modification**: Solo `resp_nuovo` può firmare `approvazioneNuovo` e solo `resp_usato` può firmare `approvazioneUsato`. Entrambi i responsabili possono modificare i parametri della pratica prima della chiusura, azzerando le firme per nuova validazione. `titolare` può solo visualizzare e congelare/scongelare la pratica (`congelato`), senza poter modificare importi o firme. `back_office` è strettamente di sola visualizzazione.
5. **Terminal State & Freeze Locking**: Quando `vgf_requests/{requestId}` è congelata (`congelato == true`) o raggiunge `stato == 'CERTIFICATO'` o `'RESPINTO'`, nessun utente può modificare o firmare la pratica (salvo sblocco del `titolare` o controllo `admin`).
6. **Audit Log Immutability**: I record in `vgf_requests/{requestId}/audit_log/{logId}` sono append-only (`update` e `delete` sempre vietati) e legati tramite `get()` alla pratica padre.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Role Escalation on Create (`users/{uid}`)**: Utente standard tenta di creare `users/{uid}` con `{ role: 'admin' }`. -> **PERMISSION_DENIED**
2. **Self-Role Escalation on Update (`users/{uid}`)**: Venditore tenta `update` su `users/{uid}` modificando `role` in `'resp_nuovo'`. -> **PERMISSION_DENIED**
3. **PII Scraping (`users/{otherUid}`)**: Venditore tenta `get` o `list` su `users` per leggere le email dei colleghi. -> **PERMISSION_DENIED**
4. **Unverified Email Spoofing**: Richiesta con token `email_verified: false` anche se email corrisponde all'admin. -> **PERMISSION_DENIED**
5. **Identity Spoofing on VGF Create**: Venditore A tenta di creare `vgf_requests/{id}` con `venditoreUid: 'venditore_B'`. -> **PERMISSION_DENIED**
6. **Pre-Approved VGF Creation**: Venditore tenta di creare `vgf_requests/{id}` già con `stato: 'CERTIFICATO'` o `approvazioneNuovo.stato: 'APPROVATO'`. -> **PERMISSION_DENIED**
7. **Shadow Field Injection**: Payload di creazione `vgf_requests` con campo extra nascosto `{ isBypassed: true }`. -> **PERMISSION_DENIED**
8. **ID Poisoning**: Creazione documento con ID lungo > 128 caratteri o con caratteri non ammessi (`../admin`). -> **PERMISSION_DENIED**
9. **Cross-Role Sign-off**: `resp_usato` tenta di modificare `approvazioneNuovo` o venditore tenta di modificare `approvazioneUsato`. -> **PERMISSION_DENIED**
10. **Terminal State Tampering**: Tentativo di modificare `vgfFinaleCertificato` o `stato` su una pratica già `'CERTIFICATO'`. -> **PERMISSION_DENIED**
11. **Value Poisoning**: Tentativo di aggiornare `vgfProposto` a `-5000` o `prezzoListino` a `0`, o stringhe > maxLength. -> **PERMISSION_DENIED**
12. **Audit Log Tampering / Orphan**: Tentativo di `update`/`delete` su `audit_log/{logId}` o creazione con `actorUid` falsificato. -> **PERMISSION_DENIED**
