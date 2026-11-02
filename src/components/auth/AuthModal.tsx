import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ShieldCheck, X, Sparkles, Lock, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    authModalMode,
    authReason,
    closeAuthModal,
    signInWithGoogle,
    openAuthModal,
  } = useAuth();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isAuthModalOpen) return null;

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMessage(
          err?.message || 'Falha ao autenticar com o Google. Tente novamente.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const isSignUp = authModalMode === 'signup';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Dark overlay backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={closeAuthModal}
      />

      {/* Modal card in ForgeDev gray & dark monochrome style */}
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#161616] p-6 sm:p-8 shadow-[0_20px_60px_rgba(0,0,0,0.85)] z-10 transition-all">
        {/* Subtle top illumination */}
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#00e676]/60 to-transparent" />

        {/* Close Button */}
        <button
          onClick={closeAuthModal}
          className="absolute top-4 right-4 rounded-lg p-2 text-neutral-400 hover:text-white hover:bg-[#222222] transition-colors"
          title="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#202020] border border-[#2e2e2e] text-[#00e676] mb-3 shadow-[0_0_20px_rgba(0,230,118,0.15)]">
            <Lock className="w-6 h-6" />
          </div>

          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
            {isSignUp ? 'Criar Conta no ForgeDev' : 'Entrar no ForgeDev'}
          </h2>
          <p className="mt-1.5 text-xs text-neutral-400">
            {isSignUp
              ? 'Cadastre-se gratuitamente para desbloquear todas as ferramentas com IA.'
              : 'Acesse sua conta para usar o Gerador de UI, Explicador de Erros e mais.'}
          </p>
        </div>

        {/* Context-aware notice if triggered by an AI tool */}
        {authReason && (
          <div className="mb-6 rounded-xl border border-[#00e676]/30 bg-[#122218] p-3.5 text-xs text-[#b8f5d0] flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#00e676] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-white block mb-0.5">Acesso Exclusivo com IA</span>
              <span>{authReason}</span>
            </div>
          </div>
        )}

        {/* Tab switch between Sign In and Sign Up */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#1d1d1d] border border-[#282828] mb-6">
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
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-950/20 p-3 text-xs text-red-300">
            {errorMessage}
          </div>
        )}

        {/* Primary Action: Google 1-Click Authentication */}
        <div className="space-y-4">
          <button
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-[#333333] bg-[#202020] hover:bg-[#282828] text-white text-xs sm:text-sm font-bold uppercase tracking-wider transition-all duration-200 hover:border-[#00e676]/50 hover:shadow-[0_0_20px_rgba(0,230,118,0.15)] disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#00e676]" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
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
            <span>{isSignUp ? 'Cadastrar com o Google' : 'Continuar com o Google'}</span>
          </button>

          {/* Value propositions */}
          <div className="pt-4 border-t border-[#262626] space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00e676] shrink-0" />
              <span>Acesso ilimitado às ferramentas locais (Remover Fundo, QR, etc.)</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00e676] shrink-0" />
              <span>Franquia de IA diária para Gerador de Interfaces e Explicador de Erros</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00e676] shrink-0" />
              <span>Login seguro oficial autenticado via Firebase Auth</span>
            </div>
          </div>
        </div>

        {/* Security badge at bottom */}
        <div className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-neutral-500 font-mono">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00e676]" />
          <span>Firebase Authentication • 100% Protegido</span>
        </div>
      </div>
    </div>
  );
};
