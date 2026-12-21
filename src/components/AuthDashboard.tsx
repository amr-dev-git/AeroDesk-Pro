import React, { useState, useEffect } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ShieldCheck,
  Monitor,
  FolderSync,
  ClipboardCheck,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { AeroLogo } from './AeroLogo';
import { auth, googleProvider } from '../services/firebase';

interface AuthDashboardProps {
  pendingVerificationUser: User | null;
  onVerificationComplete: (user: User) => void;
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or use Continue with Google.';
    case 'auth/email-already-in-use':
      return 'This email is already registered. Switch to Sign In to access your account.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Incorrect email or password. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export const AuthDashboard: React.FC<AuthDashboardProps> = ({
  pendingVerificationUser,
  onVerificationComplete,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, {
          displayName: fullName.trim().slice(0, 64),
        });
        await sendEmailVerification(cred.user);
        setInfo('Account created! Please check your email inbox to verify your account.');
        setResendCooldown(30);
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your registered email address first, then click Forgot Password.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo('Password reset link sent to your email.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!pendingVerificationUser) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await pendingVerificationUser.reload();
      await pendingVerificationUser.getIdToken(true);
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        onVerificationComplete(refreshed);
      } else {
        setError('Your email is not verified yet. Open the verification link in your inbox (or Spam folder), then click Continue again.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!pendingVerificationUser || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await sendEmailVerification(pendingVerificationUser);
      setInfo('Verification email sent again.');
      setResendCooldown(30);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen aero-bg text-slate-100 flex flex-col justify-between">
      <header className="px-6 py-4 border-b border-cyan-500/20 bg-[#070D1F]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AeroLogo className="w-8 h-8 drop-shadow-[0_0_10px_rgba(34,211,238,0.45)]" />
            <div className="leading-tight">
              <div className="text-lg font-bold tracking-tight text-white">
                AeroDesk <span className="text-cyan-400">Pro</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Secure Remote Desktop · Account Portal
              </div>
            </div>
          </div>
          <a
            href="https://github.com/amr-dev-git"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-mono text-cyan-300 hover:text-cyan-200 hidden sm:inline"
          >
            amr-dev-git
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Marketing / Overview Panel */}
          <div className="lg:col-span-6 space-y-6 hidden lg:block">
            <div className="space-y-3">
              <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight">
                Sign in to manage all your{' '}
                <span className="text-cyan-400">Registered PCs</span>
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                Every user creates a verified AeroDesk Pro account to register unique PC IDs, sync
                workstations across devices, and start encrypted peer-to-peer remote sessions.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Account-Gated Access',
                  desc: 'Only registered and verified users can access remote sessions and PC IDs.',
                },
                {
                  icon: Monitor,
                  title: 'Saved Multi-PC Directory',
                  desc: 'Register multiple PCs with unique IDs and reconnect from anywhere.',
                },
                {
                  icon: FolderSync,
                  title: 'WebRTC Streaming & Files',
                  desc: 'Direct peer-to-peer screen sharing, remote control, and chunked file transfer.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Clipboard & PIN Controls',
                  desc: 'Host-controlled permissions for mouse/keyboard input, clipboard, and files.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 p-3.5 rounded-xl bg-[#070E22]/75 border border-cyan-500/20"
                  >
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{item.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            {pendingVerificationUser ? (
              <div className="aero-glass rounded-2xl p-6 sm:p-7 space-y-5">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 mx-auto">
                    <Mail className="w-6 h-6" />
                  </div>
                  <h2 className="text-xl font-bold text-white">Verify Your Email</h2>
                  <p className="text-xs text-slate-300">
                    We sent a verification link to{' '}
                    <span className="font-mono text-cyan-300 break-all">
                      {pendingVerificationUser.email}
                    </span>
                    . Click the link inside your email to unlock AeroDesk Pro.
                  </p>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {info && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{info}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleCheckVerified}
                    disabled={busy}
                    className="w-full aero-btn-cyan disabled:opacity-50 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                    <span>I&apos;ve Verified — Continue</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={busy || resendCooldown > 0}
                    className="w-full py-2.5 rounded-xl bg-[#0B1530] border border-cyan-500/30 hover:border-cyan-400 text-xs font-semibold text-slate-200 disabled:opacity-50 cursor-pointer"
                  >
                    {resendCooldown > 0
                      ? `Resend Verification Email (${resendCooldown}s)`
                      : 'Resend Verification Email'}
                  </button>

                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="w-full py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out / Use Another Email</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="aero-glass rounded-2xl p-6 sm:p-7 space-y-5">
                <div className="text-center space-y-1">
                  <h2 className="text-xl font-bold text-white">
                    {mode === 'login' ? 'Welcome Back' : 'Create Your Account'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {mode === 'login'
                      ? 'Sign in with your registered email to access AeroDesk Pro'
                      : 'Register with your email to claim your PC IDs and dashboard'}
                  </p>
                </div>

                {/* Mode Switch Tabs */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[#060B1A] border border-cyan-500/20">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setInfo(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      mode === 'login'
                        ? 'bg-cyan-500/20 border border-cyan-400/50 text-white'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError(null);
                      setInfo(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-cyan-500/20 border border-cyan-400/50 text-white'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {mode === 'signup' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          maxLength={64}
                          placeholder="e.g. Amir Hossain"
                          autoComplete="name"
                          className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={120}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-300">Password</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          disabled={busy}
                          className="text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        maxLength={128}
                        placeholder={mode === 'signup' ? 'Min 6 characters' : 'Enter your password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        className="w-full pl-9 pr-9 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          maxLength={128}
                          placeholder="Re-enter password"
                          autoComplete="new-password"
                          className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  {info && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{info}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full aero-btn-cyan disabled:opacity-50 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {busy
                        ? 'Please wait...'
                        : mode === 'login'
                        ? 'Sign In to AeroDesk Pro'
                        : 'Create Account'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-cyan-500/15" />
                  <span className="px-3 text-[10px] uppercase tracking-wider text-slate-400">
                    or continue with
                  </span>
                  <div className="flex-1 border-t border-cyan-500/15" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0B1530] border border-cyan-500/30 hover:border-cyan-400 text-xs font-semibold text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.59H1.27a12 12 0 0 0 0 10.82l4.01-3.11z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.59l4.01 3.11C6.23 6.86 8.88 4.75 12 4.75z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="px-6 py-3 border-t border-cyan-500/15 text-center text-[11px] text-slate-400">
        Deployed by{' '}
        <a
          href="https://github.com/amr-dev-git"
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-300 hover:text-cyan-200 font-semibold"
        >
          Amir Hossain (amr-dev-git)
        </a>{' '}
        · Apache-2.0
      </footer>
    </div>
  );
};
