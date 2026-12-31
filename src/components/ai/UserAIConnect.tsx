import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';

import { useAuth } from '../../context/AuthContext';
import { getAppCheckHeaders } from '../../lib/firebase';

type Provider = 'openai' | 'grok' | 'groq' | 'gemini' | 'claude';
type Connection = { connected: boolean; provider?: Provider; updatedAt?: string };
const PROVIDERS: { id: Provider; name: string; hint: string }[] = [
  { id: 'openai', name: 'ChatGPT', hint: 'OpenAI API' },
  { id: 'grok', name: 'Grok', hint: 'xAI API' },
  { id: 'groq', name: 'Groq', hint: 'Groq API' },
  { id: 'gemini', name: 'Gemini', hint: 'Google AI' },
  { id: 'claude', name: 'Claude', hint: 'Anthropic API' },
];

interface UserAIConnectProps {
  onOpenHelp: () => void;
  variant?: 'default' | 'header';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const UserAIConnect: React.FC<UserAIConnectProps> = ({
  onOpenHelp,
  variant = 'default',
  open,
  onOpenChange,
}) => {
  const { user, openAuthModal } = useAuth();
  const [localOpen, setLocalOpen] = useState(false);
  const isOpen = open ?? localOpen;
  const [provider, setProvider] = useState<Provider>('openai');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [connection, setConnection] = useState<Connection>({ connected: false });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user) { setConnection({ connected: false }); return; }
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/user-ai', { headers: { Authorization: 'Bearer ' + token, ...(await getAppCheckHeaders()) }, cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        if (!cancelled) {
          setConnection({ connected: data.connected === true, provider: data.provider, updatedAt: data.updatedAt });
          if (data.provider) setProvider(data.provider);
        }
      } catch { /* A falha de status não impede o uso da IA padrão. */ }
    };
    void load();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const updateOpen = (nextOpen: boolean) => {
    if (open === undefined) setLocalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const startSetup = () => {
    if (!user) {
      openAuthModal('signin', 'Entre na TemperDevWorks para conectar sua própria chave de API.');
      return;
    }
    setNotice('');
    updateOpen(true);
  };

  const saveKey = async () => {
    if (!user || !apiKey.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/user-ai', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(await getAppCheckHeaders()) },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ provider, apiKey: apiKey.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível conectar essa chave.');
      setConnection({ connected: true, provider: data.provider });
      setApiKey('');
      setNotice('Chave validada e conectada. Suas ferramentas de IA passarão a usar esse provedor.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível conectar a chave.');
    } finally { setBusy(false); }
  };

  const removeKey = async () => {
    if (!user) return;
    setBusy(true);
    setNotice('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/user-ai', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token, ...(await getAppCheckHeaders()) }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível remover a chave.');
      setConnection({ connected: false });
      setApiKey('');
      setNotice('Chave removida. A TemperDevWorks voltou a usar a IA padrão.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível remover a chave.');
    } finally { setBusy(false); }
  };

  const selected = PROVIDERS.find((item) => item.id === connection.provider);

  return (
    <>
      <div className={variant === 'header' ? '' : 'mt-5 flex justify-center'}>
        <button
          type="button"
          onClick={startSetup}
          className={variant === 'header'
            ? 'inline-flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-neutral-300 transition hover:bg-surface-raised hover:text-white focus:outline-none focus:ring-2 focus:ring-[#00703a]/30'
            : 'inline-flex items-center gap-2 rounded-md border border-line-default bg-surface-raised px-3.5 py-2 text-xs font-medium text-neutral-200 transition hover:border-[#00703a]/60 hover:text-white focus:outline-none focus:ring-2 focus:ring-[#00703a]/30'}
        >
          {variant === 'header'
            ? <span className={`h-1.5 w-1.5 rounded-full ${connection.connected ? 'bg-[#00703a]' : 'bg-neutral-500'}`} />
            : <KeyRound className="h-4 w-4 text-[#00703a]" />}
          {variant === 'header' ? 'Conectar IA' : connection.connected ? 'Minha IA conectada' : 'Conectar minha IA'}
          {variant === 'default' && connection.connected && <Check className="h-4 w-4 text-[#00703a]" />}
        </button>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) updateOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="user-ai-title" className="my-auto w-full max-w-md rounded-xl border border-line-default bg-surface-card p-5 shadow-xl shadow-black/20">
            <div className="flex items-start justify-between gap-4">
              <div><div className="mb-1 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#00703a]"><ShieldCheck className="h-4 w-4" /> Conexão privada</div><h3 id="user-ai-title" className="text-base font-semibold text-white">Conecte sua IA</h3><p className="mt-1 text-xs leading-5 text-neutral-400">Escolha o provedor e informe sua chave de API.</p></div>
              <button type="button" aria-label="Fechar" onClick={() => updateOpen(false)} disabled={busy} className="rounded-lg p-2 text-neutral-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"><X className="h-5 w-5" /></button>
            </div>

            {connection.connected && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#00703a]/20 bg-[#00703a]/[0.06] p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#00703a]"><Check className="h-4 w-4" /> {selected?.name || 'Sua IA'} conectada</div>
                <button type="button" onClick={() => void removeKey()} disabled={busy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 hover:text-red-200 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Remover</button>
              </div>
            )}

            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="user-ai-provider">Provedor de IA</label>
              <select id="user-ai-provider" value={provider} onChange={(event) => setProvider(event.target.value as Provider)} className="w-full rounded-xl border border-line-default bg-surface-card px-3 py-3 text-sm text-white outline-none focus:border-[#00703a]">
                {PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.name} — {item.hint}</option>)}
              </select>
            </div>
            <div className="mt-4">
              <label className="mb-2 block text-xs font-bold text-neutral-300" htmlFor="user-ai-key">Chave de API</label>
              <div className="relative">
                <input id="user-ai-key" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Cole sua chave de API aqui" className="w-full rounded-xl border border-line-default bg-surface-card px-4 py-3 pr-12 font-mono text-sm text-white outline-none placeholder:font-sans placeholder:text-neutral-600 focus:border-[#00703a]" />
                <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-white">{showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-neutral-500">A chave é armazenada criptografada e não volta ao navegador.</p>
              <p className="mt-2 text-[11px] leading-5 text-neutral-500">Uma conexão ativa por vez. Conectar outro provedor substitui a atual.</p>
            </div>
            {notice && <p role="status" className="mt-4 rounded-lg border border-line-default bg-surface-card p-3 text-xs leading-5 text-neutral-300">{notice}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => updateOpen(false)} disabled={busy} className="rounded-lg border border-line-default px-4 py-2.5 text-xs font-semibold text-neutral-300 hover:bg-white/5 disabled:opacity-40">Fechar</button>
              <button type="button" onClick={() => void saveKey()} disabled={busy || !apiKey.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00703a] px-4 py-2.5 text-xs font-black text-white hover:bg-[#00703a] disabled:cursor-not-allowed disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Validar e conectar</button>
            </div>
            <p className="mt-3 text-[10px] leading-4 text-neutral-500">O uso da API pode gerar cobranças na conta do próprio provedor. A assinatura ChatGPT Plus, por exemplo, não inclui automaticamente créditos da API.</p>
            <button type="button" onClick={() => { updateOpen(false); onOpenHelp(); }} className="mt-2 text-xs font-semibold text-[#00703a] hover:text-white">Precisa de ajuda para criar sua chave?</button>
          </section>
        </div>
      )}
    </>
  );
};
