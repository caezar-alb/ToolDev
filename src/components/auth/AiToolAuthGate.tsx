import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Lock, Sparkles, ShieldCheck, ArrowRight } from 'lucide-react';

interface AiToolAuthGateProps {
  toolName: string;
  toolDescription: string;
  children: React.ReactNode;
}

export const AiToolAuthGate: React.FC<AiToolAuthGateProps> = ({
  toolName,
  toolDescription,
  children,
}) => {
  const { user, loading, openAuthModal } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#00e676] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="w-full max-w-2xl mx-auto my-8 rounded-2xl border border-[#2a2a2a] bg-[#161616] p-6 sm:p-10 text-center shadow-[0_20px_50px_rgba(0,0,0,0.7)] relative overflow-hidden">
        {/* Subtle top glow */}
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#00e676]/60 to-transparent" />

        <div className="mx-auto inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#1f1f1f] border border-[#2e2e2e] text-[#00e676] mb-5 shadow-[0_0_25px_rgba(0,230,118,0.2)]">
          <Lock className="w-7 h-7" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#122218] border border-[#00e676]/30 text-[#00e676] text-[10px] font-black uppercase tracking-widest mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Autenticação Necessária</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
          Login Obrigatório para {toolName}
        </h2>

        <p className="mt-2 text-xs sm:text-sm text-neutral-400 max-w-lg mx-auto leading-relaxed">
          {toolDescription}. Para garantir a segurança dos modelos de IA e fornecer sua cota gratuita diária, é necessário entrar com sua conta.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() =>
              openAuthModal(
                'signin',
                `Para usar o ${toolName} com IA, entre com sua conta Google.`
              )
            }
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#00e676] hover:bg-[#00c853] text-[#06130b] text-xs font-black uppercase tracking-wider shadow-[0_0_20px_rgba(0,230,118,0.25)] transition-all flex items-center justify-center gap-2"
          >
            <span>Entrar com o Google</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              openAuthModal(
                'signup',
                `Cadastre-se gratuitamente para desbloquear o ${toolName}.`
              )
            }
            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-[#333333] bg-[#1f1f1f] hover:bg-[#282828] text-neutral-200 text-xs font-bold uppercase tracking-wider transition-all"
          >
            Criar Conta Gratuita
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-[#242424] flex items-center justify-center gap-1.5 text-[10px] text-neutral-500 font-mono">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00e676]" />
          <span>Autenticação Firebase • Gratuito • Sem necessidade de cartão</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
