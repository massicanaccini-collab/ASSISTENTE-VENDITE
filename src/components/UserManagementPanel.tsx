import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_SUITE_APPS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  SEDI_OPTIONS,
  SUITE_APP_META,
  SUITE_ROLE_META,
  SUITE_ROLE_ORDER,
} from '../constants/packages';
import {
  createOrUpdateRoleInvite,
  deleteManagedUser,
  deleteRoleInvite,
  isBootstrappedAdminEmail,
  updateManagedUser,
} from '../services/firestoreService';
import type { RoleInviteDoc, SuiteAppId, SuiteRole, UserProfileDoc } from '../types';

interface UserManagementPanelProps {
  users: UserProfileDoc[];
  invites: RoleInviteDoc[];
  currentAdminEmail: string;
}

export const UserManagementPanel: React.FC<UserManagementPanelProps> = ({
  users,
  invites,
  currentAdminEmail,
}) => {
  // New Invite / Pre-Authorization Form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteSede, setInviteSede] = useState(SEDI_OPTIONS[0]);
  const [inviteTelefono, setInviteTelefono] = useState('');
  const [inviteRole, setInviteRole] = useState<SuiteRole>('venditore_nuovo');
  const [inviteApps, setInviteApps] = useState<SuiteAppId[]>(
    SUITE_ROLE_META.venditore_nuovo.defaultApps
  );
  const [inviteExcel, setInviteExcel] = useState(false);
  const [editingInviteId, setEditingInviteId] = useState<string | null>(null);

  // Edit Existing User Modal State
  const [editingUser, setEditingUser] = useState<UserProfileDoc | null>(null);
  const [editName, setEditName] = useState('');
  const [editSede, setEditSede] = useState(SEDI_OPTIONS[0]);
  const [editTelefono, setEditTelefono] = useState('');
  const [editRole, setEditRole] = useState<SuiteRole>('venditore');
  const [editApps, setEditApps] = useState<SuiteAppId[]>([]);
  const [editExcel, setEditExcel] = useState(false);
  const [editActive, setEditActive] = useState(true);

  // Delete confirmation modal
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfileDoc | null>(null);
  const [confirmDeleteInvite, setConfirmDeleteInvite] = useState<RoleInviteDoc | null>(null);

  // Filters & Feedback
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const registeredEmailSet = useMemo(
    () => new Set(users.map((u) => u.email.toLowerCase())),
    [users]
  );

  const pendingInvites = useMemo(
    () => invites.filter((inv) => !registeredEmailSet.has(inv.email.toLowerCase())),
    [invites, registeredEmailSet]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.sede.toLowerCase().includes(q) ||
        (SUITE_ROLE_META[u.role]?.label || u.role).toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const pendingUsersCount = useMemo(() => users.filter((u) => !u.active).length, [users]);

  const handleRoleChangeInForm = (role: SuiteRole) => {
    setInviteRole(role);
    const defaults = SUITE_ROLE_META[role];
    setInviteApps([...defaults.defaultApps]);
    setInviteExcel(defaults.defaultCanManageExcel);
  };

  const toggleInviteApp = (appId: SuiteAppId) => {
    setInviteApps((prev) =>
      prev.includes(appId) ? prev.filter((a) => a !== appId) : [...prev, appId]
    );
  };

  const toggleEditApp = (appId: SuiteAppId) => {
    setEditApps((prev) =>
      prev.includes(appId) ? prev.filter((a) => a !== appId) : [...prev, appId]
    );
  };

  const resetInviteForm = () => {
    setEditingInviteId(null);
    setInviteEmail('');
    setInviteName('');
    setInviteSede(SEDI_OPTIONS[0]);
    setInviteTelefono('');
    setInviteRole('venditore_nuovo');
    setInviteApps([...SUITE_ROLE_META.venditore_nuovo.defaultApps]);
    setInviteExcel(false);
  };

  const handleSubmitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);

    try {
      const cleanEmail = inviteEmail.trim().toLowerCase();
      const isInviteDirAmm =
        inviteRole === 'direttore_amministrativo' ||
        inviteRole === 'direttore_amministrativo_nuova4m';
      const isInviteReadOnlyOrBdc = isInviteDirAmm || inviteRole === 'referente_bdc';
      const resolvedInviteApps: SuiteAppId[] =
        inviteRole === 'admin' || isInviteDirAmm
          ? ALL_SUITE_APPS
          : inviteRole === 'referente_bdc'
            ? []
            : inviteApps;
      const resolvedInviteExcel =
        inviteRole === 'admin' ? true : isInviteReadOnlyOrBdc ? false : inviteExcel;

      // If user already exists in /users, update their user record directly!
      const existingUser = users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existingUser && !editingInviteId) {
        await updateManagedUser(existingUser, {
          displayName: inviteName.trim() || existingUser.displayName,
          role: inviteRole,
          sede: inviteSede,
          allowedApps: resolvedInviteApps,
          canManageExcel: resolvedInviteExcel,
          active: true,
          telefono: inviteTelefono,
        });
        setFeedback({
          type: 'success',
          text: `Profilo già registrato (${cleanEmail}) aggiornato e attivato con ruolo ${SUITE_ROLE_META[inviteRole].shortLabel}.`,
        });
        resetInviteForm();
        return;
      }

      await createOrUpdateRoleInvite({
        id: editingInviteId || undefined,
        email: cleanEmail,
        displayName: inviteName,
        role: inviteRole,
        sede: inviteSede,
        allowedApps: resolvedInviteApps,
        canManageExcel: resolvedInviteExcel,
        telefono: inviteTelefono,
      });

      setFeedback({
        type: 'success',
        text: editingInviteId
          ? `Pre-autorizzazione aggiornata per ${cleanEmail}.`
          : `Utenza pre-autorizzata per ${cleanEmail}. Al primo accesso nella Suite riceverà automaticamente ruolo ${SUITE_ROLE_META[inviteRole].shortLabel} e moduli configurati.`,
      });
      resetInviteForm();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nel salvataggio autorizzazione.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openEditUserModal = (user: UserProfileDoc) => {
    setEditingUser(user);
    setEditName(user.displayName);
    setEditSede(user.sede || SEDI_OPTIONS[0]);
    setEditTelefono(user.telefono || '');
    setEditRole(user.role);
    setEditApps(user.allowedApps || []);
    setEditExcel(Boolean(user.canManageExcel));
    setEditActive(Boolean(user.active));
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    setFeedback(null);
    try {
      const isEditDirAmm =
        editRole === 'direttore_amministrativo' ||
        editRole === 'direttore_amministrativo_nuova4m';
      const isEditReadOnlyOrBdc = isEditDirAmm || editRole === 'referente_bdc';
      const resolvedEditApps: SuiteAppId[] =
        editRole === 'admin' || isEditDirAmm
          ? ALL_SUITE_APPS
          : editRole === 'referente_bdc'
            ? []
            : editApps;
      const resolvedEditExcel =
        editRole === 'admin' ? true : isEditReadOnlyOrBdc ? false : editExcel;

      await updateManagedUser(editingUser, {
        displayName: editName,
        role: editRole,
        sede: editSede,
        allowedApps: resolvedEditApps,
        canManageExcel: resolvedEditExcel,
        active: editActive,
        telefono: editTelefono,
      });
      setFeedback({
        type: 'success',
        text: `Permessi aggiornati in tempo reale per ${editName || editingUser.email}.`,
      });
      setEditingUser(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore aggiornamento utente.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleQuickApproveUser = async (user: UserProfileDoc) => {
    setBusy(true);
    setFeedback(null);
    try {
      const defaults = SUITE_ROLE_META[user.role] || SUITE_ROLE_META.venditore;
      await updateManagedUser(user, {
        displayName: user.displayName,
        role: user.role,
        sede: user.sede || SEDI_OPTIONS[0],
        allowedApps: user.allowedApps.length > 0 ? user.allowedApps : [...defaults.defaultApps],
        canManageExcel: user.canManageExcel,
        active: true,
        telefono: user.telefono || '',
      });
      setFeedback({
        type: 'success',
        text: `Account ${user.displayName} attivato con successo.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore attivazione account.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteManagedUser(confirmDeleteUser);
      setFeedback({
        type: 'success',
        text: `Utenza ${confirmDeleteUser.email} rimossa dalla Suite.`,
      });
      setConfirmDeleteUser(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante la rimozione.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteInvite = async () => {
    if (!confirmDeleteInvite) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteRoleInvite(confirmDeleteInvite.id);
      setFeedback({
        type: 'success',
        text: `Pre-autorizzazione per ${confirmDeleteInvite.email} eliminata.`,
      });
      setConfirmDeleteInvite(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore eliminazione invito.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header Plate */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/90">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Gestione Centralizzata Suite Madre · {currentAdminEmail}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Utenze, Ruoli e Accessi Moduli
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Autorizza i collaboratori per email e imposta in un solo punto ruolo, sede, moduli
              abilitati e permessi di modifica Excel. Nessun utente è pre-caricato di default.
            </p>
          </div>

          <div className="flex items-center gap-6 shrink-0 text-right">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Utenze Attive
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums">
                {users.filter((u) => u.active).length}
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                In Attesa
              </div>
              <div
                className={`font-display text-2xl font-extrabold tabular-nums ${
                  pendingUsersCount > 0 ? 'text-[#B00014]' : 'text-slate-400'
                }`}
              >
                {pendingUsersCount}
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pre-Autorizzati
              </div>
              <div className="font-display text-2xl font-extrabold text-slate-700 tabular-nums">
                {pendingInvites.length}
              </div>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-5 p-3.5 rounded-lg border text-xs leading-relaxed flex items-start justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              )}
              <span className="font-medium">{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Authorize New User Form */}
        <form onSubmit={handleSubmitInvite} className="mt-6 p-5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#B00014]" />
              <h2 className="font-display font-bold text-sm text-[#0B1F42]">
                {editingInviteId
                  ? 'Modifica Pre-Autorizzazione Utenza'
                  : 'Autorizza Nuova Utenza (Pre-Registrazione)'}
              </h2>
            </div>
            {editingInviteId && (
              <button
                type="button"
                onClick={resetInviteForm}
                className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
              >
                Annulla modifica
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                Email Aziendale *
              </label>
              <input
                type="email"
                required
                disabled={Boolean(editingInviteId)}
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="collaboratore@palmucci.it"
                maxLength={254}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                Nome e Cognome *
              </label>
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Es. Luca Bianchi"
                maxLength={120}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                Ruolo Operativo *
              </label>
              <select
                value={inviteRole}
                onChange={(e) => handleRoleChangeInForm(e.target.value as SuiteRole)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                {SUITE_ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {SUITE_ROLE_META[r].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">Sede</label>
              <select
                value={inviteSede}
                onChange={(e) => setInviteSede(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
              >
                {SEDI_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end pt-1">
            <div className="lg:col-span-9 space-y-2">
              <span className="block text-xs font-semibold text-[#0B1F42]">
                Moduli e Permessi Abilitati
              </span>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {ALL_SUITE_APPS.map((appId) => {
                  const isInviteDirAmm =
                    inviteRole === 'direttore_amministrativo' ||
                    inviteRole === 'direttore_amministrativo_nuova4m';
                  const lockedApps =
                    inviteRole === 'admin' || isInviteDirAmm || inviteRole === 'referente_bdc';
                  const checked =
                    inviteRole === 'admin' || isInviteDirAmm
                      ? true
                      : inviteRole === 'referente_bdc'
                        ? false
                        : inviteApps.includes(appId);
                  return (
                    <label
                      key={appId}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={lockedApps}
                        onChange={() => toggleInviteApp(appId)}
                        className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
                      />
                      <span>{SUITE_APP_META[appId].shortLabel}</span>
                    </label>
                  );
                })}

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#B00014] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      inviteRole === 'admin'
                        ? true
                        : inviteRole === 'direttore_amministrativo' ||
                            inviteRole === 'direttore_amministrativo_nuova4m' ||
                            inviteRole === 'referente_bdc'
                          ? false
                          : inviteExcel
                    }
                    disabled={
                      inviteRole === 'admin' ||
                      inviteRole === 'direttore_amministrativo' ||
                      inviteRole === 'direttore_amministrativo_nuova4m' ||
                      inviteRole === 'referente_bdc'
                    }
                    onChange={(e) => setInviteExcel(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#B00014] focus:ring-[#B00014]"
                  />
                  <span>Gestione Excel Listini</span>
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                {SUITE_ROLE_META[inviteRole].description}
              </p>
            </div>

            <div className="lg:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {busy
                  ? 'Salvataggio...'
                  : editingInviteId
                    ? 'Salva Modifica'
                    : 'Autorizza Collaboratore'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Registered & Pending Users Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
        <div className="p-5 border-b border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0B1F42]" />
            <h2 className="font-display font-bold text-base text-[#0B1F42]">
              Collaboratori Registrati ({users.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca nome, email, ruolo o sede..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F42]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse text-left">
            <thead>
              <tr className="bg-[#0B1F42] text-slate-50">
                <th className="py-2.5 px-4 font-semibold">Collaboratore</th>
                <th className="py-2.5 px-3 font-semibold">Ruolo &amp; Sede</th>
                <th className="py-2.5 px-3 font-semibold">Moduli Abilitati</th>
                <th className="py-2.5 px-3 font-semibold">Stato</th>
                <th className="py-2.5 px-4 font-semibold text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredUsers.map((u) => {
                const isOwner = isBootstrappedAdminEmail(u.email);
                const roleLabel = SUITE_ROLE_META[u.role]?.shortLabel || u.role;
                const appsText =
                  u.allowedApps && u.allowedApps.length > 0
                    ? u.allowedApps.map((a) => SUITE_APP_META[a]?.shortLabel || a).join(' · ')
                    : 'Nessun modulo';
                return (
                  <tr
                    key={u.uid}
                    className={`hover:bg-slate-50 ${!u.active ? 'bg-amber-50/40' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0B1F42]">{u.displayName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">
                        {isOwner ? 'F&I Manager (Principale)' : roleLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {u.sede}
                        {u.canManageExcel ? ' · Gestione Excel' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 max-w-xs">{appsText}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {u.active ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-600" />
                          Attivo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          In attesa / Sospeso
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!u.active && !isOwner && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQuickApproveUser(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-[11px] font-semibold cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Attiva
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditUserModal(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0B1F42] rounded-md text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Modifica
                        </button>
                        {!isOwner && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteUser(u)}
                            title="Elimina utenza"
                            className="p-1.5 text-slate-400 hover:text-[#B00014] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Nessun collaboratore trovato.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pre-Authorized Invites Pending First Login */}
      {pendingInvites.length > 0 && (
        <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
          <div className="p-5 border-b border-slate-200/90 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0B1F42]" />
              <h2 className="font-display font-bold text-base text-[#0B1F42]">
                Utenze Pre-Autorizzate in Attesa del Primo Accesso ({pendingInvites.length})
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-4 font-semibold">Collaboratore</th>
                  <th className="py-2.5 px-3 font-semibold">Ruolo &amp; Sede</th>
                  <th className="py-2.5 px-3 font-semibold">Moduli Previsti</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pendingInvites.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0B1F42]">{inv.displayName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{inv.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800">
                        {SUITE_ROLE_META[inv.role]?.shortLabel || inv.role}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {inv.sede}
                        {inv.canManageExcel ? ' · Gestione Excel' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      {(inv.allowedApps || [])
                        .map((a) => SUITE_APP_META[a]?.shortLabel || a)
                        .join(' · ') || 'Nessun modulo'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInviteId(inv.id);
                            setInviteEmail(inv.email);
                            setInviteName(inv.displayName);
                            setInviteSede(inv.sede || SEDI_OPTIONS[0]);
                            setInviteTelefono(inv.telefono || '');
                            setInviteRole(inv.role);
                            setInviteApps(inv.allowedApps || []);
                            setInviteExcel(Boolean(inv.canManageExcel));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0B1F42] rounded-md text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Modifica
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInvite(inv)}
                          title="Elimina invito"
                          className="p-1.5 text-slate-400 hover:text-[#B00014] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#0B1F42] px-6 py-4 flex items-center justify-between text-white">
              <div>
                <h3 className="font-display font-bold text-base">Modifica Profilo &amp; Permessi</h3>
                <p className="text-xs text-slate-300 font-mono">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUserEdit} className="p-6 space-y-4">
              {isBootstrappedAdminEmail(editingUser.email) && (
                <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
                  Account Amministratore Principale ({BOOTSTRAPPED_ADMIN_EMAIL}): ruolo e accesso
                  completo sono protetti.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Nome e Cognome
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={120}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">Sede</label>
                  <select
                    value={editSede}
                    onChange={(e) => setEditSede(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {SEDI_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!isBootstrappedAdminEmail(editingUser.email) && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Ruolo Operativo
                      </label>
                      <select
                        value={editRole}
                        onChange={(e) => {
                          const nextRole = e.target.value as SuiteRole;
                          setEditRole(nextRole);
                          setEditApps([...SUITE_ROLE_META[nextRole].defaultApps]);
                          setEditExcel(SUITE_ROLE_META[nextRole].defaultCanManageExcel);
                        }}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      >
                        {SUITE_ROLE_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {SUITE_ROLE_META[r].label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Stato Account
                      </label>
                      <select
                        value={editActive ? 'active' : 'suspended'}
                        onChange={(e) => setEditActive(e.target.value === 'active')}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="active">Attivo (Accesso consentito)</option>
                        <option value="suspended">Sospeso / Disabilitato</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-2">
                    <span className="block text-xs font-semibold text-[#0B1F42]">
                      Moduli Abilitati
                    </span>
                    <div className="space-y-1.5">
                      {ALL_SUITE_APPS.map((appId) => {
                        const isEditDirAmm =
                          editRole === 'direttore_amministrativo' ||
                          editRole === 'direttore_amministrativo_nuova4m';
                        const lockedApps =
                          editRole === 'admin' || isEditDirAmm || editRole === 'referente_bdc';
                        const checked =
                          editRole === 'admin' || isEditDirAmm
                            ? true
                            : editRole === 'referente_bdc'
                              ? false
                              : editApps.includes(appId);
                        return (
                          <label
                            key={appId}
                            className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={lockedApps}
                              onChange={() => toggleEditApp(appId)}
                              className="w-4 h-4 rounded border-slate-300 text-[#0B1F42]"
                            />
                            <span>{SUITE_APP_META[appId].label}</span>
                          </label>
                        );
                      })}
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#B00014] pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            editRole === 'admin'
                              ? true
                              : editRole === 'direttore_amministrativo' ||
                                  editRole === 'direttore_amministrativo_nuova4m' ||
                                  editRole === 'referente_bdc'
                                ? false
                                : editExcel
                          }
                          disabled={
                            editRole === 'admin' ||
                            editRole === 'direttore_amministrativo' ||
                            editRole === 'direttore_amministrativo_nuova4m' ||
                            editRole === 'referente_bdc'
                          }
                          onChange={(e) => setEditExcel(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-[#B00014]"
                        />
                        <span>Può caricare e modificare i file Excel dei listini</span>
                      </label>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {busy ? 'Salvataggio...' : 'Salva Modifiche'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete User Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#0B1F42]">
              Rimuovi Utenza dalla Suite
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Confermi di voler revocare ed eliminare il profilo di{' '}
              <strong>{confirmDeleteUser.displayName}</strong> ({confirmDeleteUser.email})? Non
              potrà più accedere ai moduli aziendali.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteUser}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg cursor-pointer"
              >
                Elimina Utenza
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Invite Modal */}
      {confirmDeleteInvite && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#0B1F42]">
              Elimina Pre-Autorizzazione
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Confermi di voler eliminare la pre-autorizzazione per{' '}
              <strong>{confirmDeleteInvite.email}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteInvite(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteInvite}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg cursor-pointer"
              >
                Elimina
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
