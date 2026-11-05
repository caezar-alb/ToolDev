import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  ShieldCheck,
  X,
  Sparkles,
  Lock,
  Mail,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    authModalMode,
    authReason,
    closeAuthModal,
    signInWithGoogle,
    signInWithApple,
    signInWithEmail,
    signUpWithEmail,
    openAuthModal,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState<string | null>(null); // 'google' | 'apple' | 'email' | null
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  if (!isAuthModalOpen) return null;

  const isSignUp = authModalMode === 'signup';

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setDisplayName('');
    setErrorMessage(null);
    setInfoMessage(null);
    setShowPassword(false);
  };

  const handleClose = () => {
    resetForm();
    closeAuthModal();
  };

  const formatAuthError = (err: any): string => {
    const code = err?.code || '';
    switch (code) {
      case 'auth/email-already-in-use':
        return 'Este e-mail já está cadastrado. Alterne para a aba "Entrar".';
      case 'auth/invalid-email':
        return 'Digite um endereço de e-mail válido.';
      case 'auth/weak-password':
        return 'A senha precisa ter no mínimo 6 caracteres.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'E-mail ou senha incorretos. Verifique suas credenciais.';
      case 'auth/too-many-requests':
        return 'Muitas tentativas sem sucesso. Aguarde alguns instantes.';
      case 'auth/operation-not-allowed':
        return 'Este método de autenticação precisa ser ativado no Firebase Console (Authentication > Sign-in method).';
      case 'auth/popup-closed-by-user':
        return '';
      default:
        return err?.message || 'Falha ao autenticar. Tente novamente.';
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!email || !email.includes('@')) {
      setErrorMessage('Por favor, informe um e-mail válido.');
      return;
    }

    if (!password || password.length < 6) {
      setErrorMessage('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    setIsLoading('email');
    try {
      if (isSignUp) {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      resetForm();
    } catch (err: any) {
      const msg = formatAuthError(err);
      if (msg) setErrorMessage(msg);
    } finally {
      setIsLoading(null);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading('google');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const user = await signInWithGoogle();
      if (user) {
        resetForm();
      }
    } catch (err: any) {
      const msg = formatAuthError(err);
      if (msg) setErrorMessage(msg);
    } finally {
      setIsLoading(null);
    }
  };

  const handleAppleLogin = async () => {
    setIsLoading('apple');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const user = await signInWithApple();
      if (user) {
        resetForm();
      }
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setErrorMessage(
          'O provedor Apple precisa estar ativado no Firebase Console em Authentication > Sign-in method.'
        );
      } else {
        const msg = formatAuthError(err);
        if (msg) setErrorMessage(msg);
      }
    } finally {
      setIsLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Dark overlay backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={handleClose}
      />

      {/* Modal card in ForgeDev gray & dark monochrome style */}
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-[#2a2a2a] bg-[#161616] p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.85)] z-10">
        {/* Subtle top illumination */}
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#00e676]/60 to-transparent" />

        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 rounded-lg p-2 text-neutral-400 hover:text-white hover:bg-[#222222] transition-colors"
          title="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Branding */}
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#202020] border border-[#2e2e2e] text-[#00e676] mb-2.5 shadow-[0_0_20px_rgba(0,230,118,0.15)]">
            <Lock className="w-5 h-5" />
          </div>

          <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
            {isSignUp ? 'Criar Conta no ForgeDev' : 'Entrar no ForgeDev'}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            {isSignUp
              ? 'Cadastre-se gratuitamente para desbloquear as ferramentas com IA.'
              : 'Acesse sua conta para usar o Gerador de UI, Explicador de Erros e mais.'}
          </p>
        </div>

        {/* Context-aware notice if triggered by an AI tool */}
        {authReason && (
          <div className="mb-4 rounded-xl border border-[#00e676]/30 bg-[#122218] p-3 text-xs text-[#b8f5d0] flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#00e676] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-white block mb-0.5">Acesso Exclusivo com IA</span>
              <span>{authReason}</span>
            </div>
          </div>
        )}

        {/* Tab switch between Sign In and Sign Up */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#1d1d1d] border border-[#282828] mb-4">
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              openAuthModal('signin', authReason || undefined);
            }}
            className={`py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              !isSignUp
                ? 'bg-[#282828] text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              openAuthModal('signup', authReason || undefined);
            }}
            className={`py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              isSignUp
                ? 'bg-[#282828] text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Criar Conta
          </button>
        </div>

        {/* Error notification */}
        {errorMessage && (
          <div className="mb-4 rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {infoMessage && (
          <div className="mb-4 rounded-lg border border-neutral-700 bg-neutral-900 p-3 text-xs text-neutral-300">
            {infoMessage}
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-3 mb-4">
          {isSignUp && (
            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                Nome (opcional)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -tranneutral-y-1/2" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Seu nome ou apelido"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#1f1f1f] border border-[#2d2d2d] text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00e676] transition-colors"
                  disabled={isLoading !== null}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
              E-mail
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -tranneutral-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="exemplo@email.com"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#1f1f1f] border border-[#2d2d2d] text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00e676] transition-colors"
                disabled={isLoading !== null}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
              Senha {isSignUp && <span className="text-neutral-500 font-normal">(mín. 6 caracteres)</span>}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -tranneutral-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                className="w-full pl-9 pr-10 py-2 rounded-lg bg-[#1f1f1f] border border-[#2d2d2d] text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[#00e676] transition-colors"
                disabled={isLoading !== null}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -tranneutral-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading !== null}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#00e676] hover:bg-[#00c864] text-black text-xs font-bold uppercase tracking-wider transition-all duration-200 disabled:opacity-50 mt-1 shadow-[0_0_15px_rgba(0,230,118,0.2)]"
          >
            {isLoading === 'email' ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : null}
            <span>{isSignUp ? 'Criar Minha Conta' : 'Entrar com E-mail'}</span>
          </button>
        </form>

        {/* Separator */}
        <div className="relative my-4 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#262626]" />
          </div>
          <span className="relative bg-[#161616] px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
            Ou acesse com
          </span>
        </div>

        {/* Social Buttons: Google & Apple */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Google Button */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isLoading !== null}
            className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[#333333] bg-[#202020] hover:bg-[#282828] text-white text-xs font-bold tracking-wider transition-all duration-200 hover:border-[#00e676]/40 disabled:opacity-50"
          >
            {isLoading === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#00e676]" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2-6.4-4.8L1.9 16.4C3.7 20.4 7.5 23 12 23z"
                />
              </svg>
            )}
            <span>Google</span>
          </button>

          {/* Apple Button */}
          <button
            type="button"
            onClick={handleAppleLogin}
            disabled={isLoading !== null}
            className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[#333333] bg-[#202020] hover:bg-[#282828] text-white text-xs font-bold tracking-wider transition-all duration-200 hover:border-white/40 disabled:opacity-50"
          >
            {isLoading === 'apple' ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.84c.64-.78 1.08-1.87.96-2.96-.93.04-2.06.62-2.73 1.4-.59.68-1.11 1.77-.97 2.83 1.04.08 2.1-.49 2.74-1.27z" />
              </svg>
            )}
            <span>Apple</span>
          </button>
        </div>

        {/* Benefits notice */}
        <div className="mt-5 pt-3.5 border-t border-[#242424] space-y-2">
          <div className="flex items-center gap-2 text-[11px] text-neutral-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00e676] shrink-0" />
            <span>Limite individual de 7 requisições diárias de IA sincronizado no Firestore</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-neutral-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00e676] shrink-0" />
            <span>Acesso completo ao Gerador de Interfaces e Explicador de Erros</span>
          </div>
        </div>

        {/* Security badge at bottom */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-neutral-500 font-mono">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00e676]" />
          <span>Firebase Auth & Firestore • Cota Individual</span>
        </div>
      </div>
    </div>
  );
};
