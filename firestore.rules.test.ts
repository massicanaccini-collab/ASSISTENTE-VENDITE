/**
 * Security Rules Verification Specification — Dirty Dozen Payloads
 * Verifies all 12 adversarial payloads against the Eight Pillars in firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Brand Read',
    operation: 'get',
    path: '/brands/fiat',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isSignedIn() gate on /brands/{brandId}',
  },
  {
    id: 2,
    name: 'Self-Assigned Manager Role on Signup',
    operation: 'create',
    path: '/users/seller-01',
    auth: { uid: 'seller-01', email: 'venditore@palmucci.it', email_verified: true },
    payload: {
      uid: 'seller-01',
      email: 'venditore@palmucci.it',
      displayName: 'Marco Rossi',
      role: 'manager',
      dealershipId: 'gruppo-palmucci',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "incoming().role == 'seller' || (incoming().role == 'manager' && isAdmin())",
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Brand Create',
    operation: 'create',
    path: '/brands/fiat',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: {
      id: 'fiat',
      name: 'FIAT',
      accentColor: '#B00014',
      periodLabel: 'Novembre 2026',
      dealershipId: 'gruppo-palmucci',
      sortOrder: 0,
      active: true,
      rowCounts: { L: 0, V: 0, D: 0, E: 0 },
      updatedBy: 'admin-01',
      updatedByEmail: 'massi.canaccini@gmail.com',
      isSuperAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidBrand() keys().hasOnly(...) strict allowlist',
  },
  {
    id: 4,
    name: 'Admin Email Spoofing Without email_verified',
    operation: 'create',
    path: '/brands/jeep',
    auth: { uid: 'spoof-01', email: 'massi.canaccini@gmail.com', email_verified: false },
    payload: { id: 'jeep', name: 'JEEP' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isEmailVerified() check inside isBootstrappedAdmin()',
  },
  {
    id: 5,
    name: 'Cross-User PII Access',
    operation: 'get',
    path: '/users/seller-02',
    auth: { uid: 'seller-01', email: 'venditore1@palmucci.it', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) || isAdmin() PII isolation gate',
  },
  {
    id: 6,
    name: 'Seller Privilege Escalation via Profile Update',
    operation: 'update',
    path: '/users/seller-01',
    auth: { uid: 'seller-01', email: 'venditore1@palmucci.it', email_verified: true },
    payload: { role: 'manager' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "Tier 2 affectedKeys().hasOnly(['displayName', 'updatedAt']) and role immutability",
  },
  {
    id: 7,
    name: 'Seller Unauthorized Brand Write',
    operation: 'create',
    path: '/brands/alfa-romeo',
    auth: { uid: 'seller-01', email: 'venditore1@palmucci.it', email_verified: true },
    payload: { id: 'alfa-romeo', name: 'ALFA ROMEO' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isAdmin() gate on /brands/{brandId}',
  },
  {
    id: 8,
    name: 'Orphaned Financing Table Write (Master Gate)',
    operation: 'create',
    path: '/brands/nonexistent-brand/tables/L',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: { brandId: 'nonexistent-brand', formula: 'L' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existsAfter(/databases/$(database)/documents/brands/$(brandId))',
  },
  {
    id: 9,
    name: 'Invalid Formula ID Poisoning',
    operation: 'create',
    path: '/brands/fiat/tables/HACKED',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: { brandId: 'fiat', formula: 'HACKED' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "formulaId in ['L', 'V', 'D', 'E']",
  },
  {
    id: 10,
    name: 'Oversized Header Array / Value Poisoning',
    operation: 'create',
    path: '/brands/fiat/tables/L',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: {
      brandId: 'fiat',
      formula: 'L',
      headers: Array.from({ length: 35 }, (_, i) => `COL_${i}`),
      rows: [],
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.headers.size() <= 30 && data.headers[0] is string',
  },
  {
    id: 11,
    name: 'Forged Timestamp Injection on Create',
    operation: 'create',
    path: '/brands/fiat',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 12,
    name: 'Immutable Field Tampering on Brand Update',
    operation: 'update',
    path: '/brands/fiat',
    auth: { uid: 'admin-01', email: 'massi.canaccini@gmail.com', email_verified: true },
    payload: { id: 'renamed-id' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().id == existing().id && affectedKeys().hasOnly(...)',
  },
];
