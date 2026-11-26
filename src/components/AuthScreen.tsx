import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

type AuthMode = 'login' | 'register' | 'reset';

export const AuthScreen: React.FC = () => {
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
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] grid lg:grid-cols-12 items-stretch">
      {/* Left Brand Panel */}
      <div className="lg:col-span-5 bg-[#0F172A] text-white p-8 sm:p-12 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-12">
            <span className="inline-block w-2.5 h-8 bg-[#B00014] rounded-xs" aria-hidden="true" />
            <span className="font-display font-extrabold text-xl tracking-tight">
              Gruppo Palmucci F&amp;I
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance] mb-5">
            Portale Finanziamenti Multi-Brand per la Rete Vendita
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-md">
            Consulta in pochi secondi le tabelle finanziarie aggiornate mese per mese su FIAT, Jeep,
            Alfa Romeo e tutti i marchi della concessionaria.
          </p>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-800 space-y-4">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="font-display font-semibold text-sm text-white">Aggiornamento Excel</p>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Carica il file mensile .xlsx dell’F&amp;I Manager e pubblica subito per tutti i venditori.
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-sm text-white">4 Formule Integrate</p>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Lineare, Valore (VGF), Flex Steps e Leasing con legenda pacchetti assicurativi.
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-500 pt-2">
            Gruppo Palmucci Spa · Area Riservata Venditori e F&amp;I Management
          </p>
        </div>
      </div>

      {/* Right Auth Form Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              {mode === 'login' && 'Accesso al Portale'}
              {mode === 'register' && 'Crea Account Venditore'}
              {mode === 'reset' && 'Ripristina Password'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login' && 'Inserisci la tua email aziendale e password per consultare i listini.'}
              {mode === 'register' && 'Registra un nuovo profilo per accedere alle tabelle della concessionaria.'}
              {mode === 'reset' && 'Inserisci la tua email per ricevere il link di reimpostazione.'}
            </p>
          </div>

          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Accedi
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nuovo Account
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs leading-relaxed">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{errorMsg}</p>
                  {showConsoleHint && (
                    <ol className="list-decimal list-inside mt-2 space-y-1 text-red-800">
                      <li>
                        Apri <strong>Firebase Console</strong> → progetto{' '}
                        <code className="font-mono text-[11px]">spartan-lotus-mpjks</code>
                      </li>
                      <li>
                        Vai in <strong>Authentication → Sign-in method</strong>
                      </li>
                      <li>
                        Attiva il provider <strong>Email/Password</strong> e salva
                      </li>
                    </ol>
                  )}
                </div>
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs leading-relaxed flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <p>{infoMsg}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                    maxLength={100}
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B00014]/20 focus:border-[#B00014]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Indirizzo Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@gruppopalmucci.it"
                  maxLength={254}
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B00014]/20 focus:border-[#B00014]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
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
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B00014]/20 focus:border-[#B00014]"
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
                ? 'Elaborazione in corso...'
                : mode === 'login'
                ? 'Accedi con Email e Password'
                : mode === 'register'
                ? 'Registra Account'
                : 'Invia link di ripristino'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Torna al login
              </button>
            )}
          </form>

          <div className="relative my-6">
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
            Accedi con Google
          </button>
        </div>
      </div>
    </div>
  );
};
