import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FilePenLine,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  formatUsageReset,
  getToolUsage,
  type AiUsageSnapshot,
} from "../../utils/anonymousUsage";
import { useAuth } from "../../context/AuthContext";

type WritingStyle = "natural" | "academic" | "professional" | "conversational" | "concise";

type ApiResponse = {
  text?: string;
  error?: string;
  usage?: AiUsageSnapshot;
};

const MAX_TEXT_LENGTH = 12000;
const MAX_GUIDANCE_LENGTH = 1000;
const STYLE_OPTIONS: Array<{ value: WritingStyle; label: string; description: string }> = [
  { value: "natural", label: "Natural e fluido", description: "Mais clareza, ritmo e variedade sem perder sua voz." },
  { value: "academic", label: "Acadêmico", description: "Linguagem formal, coesa e adequada a trabalhos acadêmicos." },
  { value: "professional", label: "Profissional", description: "Direto, organizado e apropriado para o ambiente de trabalho." },
  { value: "conversational", label: "Conversacional", description: "Leve e próximo, sem perder a clareza." },
  { value: "concise", label: "Mais conciso", description: "Remove excessos e repetições sem eliminar informações importantes." },
];

export const TextHumanizer: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const pendingRequestRef = useRef(false);

  const [originalText, setOriginalText] = useState("");
  const [guidance, setGuidance] = useState("");
  const [style, setStyle] = useState<WritingStyle>("natural");
  const [rewrittenText, setRewrittenText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadUsage = async () => {
      try {
        const idToken = user ? await user.getIdToken() : undefined;
        const result = await getToolUsage("text-humanizer", idToken);
        if (!cancelled) {
          setUsage(result);
          setUsageUnavailable(false);
        }
      } catch {
        if (!cancelled) setUsageUnavailable(true);
      }
    };
    void loadUsage();
    return () => { cancelled = true; };
  }, [user]);

  const refreshUsage = async () => {
    try {
      const idToken = user ? await user.getIdToken() : undefined;
      const result = await getToolUsage("text-humanizer", idToken);
      setUsage(result);
      setUsageUnavailable(false);
      return result;
    } catch {
      setUsageUnavailable(true);
      return null;
    }
  };

  const handleHumanize = async () => {
    const text = originalText.trim();
    const extraGuidance = guidance.trim();

    if (isGenerating) return;
    if (text.length < 30) {
      setError("Insira pelo menos 30 caracteres para revisar o texto.");
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      setError("O texto ultrapassa o limite de 12.000 caracteres.");
      return;
    }

    if (!user) {
      pendingRequestRef.current = true;
      openAuthModal(
        "signin",
        "Entre gratuitamente para revisar o texto. Seu conteúdo ficará preenchido enquanto você entra."
      );
      return;
    }

    setIsGenerating(true);
    setError(null);
    setRewrittenText("");
    setCopied(false);

    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/humanizer", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + idToken,
        },
        body: JSON.stringify({
          text,
          style,
          guidance: extraGuidance || undefined,
        }),
      });

      const responseText = await response.text();
      let data: ApiResponse = {};
      if (responseText.trim()) {
        try {
          data = JSON.parse(responseText) as ApiResponse;
        } catch {
          throw new Error(
            response.status
              ? "O servidor respondeu com HTTP " + response.status + ", mas retornou um conteúdo inválido."
              : "O servidor retornou uma resposta inválida."
          );
        }
      } else if (!response.ok) {
        throw new Error("O servidor encerrou a solicitação sem resposta (HTTP " + response.status + ").");
      } else {
        throw new Error("O servidor retornou uma resposta vazia. Tente novamente.");
      }

      if (data.usage) setUsage(data.usage);
      if (!response.ok || !data.text) {
        throw new Error(data.error || "Não foi possível revisar o texto agora.");
      }
      setRewrittenText(data.text);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Falha ao revisar o texto. Tente novamente."
      );
    } finally {
      setIsGenerating(false);
      await refreshUsage();
    }
  };

  useEffect(() => {
    if (!user || !pendingRequestRef.current) return;
    pendingRequestRef.current = false;
    void handleHumanize();
  }, [user]);

  const copyResult = async () => {
    if (!rewrittenText) return;
    try {
      await navigator.clipboard.writeText(rewrittenText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o resultado e copie manualmente.");
    }
  };

  const useResultAsOriginal = () => {
    if (!rewrittenText) return;
    setOriginalText(rewrittenText);
    setRewrittenText("");
    setCopied(false);
    setError(null);
  };

  const clearAll = () => {
    setOriginalText("");
    setGuidance("");
    setRewrittenText("");
    setError(null);
    setCopied(false);
  };

  const selectedStyle = STYLE_OPTIONS.find((option) => option.value === style) ?? STYLE_OPTIONS[0];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-12 text-neutral-100">
      <section className="relative overflow-hidden rounded-[28px] border border-[#26372d] bg-gradient-to-br from-[#14251c] via-[#151b18] to-[#111] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-[#00e676]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#00e676]/20 bg-[#00e676]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">
              <Sparkles className="h-3.5 w-3.5" />
              Escrita assistida
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Humanizador de <span className="text-[#00e676]">Textos</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-400">
              Reescreva textos com mais naturalidade, clareza e fluidez. Preserve suas ideias,
              informações e o sentido original enquanto ajusta o tom da escrita.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-black/20 px-4 py-3 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#00e676]/20 bg-[#00e676]/10 text-[#00e676]">
              <FilePenLine className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">Revisão de escrita</div>
              <div className="mt-1 text-[10px] text-neutral-500">Português e outros idiomas</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">Etapa 01</div>
              <h2 className="mt-1 text-sm font-bold text-white">Texto original</h2>
            </div>
            <span className="rounded-lg border border-[#333936] bg-[#111413] px-2.5 py-1.5 text-[10px] font-mono text-neutral-500">
              {originalText.length.toLocaleString("pt-BR")} / {MAX_TEXT_LENGTH.toLocaleString("pt-BR")}
            </span>
          </div>

          <textarea
            value={originalText}
            onChange={(event) => {
              setOriginalText(event.target.value);
              setRewrittenText("");
              setError(null);
              setCopied(false);
            }}
            maxLength={MAX_TEXT_LENGTH}
            rows={13}
            placeholder="Cole aqui o texto que deseja revisar..."
            className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-4 text-sm leading-7 text-neutral-100 outline-none transition-colors placeholder:text-neutral-600 focus:border-[#00e676]/60 focus:ring-2 focus:ring-[#00e676]/10"
          />

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Estilo de escrita</span>
              <select
                value={style}
                onChange={(event) => setStyle(event.target.value as WritingStyle)}
                className="w-full rounded-xl border border-[#303632] bg-[#101211] px-3 py-3 text-xs text-white outline-none focus:border-[#00e676]/60"
              >
                {STYLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <span className="mt-2 block text-[10px] leading-5 text-neutral-500">{selectedStyle.description}</span>
            </label>

            <label className="block">
              <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Orientações extras <span className="font-normal normal-case tracking-normal">(opcional)</span></span>
              <textarea
                value={guidance}
                onChange={(event) => setGuidance(event.target.value)}
                maxLength={MAX_GUIDANCE_LENGTH}
                rows={3}
                placeholder="Ex.: mantenha a primeira pessoa e não altere os termos técnicos."
                className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] px-3 py-3 text-xs leading-5 text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-[#00e676]/60"
              />
            </label>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.06] p-3 text-xs leading-5 text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleHumanize()}
              disabled={isGenerating || originalText.trim().length < 30}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3.5 text-sm font-black text-[#07110b] transition-colors hover:bg-[#18f58a] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {isGenerating ? "Revisando texto..." : "Humanizar texto"}
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={isGenerating || (!originalText && !rewrittenText && !guidance)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#303632] bg-[#111413] px-4 py-3.5 text-xs font-semibold text-neutral-300 transition-colors hover:border-neutral-500 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              Limpar
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#2a302c] pt-4 text-[10px] text-neutral-500">
            <span>
              {usage ? usage.remaining + " de " + usage.limit + " solicitações disponíveis" : usageUnavailable ? "Limite indisponível no momento" : "Consultando limite..."}
            </span>
            {usage?.resetAt && <span>{formatUsageReset(usage.resetAt)}</span>}
            {!user && <span className="w-full text-neutral-600">É necessário entrar em uma conta com e-mail confirmado para usar a IA.</span>}
          </div>
        </section>

        <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">Etapa 02</div>
              <h2 className="mt-1 text-sm font-bold text-white">Texto revisado</h2>
            </div>
            {rewrittenText && (
              <span className="rounded-lg border border-[#00e676]/20 bg-[#00e676]/[0.06] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider text-[#00e676]">
                Pronto
              </span>
            )}
          </div>

          {rewrittenText ? (
            <>
              <textarea
                readOnly
                value={rewrittenText}
                rows={17}
                aria-label="Texto revisado"
                className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-4 text-sm leading-7 text-neutral-100 outline-none"
              />
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void copyResult()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3 text-xs font-black text-[#07110b] transition-colors hover:bg-[#18f58a]"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copiado" : "Copiar resultado"}
                </button>
                <button
                  type="button"
                  onClick={useResultAsOriginal}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#303632] bg-[#111413] px-4 py-3 text-xs font-semibold text-neutral-300 transition-colors hover:border-neutral-500"
                >
                  <RotateCcw className="h-4 w-4" />
                  Editar novamente
                </button>
              </div>
            </>
          ) : (
            <div className="flex min-h-[385px] flex-col items-center justify-center rounded-xl border border-dashed border-[#303632] bg-[#101211]/70 px-6 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#00e676]/15 bg-[#00e676]/[0.06] text-[#00e676]">
                <FilePenLine className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-neutral-300">Seu texto revisado aparecerá aqui</p>
              <p className="mt-2 max-w-xs text-[11px] leading-5 text-neutral-500">
                Cole o conteúdo, escolha um estilo e inicie a revisão.
              </p>
            </div>
          )}

          <div className="mt-5 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3 text-[10px] leading-5 text-neutral-400">
            O resultado é uma sugestão de edição, não uma comprovação de autoria humana nem uma garantia sobre classificadores automáticos. Confira dados, citações e informações importantes antes de utilizar o texto.
          </div>
        </section>
      </div>
    </div>
  );
};
