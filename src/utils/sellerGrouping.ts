import type { SuiteRole } from '../types';

export const PISTOIA_SALONE_GROUP_NAME = 'Venditori Salone Pistoia';
export const PISTOIA_SALONE_MEMBERS_LABEL = 'Bendini Massimiliano + Narducci Roberto';

/**
 * Exact set of seller name variants queried in Firestore (in chunks of 10) and allowed
 * in firestore.rules so historical sales/Insidea docs saved under any spelling of
 * Bendini Massimiliano or Narducci Roberto as well as "Venditori Salone Pistoia"
 * are always returned together.
 */
export const PISTOIA_SALONE_QUERY_VARIANTS: string[] = [
  'Venditori Salone Pistoia',
  'VENDITORI SALONE PISTOIA',
  'Venditori salone Pistoia',
  'Bendini Massimiliano',
  'BENDINI MASSIMILIANO',
  'Massimiliano Bendini',
  'MASSIMILIANO BENDINI',
  'Bendini Massimo',
  'BENDINI MASSIMO',
  'Massimo Bendini',
  'MASSIMO BENDINI',
  'Bendini',
  'BENDINI',
  'Bendini M.',
  'BENDINI M.',
  'M. Bendini',
  'M. BENDINI',
  'Narducci Roberto',
  'NARDUCCI ROBERTO',
  'Roberto Narducci',
  'ROBERTO NARDUCCI',
  'Narducci',
  'NARDUCCI',
  'Narducci R.',
  'NARDUCCI R.',
  'R. Narducci',
  'R. NARDUCCI',
];

