# Security Specification — Gruppo Palmucci F&I Portal

## 1. Data Invariants
1. **Default Deny**: All unspecified paths under `/databases/{database}/documents` are denied for both reads and writes.
2. **PII Isolation**: `/users/{userId}` documents contain user email addresses and names. Only the owning user (`request.auth.uid == userId`) or a verified F&I Manager admin may read a user profile. Non-admins cannot list `/users`.
3. **Zero Self-Assigned Roles**: On `/users/{userId}` creation, a non-admin user MUST only set `role == 'seller'` and MUST NOT modify `role`, `uid`, `email`, `dealershipId`, or `createdAt` on update.
4. **Trusted Admin RBAC**: Admin privileges are verified strictly via bootstrapped verified admin email (`massi.canaccini@gmail.com` with `email_verified == true`) OR existence of `/admins/$(request.auth.uid)` (with `email_verified == true`).
5. **Master Gate Relational Integrity**: Every `/brands/{brandId}/tables/{formulaId}` document MUST belong to an existing parent `/brands/{brandId}` document, with `formulaId in ['L', 'V', 'D', 'E']` and `incoming().brandId == brandId`.
6. **Strict Schema & Size Guards**: Every string field has a `.size()` limit; every array (`headers <= 30`, `rows <= 1500`) has strict size and element type checks; every document ID is validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).
7. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps MUST equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` MUST equal `request.time` on update.
8. **Secure List Queries**: `allow list` rules explicitly enforce `resource.data` predicates (`resource.data.dealershipId == 'gruppo-palmucci'` for brands/tables, `resource.data.uid == request.auth.uid` for user profiles) without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Brand Read**: `GET /brands/fiat` with `auth = null`.
2. **Self-Assigned Manager Role**: `CREATE /users/{uid}` by non-admin with `{ role: 'manager', ... }`.
3. **Shadow Field Injection (Ghost Field)**: `CREATE /brands/fiat` by admin including an extra undeclared field `{ isSuperAdmin: true }`.
4. **Email Spoofing Without Verification**: `CREATE /brands/fiat` with `token.email = 'massi.canaccini@gmail.com'` and `token.email_verified = false`.
5. **Cross-User PII Access**: `GET /users/{otherUid}` by a regular seller (`sellerUid != otherUid`).
6. **Seller Privilege Escalation via Profile Update**: `UPDATE /users/{sellerUid}` attempting to change `role` from `'seller'` to `'manager'`.
7. **Seller Brand Creation**: `CREATE /brands/jeep` by an authenticated non-admin seller.
8. **Orphaned Table Write (Master Gate Bypass)**: `CREATE /brands/nonexistent/tables/L` by admin when `/brands/nonexistent` does not exist.
9. **Invalid Formula ID Poisoning**: `CREATE /brands/fiat/tables/INVALID_FORMULA` (not in `['L','V','D','E']`).
10. **Oversized Header Array / Value Poisoning**: `CREATE /brands/fiat/tables/L` with `headers` containing 35 elements or non-string first element.
11. **Forged Timestamp Injection**: `CREATE /brands/fiat` with client-supplied past timestamp (`createdAt != request.time`).
12. **Immutable Field Tampering**: `UPDATE /brands/fiat` attempting to alter `createdAt` or `id`.
