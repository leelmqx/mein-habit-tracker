import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { AlertCircle, Check, Loader2, Lock, Mail, Smartphone, X } from 'lucide-react';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import type { TranslationStrings } from '../i18n/translations';
import { hasSeenLocalModeNotice, markLocalModeNoticeSeen } from '../utils/storage';

interface AuthScreenProps {
  t: TranslationStrings;
  onStartLocalMode: () => void;
}

type AuthMode = 'signin' | 'signup';

function mapAuthError(err: unknown, t: TranslationStrings): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return t.authErrInvalidCreds;
    case 'auth/email-already-in-use':
      return t.authErrEmailInUse;
    case 'auth/weak-password':
      return t.authErrWeakPassword;
    case 'auth/invalid-email':
      return t.authErrInvalidEmail;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return t.authErrPopupClosed;
    case 'auth/unauthorized-domain':
      return t.authErrUnauthorizedDomain;
    case 'auth/network-request-failed':
      return t.authErrNetwork;
    default:
      return t.authErrGeneric;
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ t, onStartLocalMode }) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showLocalNotice, setShowLocalNotice] = useState(false);

  useEffect(() => {
    if (!showLocalNotice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowLocalNotice(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLocalNotice]);

  const handleLocalModeClick = () => {
    if (hasSeenLocalModeNotice()) {
      onStartLocalMode();
    } else {
      setShowLocalNotice(true);
    }
  };

  const handleConfirmLocalNotice = () => {
    markLocalModeNoticeSeen();
    setShowLocalNotice(false);
    onStartLocalMode();
  };

  const handleGoogleSignIn = async () => {
    if (!auth) {
      setError(t.authMissingApiKey);
      return;
    }
    setError(null);
    setInfo(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err, t));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      setError(t.authMissingApiKey);
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(t.authErrInvalidEmail);
      return;
    }
    if (password.length < 6) {
      setError(t.authErrWeakPassword);
      return;
    }

    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err) {
      setError(mapAuthError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!auth) {
      setError(t.authMissingApiKey);
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(t.authErrInvalidEmail);
      return;
    }
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfo(t.authResetSent);
    } catch (err) {
      setError(mapAuthError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const isBusy = loading || googleLoading;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B0D10] px-4 py-10 text-[#F4F6F8]">
      <div className="w-full max-w-md space-y-6">
        {/* Minimalist Brand Header */}
        <div className="flex flex-col items-center text-center">
          <svg
            viewBox="0 0 28 28"
            className="h-12 w-12"
            fill="none"
            aria-hidden="true"
          >
            <rect
              width="28"
              height="28"
              rx="7"
              fill="#14171D"
              stroke="#282E3A"
              strokeWidth="1.2"
            />
            <rect x="6" y="16" width="4" height="6" rx="1.4" fill="#3B4354" />
            <rect x="12" y="11" width="4" height="11" rx="1.4" fill="#7CA322" />
            <rect x="18" y="6" width="4" height="16" rx="1.4" fill="#C4F82A" />
          </svg>
          <span className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#C4F82A]">
            Takt
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#F4F6F8] [text-wrap:balance]">
            {t.authHeadline}
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#98A2B3]">
            {t.authSubline}
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-3xl border border-white/[0.09] bg-[#14171D] p-6 sm:p-7">
          {!isFirebaseConfigured && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 px-3.5 py-3 text-sm text-[#FDA4AF]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.authMissingApiKey}</span>
            </div>
          )}

          {/* Google Login Button */}
          <button
            type="button"
            disabled={isBusy || !isFirebaseConfigured}
            onClick={() => void handleGoogleSignIn()}
            className="flex min-h-[50px] w-full items-center justify-center gap-3 rounded-xl border border-white/[0.14] bg-[#1C2029] px-4 text-sm font-semibold text-[#F4F6F8] transition-colors hover:bg-[#252B37] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {googleLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#C4F82A]" aria-hidden="true" />
            ) : (
              <GoogleGlyph />
            )}
            <span>{t.authContinueGoogle}</span>
          </button>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-xs font-medium text-[#98A2B3]">{t.authOrEmail}</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>

          {/* Mode Segmented Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#0B0D10] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setInfo(null);
              }}
              className={`min-h-[42px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-[#1C2029] text-[#F4F6F8]'
                  : 'text-[#98A2B3] hover:text-[#F4F6F8]'
              }`}
            >
              {t.authSignInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfo(null);
              }}
              className={`min-h-[42px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-[#1C2029] text-[#F4F6F8]'
                  : 'text-[#98A2B3] hover:text-[#F4F6F8]'
              }`}
            >
              {t.authSignUpTab}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 px-3.5 py-3 text-sm text-[#FDA4AF]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#C4F82A]/35 bg-[#C4F82A]/10 px-3.5 py-3 text-sm text-[#E5FF94]"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-[#D0D5DD]">
                {t.authEmailLabel}
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="name@example.com"
                  className="min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] py-2.5 ps-10 pe-4 text-base text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-[#D0D5DD]"
                >
                  {t.authPasswordLabel}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    disabled={isBusy || !isFirebaseConfigured}
                    onClick={() => void handlePasswordReset()}
                    className="text-xs font-medium text-[#98A2B3] transition-colors hover:text-[#C4F82A]"
                  >
                    {t.authForgotPassword}
                  </button>
                )}
              </div>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={t.authPasswordPlaceholder}
                  className="min-h-[48px] w-full rounded-xl border border-white/[0.12] bg-[#0B0D10] py-2.5 ps-10 pe-4 text-base text-[#F4F6F8] placeholder:text-[#667085] focus:border-[#C4F82A] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy || !isFirebaseConfigured}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#C4F82A] px-5 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{mode === 'signin' ? t.authSignInBtn : t.authSignUpBtn}</span>
            </button>
          </form>

          {/* Always-visible Local Mode Button directly below Email Login */}
          <div className="mt-4 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={handleLocalModeClick}
              className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.14] bg-[#1C2029] px-5 text-sm font-semibold text-[#F4F6F8] transition-colors hover:border-[#C4F82A]/50 hover:bg-[#252B37] active:scale-[0.98]"
            >
              <Smartphone className="h-4 w-4 shrink-0 text-[#C4F82A]" aria-hidden="true" />
              <span>{t.authLocalModeBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* One-Time Local Mode Notice Dialog */}
      {showLocalNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="local-mode-notice-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShowLocalNotice(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-white/[0.12] bg-[#14171D] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C4F82A]/14 text-[#C4F82A]"
                  aria-hidden="true"
                >
                  <Smartphone className="h-5 w-5" />
                </span>
                <h2
                  id="local-mode-notice-title"
                  className="text-lg font-bold tracking-tight text-[#F4F6F8]"
                >
                  {t.localNoticeTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLocalNotice(false)}
                aria-label={t.close}
                className="-mr-1.5 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#98A2B3] transition-colors hover:bg-white/[0.06] hover:text-[#F4F6F8]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#D0D5DD]">
              {t.localNoticeBody}
            </p>
            <p className="mt-3 rounded-xl border border-white/[0.08] bg-[#0B0D10]/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#98A2B3]">
              {t.localNoticeBackupHint}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setShowLocalNotice(false)}
                className="min-h-[48px] rounded-xl border border-white/[0.12] bg-[#1C2029] px-4 text-sm font-semibold text-[#D0D5DD] transition-colors hover:bg-[#252B37] hover:text-[#F4F6F8] active:scale-[0.98]"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmLocalNotice}
                className="min-h-[48px] rounded-xl bg-[#C4F82A] px-4 text-sm font-semibold text-[#0B0D10] transition-transform hover:brightness-105 active:scale-[0.98]"
              >
                {t.localNoticeConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const GoogleGlyph: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
    />
  </svg>
);
