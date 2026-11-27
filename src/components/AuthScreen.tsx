import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { PalmucciLogo } from './BrandLogos';
import { PortalFooter } from './PortalFooter';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  currentUser?: User | null;
  needsVerification?: boolean;
  isPendingApproval?: boolean;
  onReloadVerification?: () => Promise<void>;
  onAuthenticated?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  currentUser,
  needsVerification = false,
  isPendingApproval = false,
  onReloadVerification,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/operation-not-allowed':
        return 'Il provider Email/Password non è ancora attivato su Firebase Console. Puoi accedere subito con Google qui sotto oppure attivare Email/Password nella console Firebase.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email o password non corretti. Verifica le credenziali inserite.';
      case 'auth/email-already-in-use':
        return 'Questa email risulta già registrata. Accedi con la tua password o usa "Password dimenticata?".';
      case 'auth/weak-password':
        return 'La password deve contenere almeno 6 caratteri.';
      case 'auth/invalid-email':
        return 'Inserisci un indirizzo email aziendale valido.';
      case 'auth/popup-closed-by-user':
        return 'Accesso con Google annullato.';
      case 'auth/too-many-requests':
        return 'Troppi tentativi ravvicinati. Attendi qualche minuto e riprova.';
      default:
        return err instanceof Error ? err.message : 'Errore durante l’autenticazione.';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim();
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onAuthenticated?.();
      } else if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg(
          'Account creato con successo. Controlla la tua email e clicca il link di conferma per attivare l’accesso alla Suite.'
        );
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg('Ti abbiamo inviato una email con il link per reimpostare la password.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated?.();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!currentUser) return;
    setErrorMsg(null);
    try {
      await sendEmailVerification(currentUser);
      setResendDone(true);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    }
  };

  const handleCheckVerified = async () => {
    if (!onReloadVerification) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await onReloadVerification();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Corporate Brand Panel */}
        <section className="lg:col-span-6 xl:col-span-7 bg-[#0B1F42] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 85% 15%, rgba(176, 0, 20, 0.55) 0%, transparent 45%), radial-gradient(circle at 15% 85%, rgba(30, 64, 175, 0.55) 0%, transparent 50%)',
            }}
          />

          <div className="relative z-10">
            <PalmucciLogo variant="dark" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
              Suite Gestionale Integrata · Gruppo Palmucci
            </p>
          </div>

          <div className="relative z-10 my-10 lg:my-0 max-w-xl">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">
              Accesso Unico Aziendale (Single Sign-On)
            </div>
            <h1 className="font-display text-3xl sm:text-4xl xl:text-[42px] font-extrabold leading-[1.12] tracking-tight text-white">
              Tutti gli strumenti operativi in un’unica piattaforma.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed">
              Effettua un solo accesso con il tuo profilo autorizzato per operare su Assistente
              Vendite, Certificazione Valore VGF e futuri applicativi interni del Gruppo Palmucci.
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white/[0.06] border border-white/10 rounded-xl p-4">
                <div className="text-xs font-bold text-white">Assistente Vendite</div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Listini finanziari Nuovi, Km Zero e Veicoli d’Occasione sempre aggiornati in tempo
                  reale.
                </p>
              </div>
              <div className="bg-white/[0.06] border border-white/10 rounded-xl p-4">
                <div className="text-xs font-bold text-white">Certificazione Valore VGF</div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Pratiche VGF con doppia firma digitale Responsabile Nuovo e Usato e certificato
                  ufficiale PDF.
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            <span>Dott. M. Palmucci S.p.A.</span>
            <span>Prato · Pistoia · Firenze</span>
          </div>
        </section>

        {/* Right Authentication Panel */}
        <section className="lg:col-span-6 xl:col-span-5 bg-white flex items-center justify-center p-6 sm:p-10 lg:p-12">
          <div className="w-full max-w-md">
            {/* Case A: Signed in but email not yet verified */}
            {currentUser && needsVerification ? (
              <div className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1.5">
                    Verifica Identità Richiesta
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                    Conferma il tuo indirizzo email
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Abbiamo inviato un link di conferma a{' '}
                    <strong className="text-[#0B1F42]">{currentUser.email}</strong>. Apri la casella
                    di posta, clicca sul link di verifica e poi premi il pulsante qui sotto.
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {resendDone && (
                  <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>Nuova email di verifica inviata. Controlla anche la cartella Spam.</span>
                  </div>
                )}

                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleCheckVerified}
                    className="w-full py-3 px-4 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    Ho confermato l’email — Entra nella Suite
                  </button>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      className="text-xs font-semibold text-[#B00014] hover:underline cursor-pointer"
                    >
                      Invia di nuovo il link
                    </button>
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F42] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Cambia account
                    </button>
                  </div>
                </div>
              </div>
            ) : currentUser && isPendingApproval ? (
              /* Case B: Verified user not yet authorized by Admin */
              <div className="space-y-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 mb-2">
                    <Clock className="w-4 h-4" />
                    <span>Account in attesa di abilitazione</span>
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                    Richiesta di accesso registrata
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    L’account <strong className="text-[#0B1F42]">{currentUser.email}</strong> è
                    registrato ma non ha ancora ricevuto l’abilitazione ai moduli aziendali.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1.5">
                  <p className="font-bold text-[#0B1F42]">Come procedere:</p>
                  <p>
                    Contatta l’F&amp;I Manager (<strong>Massimiliano Canaccini</strong>) affinché ti
                    assegni il ruolo operativo e i moduli abilitati dal pannello{' '}
                    <strong>Gestione Utenze &amp; Ruoli</strong>. La schermata si sbloccherà
                    automaticamente non appena l’account sarà attivato.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Esci e cambia account
                </button>
              </div>
            ) : (
              /* Case C: Standard Suite Madre Login / First Access / Reset */
              <div>
                <div className="mb-6">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
                    Accesso Operatori
                  </div>
                  <h2 className="font-display text-2xl sm:text-[26px] font-extrabold text-[#0B1F42] tracking-tight">
                    {mode === 'login'
                      ? 'Benvenuto in Gruppo Palmucci'
                      : mode === 'register'
                        ? 'Attiva il tuo account aziendale'
                        : 'Ripristina Password'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                    {mode === 'login'
                      ? 'Inserisci l’indirizzo email e la password del tuo profilo aziendale per operare nell’area di competenza.'
                      : mode === 'register'
                        ? 'Usa la stessa email aziendale autorizzata dall’Amministratore per impostare la tua password personale.'
                        : 'Inserisci la tua email aziendale per ricevere il link di ripristino password.'}
                  </p>
                </div>

                {errorMsg && (
                  <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs leading-relaxed flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                    <span className="font-medium">{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span className="font-medium">{infoMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1.5">
                        Nome e Cognome
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Es. Marco Rossi"
                          maxLength={120}
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1.5">
                      Indirizzo Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nome.cognome@palmucci.it"
                        maxLength={254}
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                      />
                    </div>
                  </div>

                  {mode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-[#0B1F42]">
                          Password
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMode('reset');
                              setErrorMsg(null);
                              setInfoMsg(null);
                            }}
                            className="text-xs font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                          >
                            Password dimenticata?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Inserisci la tua password"
                          className="w-full pl-9 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label="Mostra o nascondi password"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {loading
                        ? 'Verifica in corso...'
                        : mode === 'login'
                          ? 'Accedi alla Suite'
                          : mode === 'register'
                            ? 'Crea Credenziali di Accesso'
                            : 'Invia Link di Ripristino'}
                    </span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="relative my-5">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="px-3 bg-white text-slate-400">oppure</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  Accedi con Google
                </button>

                <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs">
                  {mode === 'login' ? (
                    <>
                      <span className="text-slate-500">Primo accesso alla Suite?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                      >
                        Imposta la tua password
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500">Hai già le credenziali?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                      >
                        Torna al login
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
      <PortalFooter />
    </div>
  );
};
