import React, { useEffect, useState } from 'react';
import { Bot, Check, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type Provider = 'openai' | 'grok' | 'gemini' | 'claude';
type Connection = { connected: boolean; provider?: Provider; updatedAt?: string };
const PROVIDERS: { id: Provider; name: string; mark: string; color: string; hint: string }[] = [
  { id: 'openai', name: 'ChatGPT', mark: '◎', color: 'text-white', hint: 'OpenAI API' },
  { id: 'grok', name: 'Grok', mark: '𝕏', color: 'text-white', hint: 'xAI API' },
  { id: 'gemini', name: 'Gemini', mark: '✦', color: 'text-sky-300', hint: 'Google AI' },
  { id: 'claude', name: 'Claude', mark: '✳', color: 'text-orange-300', hint: 'Anthropic API' },
];

export const UserAIConnect: React.FC<{ onOpenHelp: () => void }> = ({ onOpenHelp }) => {
  const { user, openAuthModal } = useAuth();
  const [activeLogo, setActiveLogo] = useState(0);
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<Provider>('openai');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [connection, setConnection] = useState<Connection>({ connected: false });

  useEffect(() => {
    const timer = window.setInterval(() => setActiveLogo((value) => (value + 1) % PROVIDERS.length), 2200);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user) { setConnection({ connected: false }); return; }
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/user-ai', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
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

  const startSetup = () => {
    if (!user) {
      openAuthModal('signin', 'Entre na ForgeDev para conectar sua própria chave de API.');
      return;
    }
    setNotice('');
    setOpen(true);
  };

  const saveKey = async () => {
    if (!user || !apiKey.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/user-ai', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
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
      const response = await fetch('/api/user-ai', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível remover a chave.');
      setConnection({ connected: false });
      setApiKey('');
      setNotice('Chave removida. A ForgeDev voltou a usar a IA padrão.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível remover a chave.');
    } finally { setBusy(false); }
  };

  const selected = PROVIDERS.find((item) => item.id === connection.provider);
  const rotating = PROVIDERS[activeLogo];

  return (
    <>
      <section className="mt-8 w-full max-w-5xl overflow-hidden rounded-2xl border border-[#303a33] bg-[#181b19] text-left shadow-xl shadow-black/25">
        <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-7">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#00e676]">
              <KeyRound className="h-3.5 w-3.5" /> Personalize sua experiência
            </div>
            <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">Use sua própria IA</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-neutral-400">Conecte sua chave de API da sua IA favorita e use seu próprio provedor nas ferramentas da ForgeDev.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Provedores compatíveis">
              {PROVIDERS.map((item, index) => (
                <span key={item.id} className={'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-500 ' + (activeLogo === index ? 'border-[#00e676]/50 bg-[#00e676]/[0.08] text-white shadow-[0_0_16px_rgba(0,230,118,0.09)]' : 'border-[#343a36] bg-[#121513] text-neutral-500')}>
                  <span className={'text-base leading-none ' + item.color}>{item.mark}</span>{item.name}
                </span>
              ))}
            </div>
          </div>
          <div className="flex min-w-[210px] flex-col gap-2 sm:items-end">
            <button type="button" onClick={startSetup} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-5 py-3 text-sm font-black text-[#07110b] transition hover:bg-[#19f58b] focus:outline-none focus:ring-2 focus:ring-[#00e676]/40">
              <KeyRound className="h-4 w-4" /> {connection.connected ? 'Gerenciar minha IA' : 'Conectar chave de API'}
            </button>
            <p className="text-center text-[11px] text-neutral-500 sm:text-right"> {connection.connected ? 'Sua IA personalizada está conectada' : 'Você também pode continuar com a IA da ForgeDev'} </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-[#2b312d] bg-[#141715] px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <span className="inline-flex items-center gap-2 text-neutral-400"><span className="h-1.5 w-1.5 rounded-full bg-[#00e676]" /> {connection.connected ? 'Provedor conectado: ' + (selected?.name || 'Sua IA') : 'IA padrão da ForgeDev ativa'}</span>
          <button type="button" onClick={onOpenHelp} className="text-left font-semibold text-[#00e676] underline decoration-[#00e676]/40 underline-offset-4 transition hover:text-white">Como obter a chave de API da minha IA?</button>
        </div>
      </section>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="user-ai-title" className="my-auto w-full max-w-lg rounded-2xl border border-[#39433c] bg-[#171a18] p-5 shadow-2xl shadow-black/60 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div><div className="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]"><ShieldCheck className="h-4 w-4" /> Conexão privada</div><h3 id="user-ai-title" className="text-xl font-black text-white">Conecte sua IA</h3><p className="mt-1 text-sm leading-5 text-neutral-400">Escolha o provedor e informe sua chave de API.</p></div>
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)} disabled={busy} className="rounded-lg p-2 text-neutral-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"><X className="h-5 w-5" /></button>
            </div>

            {connection.connected && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#00e676]/20 bg-[#00e676]/[0.06] p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#a7f3c7]"><Check className="h-4 w-4" /> {selected?.name || 'Sua IA'} conectada</div>
                <button type="button" onClick={() => void removeKey()} disabled={busy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 hover:text-red-200 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Remover</button>
              </div>
            )}

            <div className="mt-5">
              <label className="mb-2 block text-xs font-bold text-neutral-300" htmlFor="user-ai-provider">Provedor de IA</label>
              <select id="user-ai-provider" value={provider} onChange={(event) => setProvider(event.target.value as Provider)} className="w-full rounded-xl border border-[#343a36] bg-[#101311] px-3 py-3 text-sm text-white outline-none focus:border-[#00e676]">
                {PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.name} — {item.hint}</option>)}
              </select>
            </div>
            <div className="mt-4">
              <label className="mb-2 block text-xs font-bold text-neutral-300" htmlFor="user-ai-key">Chave de API</label>
              <div className="relative">
                <input id="user-ai-key" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Cole sua chave de API aqui" className="w-full rounded-xl border border-[#343a36] bg-[#101311] px-4 py-3 pr-12 font-mono text-sm text-white outline-none placeholder:font-sans placeholder:text-neutral-600 focus:border-[#00e676]" />
                <button type="button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-white">{showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-neutral-500">A chave vai do navegador ao servidor da ForgeDev, é validada com o provedor e armazenada criptografada. Depois de salva, ela nunca é devolvida ao navegador.</p>
              <p className="mt-2 text-[11px] leading-5 text-neutral-500">Você mantém um provedor conectado por vez. Ao conectar outro, a conexão atual será substituída.</p>
            </div>
            {notice && <p role="status" className="mt-4 rounded-xl border border-[#343a36] bg-[#101311] p-3 text-xs leading-5 text-neutral-300">{notice}</p>}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setOpen(false)} disabled={busy} className="rounded-xl border border-[#343a36] px-4 py-3 text-sm font-semibold text-neutral-300 hover:bg-white/5 disabled:opacity-40">Fechar</button>
              <button type="button" onClick={() => void saveKey()} disabled={busy || !apiKey.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e676] px-5 py-3 text-sm font-black text-[#07110b] hover:bg-[#19f58b] disabled:cursor-not-allowed disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Validar e conectar</button>
            </div>
            <p className="mt-4 text-[10px] leading-5 text-neutral-500">O uso da API pode gerar cobranças na conta do próprio provedor. A assinatura ChatGPT Plus, por exemplo, não inclui automaticamente créditos da API.</p>
            <button type="button" onClick={() => { setOpen(false); onOpenHelp(); }} className="mt-2 text-xs font-semibold text-[#00e676] hover:text-white">Precisa de ajuda para criar sua chave?</button>
          </section>
        </div>
      )}
    </>
  );
};