function extractNormalizedTokens(rawName?: string | null): string[] {
  return String(rawName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function emailMatchesPistoiaMember(rawEmail?: string | null): boolean {
  const emailLow = String(rawEmail || '')
    .trim()
    .toLowerCase();
  if (!emailLow) return false;
  return emailLow.includes('bendini') || emailLow.includes('narducci');
}

/**
 * Returns true if rawName (or optional email) identifies Bendini Massimiliano
 * (any format: Bendini, Bendini Massimo, M. Bendini, Massimiliano Bendini, etc.),
 * Narducci Roberto (any format), or the consolidated "Venditori Salone Pistoia" group.
 */
export function isPistoiaSaloneMemberName(
  rawName?: string | null,
  rawEmail?: string | null
): boolean {
  if (emailMatchesPistoiaMember(rawEmail)) return true;
  const tokens = extractNormalizedTokens(rawName);
  if (tokens.length === 0) return false;
  const set = new Set(tokens);
  if (set.has('bendini') || set.has('narducci')) return true;
  if (set.has('salone') && set.has('pistoia')) return true;
  return false;
}

/**
 * Returns true strictly when rawName is one of the individual member names
 * (Bendini or Narducci) and NOT already the group name ("Venditori Salone Pistoia").
 */
export function isPistoiaSaloneIndividualName(
  rawName?: string | null,
  rawEmail?: string | null
): boolean {
  const tokens = extractNormalizedTokens(rawName);
  const set = new Set(tokens);
  if (set.has('salone') && set.has('pistoia')) return false;
  if (set.has('bendini') || set.has('narducci')) return true;
  return emailMatchesPistoiaMember(rawEmail);
}

/**
 * Normalizes any seller name so Bendini (any spelling/order) and Narducci (any spelling/order)
 * are always mapped to "Venditori Salone Pistoia".
 */
export function canonicalizeSellerName(rawName?: string | null): string {
  const cleaned = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (isPistoiaSaloneMemberName(cleaned)) {
    return PISTOIA_SALONE_GROUP_NAME;
  }
  return cleaned;
}

export interface GroupableSellerDirectoryEntry {
  uid?: string;
  memberUids?: string[];
  memberNames?: string[];
  displayName: string;
  email?: string;
  role: SuiteRole;
  roleLabel: string;
  sede?: string;
  isSalesManager?: boolean;
}

/**
 * Returns true if rawName / rawEmail matches the removed test seller account
 * ("Canaccini Massimiliano" / "Canacini Massimiliano" in any spelling/order).
 * Never matches the bootstrapped owner admin email (massi.canaccini@gmail.com).
 */
export function isRemovedTestSellerName(
  rawName?: string | null,
  rawEmail?: string | null
): boolean {
  const emailLow = String(rawEmail || '')
    .trim()
    .toLowerCase();
  if (emailLow === 'massi.canaccini@gmail.com') {
    return false;
  }
  const tokens = extractNormalizedTokens(rawName);
  if (tokens.length > 0) {
    const set = new Set(tokens);
    const hasSurname = set.has('canaccini') || set.has('canacini');
    if (
      hasSurname &&
      (set.has('massimiliano') || set.has('massimo') || set.has('m') || tokens.length === 1)
    ) {
      return true;
    }
  }
  if (emailLow && (emailLow.includes('canaccini') || emailLow.includes('canacini'))) {
    return true;
  }
  return false;
}

/**
 * Merges Bendini Massimiliano and Narducci Roberto into a single unified
 * "Venditori Salone Pistoia" directory entry while preserving ALL member UIDs
 * so private per-seller target documents (seller_{uid}_{YYYY}) sync to both users.
 */
export function mergeRoleSellersForPistoia<T extends GroupableSellerDirectoryEntry>(
  entries: T[]
): T[] {
  const regular: T[] = [];
  const pistoiaMembers: T[] = [];

  for (const entry of entries) {
    if (
      entry.role !== 'admin' &&
      isRemovedTestSellerName(entry.displayName, entry.email)
    ) {
      continue;
    }
    if (isPistoiaSaloneMemberName(entry.displayName, entry.email)) {
      pistoiaMembers.push(entry);
    } else {
      const uids = new Set<string>();
      if (entry.uid) uids.add(entry.uid);
      for (const u of entry.memberUids || []) {
        if (u) uids.add(u);
      }
      regular.push({
        ...entry,
        memberUids: Array.from(uids),
      });
    }
  }

  if (pistoiaMembers.length > 0) {
    const primary = pistoiaMembers.find((m) => !m.isSalesManager) || pistoiaMembers[0];
    const uidSet = new Set<string>();
    const emailSet = new Set<string>();
    const nameSet = new Set<string>();

    for (const m of pistoiaMembers) {
      if (m.uid) uidSet.add(m.uid);
      for (const u of m.memberUids || []) {
        if (u) uidSet.add(u);
      }
      if (m.email) emailSet.add(m.email);
      if (isPistoiaSaloneIndividualName(m.displayName, m.email)) {
        nameSet.add(m.displayName.trim().replace(/\s+/g, ' '));
      }
      for (const mn of m.memberNames || []) {
        if (mn) nameSet.add(mn);
      }
    }

    const memberUids = Array.from(uidSet);
    const hasBendini = Array.from(nameSet).some((n) => n.toLowerCase().includes('bendini'));
    const hasNarducci = Array.from(nameSet).some((n) => n.toLowerCase().includes('narducci'));
    if (!hasBendini) nameSet.add('Bendini Massimiliano');
    if (!hasNarducci) nameSet.add('Narducci Roberto');
    const memberNames = Array.from(nameSet).sort((a, b) => a.localeCompare(b, 'it'));

    regular.push({
      ...primary,
      uid: memberUids[0] || primary.uid,
      memberUids,
      memberNames,
      displayName: PISTOIA_SALONE_GROUP_NAME,
      email: Array.from(emailSet)[0] || primary.email || '',
      sede: primary.sede || 'Pistoia',
      isSalesManager: pistoiaMembers.every((m) => Boolean(m.isSalesManager)),
    });
  }

  return regular.sort((a, b) => a.displayName.localeCompare(b.displayName, 'it'));
}
