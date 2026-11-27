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
  ArrowLeft,
  CheckCircle2,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { PalmucciLogo } from './BrandLogos';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  currentUser?: User | null;
  isManager?: boolean;
  onBackToListini: () => void;
  onAuthenticated?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  currentUser,
  isManager = false,
  onBackToListini,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConsoleHint, setShowConsoleHint] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: unknown): { message: string; consoleHint?: boolean } => {
    const code = (err as { code?: string })?.code || '';
    switch (code) {
      case 'auth/operation-not-allowed':
        return {
          message:
            'Il provider Email/Password non è ancora abilitato nel progetto Firebase. Puoi accedere subito con Google qui sotto oppure attivarlo in Firebase Console.',
          consoleHint: true,
        };
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return { message: 'Email o password non corretti. Verifica le credenziali inserite.' };
      case 'auth/email-already-in-use':
        return { message: 'Questa email è già registrata. Effettua il login o recupera la password.' };
      case 'auth/weak-password':
        return { message: 'La password deve contenere almeno 6 caratteri.' };
      case 'auth/invalid-email':
        return { message: 'Inserisci un indirizzo email valido.' };
      case 'auth/popup-closed-by-user':
        return { message: 'Accesso Google annullato.' };
      case 'auth/too-many-requests':
        return { message: 'Troppi tentativi ravvicinati. Attendi qualche minuto e riprova.' };
      default:
        return {
          message: err instanceof Error ? err.message : 'Errore durante l’autenticazione.',
        };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowConsoleHint(false);
    setLoading(true);

    try {
      const cleanEmail = email.trim();
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onAuthenticated?.();
      } else if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg(
          'Account creato. Ti abbiamo inviato un link di verifica via email per confermare la tua identità.'
        );
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg('Email di ripristino inviata. Controlla la tua casella di posta.');
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorMsg(mapped.message);
      setShowConsoleHint(Boolean(mapped.consoleHint));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowConsoleHint(false);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated?.();
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setLoading(false);
    }
  };

  // Signed in with an account that does NOT have F&I Manager permissions
  if (currentUser && !isManager) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
        <div className="bg-[#0B1F42] px-6 py-5 flex items-center justify-between">
          <PalmucciLogo variant="dark" />
        </div>
        <div className="p-7 space-y-5">
          <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs leading-relaxed">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm text-amber-950">
                Accesso riservato esclusivamente all’F&amp;I Manager
              </p>
              <p className="mt-1">
                L’account <strong>{currentUser.email}</strong>{' '}
                {!currentUser.emailVerified
                  ? 'non ha ancora verificato l’indirizzo email.'
                  : 'non è autorizzato a modificare o caricare i file Excel dei brand.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cambia account F&amp;I Manager
            </button>
            <button
              type="button"
              onClick={onBackToListini}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Torna ai listini
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
      {/* Executive Navy Header */}
      <div className="bg-[#0B1F42] px-6 sm:px-7 py-5 flex items-center justify-between gap-4">
        <PalmucciLogo variant="dark" />
        <button
          type="button"
          onClick={onBackToListini}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Listini
        </button>
      </div>

      <div className="p-6 sm:p-7">
        <div className="mb-5">
          <div className="flex items-center gap-2 text-[#B00014] text-xs font-bold mb-1">
            <Lock className="w-3.5 h-3.5" />
            <span>Area Riservata · Aggiornamento Excel Tutti i Brand</span>
          </div>
          <h2 className="font-display text-xl font-extrabold text-[#0B1F42] tracking-tight">
            {mode === 'reset'
              ? 'Ripristina Password F&I Manager'
              : 'Accesso F&I Manager'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            La consultazione dei listini è libera per tutti i venditori. Inserisci le credenziali
            dell’F&amp;I Manager per caricare nuovi file Excel, creare brand e aggiornare le tabelle.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs leading-relaxed">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">{errorMsg}</p>
                {showConsoleHint && (
                  <p className="mt-1 text-red-800">
                    Puoi usare il pulsante Google qui sotto oppure attivare Email/Password nella
                    console Firebase.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p>{infoMsg}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                Nome e Cognome
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nome F&I Manager"
                  maxLength={100}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
              Email F&amp;I Manager
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="massi.canaccini@gmail.com"
                maxLength={254}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-[#0B1F42]">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs font-medium text-[#B00014] hover:underline cursor-pointer"
                  >
                    Password dimenticata?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Inserisci la tua password"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {loading
              ? 'Verifica in corso...'
              : mode === 'login'
              ? 'Sblocca Gestione Excel'
              : mode === 'register'
              ? 'Crea Credenziali'
              : 'Invia link di ripristino'}
          </button>

          <div className="flex items-center justify-between text-xs pt-0.5">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="text-slate-500 hover:text-[#0B1F42] font-medium cursor-pointer"
              >
                Primo accesso con password? Registra qui
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="text-slate-600 hover:text-[#0B1F42] font-semibold cursor-pointer"
              >
                Torna al login
              </button>
            )}
          </div>
        </form>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-3 bg-white text-slate-400">oppure accesso rapido</span>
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
          Accedi con Google (F&amp;I Manager)
        </button>
      </div>
    </div>
  );
};
