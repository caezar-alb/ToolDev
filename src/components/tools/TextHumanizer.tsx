import React, { useState } from "react";
import { Check, Copy, FilePenLine, Loader2, RotateCcw, Sparkles, Trash2, WandSparkles } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

type WritingStyle = "natural" | "academic" | "professional" | "conversational" | "concise";
type ApiResult = { text?: string; error?: string; usage?: { limit: number; used: number; remaining: number; resetAt: string | null }; model?: string };
const MAX_TEXT_LENGTH = 12000;
const STYLES: Array<{ value: WritingStyle; label: string; description: string }> = [
  { value: "natural", label: "Natural e fluido", description: "Mais clareza, ritmo e variedade sem perder sua voz." },
  { value: "academic", label: "Acadêmico", description: "Formal, coeso e adequado a trabalhos acadêmicos." },
  { value: "professional", label: "Profissional", description: "Direto, organizado e apropriado ao trabalho." },
  { value: "conversational", label: "Conversacional", description: "Leve e próximo, sem exagerar em gírias." },
  { value: "concise", label: "Mais conciso", description: "Remove excessos preservando informações." },
];

export const TextHumanizer: React.FC = () => {
  const { user, requireAuth } = useAuth();
  const [originalText, setOriginalText] = useState("");
  const [style, setStyle] = useState<WritingStyle>("natural");
  const [guidance, setGuidance] = useState("");
  const [rewrittenText, setRewrittenText] = useState("");
  const [usage, setUsage] = useState<ApiResult["usage"]>();
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const handleRewrite = async () => {
    if (!user) { requireAuth(() => { void handleRewrite(); }, "Humanizador de Textos"); return; }
    if (originalText.trim().length < 30) { setError("Insira pelo menos 30 caracteres para revisar o texto."); return; }
    if (originalText.length > MAX_TEXT_LENGTH) { setError("O texto ultrapassa o limite de 12.000 caracteres."); return; }
    setLoading(true); setError(""); setRewrittenText(""); setCopied(false);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/humanizer", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        credentials: "same-origin", cache: "no-store",
        body: JSON.stringify({ text: originalText, style, guidance })
      });
      const data = await response.json() as ApiResult;
      if (!response.ok || !data.text) throw new Error(data.error || "Não foi possível revisar o texto.");
      setRewrittenText(data.text); setUsage(data.usage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ocorreu um erro ao revisar o texto.");
    } finally { setLoading(false); }
  };

  const copyResult = async () => {
    if (!rewrittenText) return;
    try { await navigator.clipboard.writeText(rewrittenText); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setError("Não foi possível copiar automaticamente. Selecione o resultado e copie manualmente."); }
  };
  const clearAll = () => { setOriginalText(""); setRewrittenText(""); setGuidance(""); setError(""); setUsage(undefined); setCopied(false); };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-12 text-neutral-100">
      <section className="relative overflow-hidden rounded-[28px] border border-[#26372d] bg-gradient-to-br from-[#14251c] via-[#151b18] to-[#111] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-[#00e676]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#00e676]/20 bg-[#00e676]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]"><WandSparkles className="h-3.5 w-3.5" /> Reescrita com IA · ForgeDev</div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Humanizador de <span className="text-[#00e676]">Textos</span></h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-400">Reescreva textos com mais naturalidade, clareza e fluidez usando IA, preservando as ideias e informações originais.</p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-black/20 px-4 py-3"><div className="text-xs font-bold text-white">IA padrão ou sua IA conectada</div><div className="mt-1 text-[10px] text-neutral-500">Até 7 solicitações a cada 24h</div></div>
        </div>
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5">
          <div className="mb-4"><div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">Etapa 01</div><h2 className="mt-1 text-sm font-bold text-white">Texto original</h2></div>
          <textarea value={originalText} onChange={e => {setOriginalText(e.target.value);setRewrittenText("");setError("");}} maxLength={MAX_TEXT_LENGTH} rows={12} placeholder="Cole aqui o texto que deseja reescrever..." className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-4 text-sm leading-7 text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-[#00e676]/60" />
          <div className="mt-2 text-right text-[10px] text-neutral-500">{originalText.length.toLocaleString("pt-BR")} / 12.000</div>
          <div className="mt-4"><span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Estilo de escrita</span><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STYLES.map(option => <button key={option.value} type="button" onClick={() => setStyle(option.value)} className={"rounded-xl border px-3 py-2.5 text-left transition-colors "+(style===option.value?"border-[#00e676]/50 bg-[#00e676]/[0.08] text-white":"border-[#303632] bg-[#101211] text-neutral-400 hover:border-neutral-500")}><span className="block text-xs font-semibold">{option.label}</span><span className="mt-1 block text-[10px] leading-4 text-neutral-500">{option.description}</span></button>)}
          </div></div>
          <div className="mt-4"><label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Orientações adicionais (opcional)</label><textarea value={guidance} onChange={e=>setGuidance(e.target.value)} maxLength={1000} rows={3} placeholder="Ex.: mantenha os termos técnicos e use uma linguagem mais simples..." className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-3 text-xs leading-6 text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-[#00e676]/60" /></div>
          {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/[0.06] p-3 text-xs leading-5 text-red-300">{error}</div>}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={()=>void handleRewrite()} disabled={loading||originalText.trim().length<30} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3.5 text-sm font-black text-[#07110b] transition-colors hover:bg-[#18f58a] disabled:cursor-not-allowed disabled:opacity-40">{loading?<><Loader2 className="h-4 w-4 animate-spin"/>Reescrevendo...</>:<><Sparkles className="h-4 w-4"/>Humanizar texto</>}</button>
            <button type="button" onClick={clearAll} disabled={loading||(!originalText&&!rewrittenText)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#303632] bg-[#111413] px-4 py-3.5 text-xs font-semibold text-neutral-300 hover:border-neutral-500 disabled:opacity-40"><Trash2 className="h-4 w-4"/>Limpar</button>
          </div>
          {usage && <p className="mt-3 text-[10px] text-neutral-500">{usage.remaining} de {usage.limit} solicitações restantes nas próximas 24 horas.</p>}
        </section>
        <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5">
          <div className="mb-4"><div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">Etapa 02</div><h2 className="mt-1 text-sm font-bold text-white">Texto reescrito</h2></div>
          {rewrittenText ? <><textarea readOnly value={rewrittenText} rows={17} aria-label="Texto reescrito" className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-4 text-sm leading-7 text-neutral-100 outline-none"/><div className="mt-4 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={()=>void copyResult()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3 text-xs font-black text-[#07110b]">{copied?<Check className="h-4 w-4"/>:<Copy className="h-4 w-4"/>}{copied?"Copiado":"Copiar resultado"}</button><button type="button" onClick={()=>{setOriginalText(rewrittenText);setRewrittenText("");}} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#303632] bg-[#111413] px-4 py-3 text-xs font-semibold text-neutral-300"><RotateCcw className="h-4 w-4"/>Editar novamente</button></div></>:<div className="flex min-h-[385px] flex-col items-center justify-center rounded-xl border border-dashed border-[#303632] bg-[#101211]/70 px-6 text-center"><div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#00e676]/15 bg-[#00e676]/[0.06] text-[#00e676]"><FilePenLine className="h-6 w-6"/></div><p className="text-sm font-semibold text-neutral-300">{loading?"A IA está trabalhando no seu texto...":"Seu texto reescrito aparecerá aqui"}</p><p className="mt-2 max-w-xs text-[11px] leading-5 text-neutral-500">O resultado preserva o sentido original e pode ser ajustado por estilo e orientações.</p></div>}
          <div className="mt-5 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3 text-[10px] leading-5 text-neutral-400">A IA pode cometer erros. Confira informações, números e termos técnicos. O serviço melhora a escrita, mas não garante classificação específica por detectores de IA.</div>
        </section>
      </div>
    </div>
  );
};
