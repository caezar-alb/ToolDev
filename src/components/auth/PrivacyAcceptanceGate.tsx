import React, { useState } from 'react';
import { ExternalLink, ShieldCheck, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const PrivacyAcceptanceGate: React.FC = () => {
  const { user, loading, privacyAcceptanceRequired, acceptPrivacyPolicy, signOut } = useAuth();
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (loading || !user || !privacyAcceptanceRequired) return null;

  const handleAccept = async () => {
    if (!checked || saving) return;
    setSaving(true);
    setError('');
    try {
      await acceptPrivacyPolicy();
    } catch {
      setError('Não foi possível registrar o aceite. Verifique sua conexão e tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000000] flex items-center justify-center overflow-y-auto bg-[#0d0d0d]/95 px-4 py-6 backdrop-blur-md">
      <section className="my-auto w-full max-w-lg rounded-2xl border border-white/10 bg-surface-card p-6 shadow-2xl sm:p-8" role="dialog" aria-modal="true" aria-labelledby="privacy-gate-title">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-[#00703a]/20 bg-[#00703a]/10 text-[#00703a]">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#00703a]">Uma confirmação necessária</p>
        <h1 id="privacy-gate-title" className="mt-2 text-2xl font-black text-white">Atualizamos nossos termos e privacidade</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-300">
          Antes de continuar com sua conta, leia os Termos de Uso e a Política de Privacidade.
          Eles explicam quais dados são usados na conta, na sincronização e nos recursos de IA.
        </p>
        <a href="/privacidade" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#00703a] underline underline-offset-4">
          Ler política e termos <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-surface-low p-4 text-sm leading-6 text-neutral-200">
          <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} className="mt-1 h-4 w-4 accent-[#00703a]" />
          <span>Li e aceito os Termos de Uso e declaro que estou ciente da Política de Privacidade e do tratamento de dados descrito nela.</span>
        </label>
        {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
        <button type="button" onClick={() => void handleAccept()} disabled={!checked || saving} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#00703a] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#00703a] disabled:cursor-not-allowed disabled:opacity-40">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          {saving ? 'Registrando aceite…' : 'Aceitar e continuar'}
        </button>
        <button type="button" onClick={() => void signOut()} className="mt-3 w-full py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-200">
          Sair da conta
        </button>
      </section>
    </div>
  );
};
