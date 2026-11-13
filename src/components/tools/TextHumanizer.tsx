import React, { useState } from "react";
import {
  Check,
  Copy,
  FilePenLine,
  RotateCcw,
  Sparkles,
  Trash2,
  WandSparkles,
} from "lucide-react";
import {
  rewriteTextLocally,
  type TextRewriteOptions,
  type WritingStyle,
} from "../../utils/textHumanizer";

const MAX_TEXT_LENGTH = 12000;

const STYLE_OPTIONS: Array<{ value: WritingStyle; label: string; description: string }> = [
  { value: "natural", label: "Natural e fluido", description: "Simplifica expressões formais e corrige repetições." },
  { value: "academic", label: "Acadêmico", description: "Preserva um tom formal e evita contrações coloquiais." },
  { value: "professional", label: "Profissional", description: "Mantém uma comunicação direta e formal." },
  { value: "conversational", label: "Conversacional", description: "Usa construções mais próximas da fala cotidiana." },
  { value: "concise", label: "Mais conciso", description: "Prioriza a remoção de repetições e redundâncias." },
];

const DEFAULT_OPTIONS: TextRewriteOptions = {
  correctSpacing: true,
  removeRepeatedWords: true,
  simplifyExpressions: true,
  removeRedundancies: true,
};

export const TextHumanizer: React.FC = () => {
  const [originalText, setOriginalText] = useState("");
  const [style, setStyle] = useState<WritingStyle>("natural");
  const [options, setOptions] = useState<TextRewriteOptions>(DEFAULT_OPTIONS);
  const [rewrittenText, setRewrittenText] = useState("");
  const [changes, setChanges] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");

  const updateOption = (key: keyof TextRewriteOptions, checked: boolean) => {
    setOptions((current) => ({ ...current, [key]: checked }));
    setRewrittenText("");
    setChanges([]);
  };

  const handleRewrite = () => {
    if (originalText.trim().length < 10) {
      setNotice("Insira pelo menos 10 caracteres para revisar o texto.");
      return;
    }
    if (originalText.length > MAX_TEXT_LENGTH) {
      setNotice("O texto ultrapassa o limite de 12.000 caracteres.");
      return;
    }

    const result = rewriteTextLocally(originalText, style, options);
    setRewrittenText(result.text);
    setChanges(result.changes);
    setCopied(false);
    setNotice(
      result.changed
        ? "Revisão local concluída. Confira cada alteração antes de usar."
        : "Nenhum dos padrões selecionados foi encontrado. O texto foi mantido."
    );
  };

  const copyResult = async () => {
    if (!rewrittenText) return;
    try {
      await navigator.clipboard.writeText(rewrittenText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice("Não foi possível copiar automaticamente. Selecione o resultado e copie manualmente.");
    }
  };

  const useResultAsOriginal = () => {
    if (!rewrittenText) return;
    setOriginalText(rewrittenText);
    setRewrittenText("");
    setChanges([]);
    setCopied(false);
    setNotice("");
  };

  const clearAll = () => {
    setOriginalText("");
    setRewrittenText("");
    setChanges([]);
    setCopied(false);
    setNotice("");
  };

  const selectedStyle = STYLE_OPTIONS.find((option) => option.value === style) ?? STYLE_OPTIONS[0];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-12 text-neutral-100">
      <section className="relative overflow-hidden rounded-[28px] border border-[#26372d] bg-gradient-to-br from-[#14251c] via-[#151b18] to-[#111] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-[#00e676]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#00e676]/20 bg-[#00e676]/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#00e676]">
              <WandSparkles className="h-3.5 w-3.5" />
              Algoritmo local · sem IA
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Humanizador de <span className="text-[#00e676]">Textos</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-400">
              Faça ajustes automáticos de escrita, pontuação e redundâncias diretamente no navegador.
              Seu texto não é enviado a uma API nem precisa de login.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-black/20 px-4 py-3 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#00e676]/20 bg-[#00e676]/10 text-[#00e676]">
              <FilePenLine className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">100% no dispositivo</div>
              <div className="mt-1 text-[10px] text-neutral-500">Sem servidor · Sem cota</div>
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
              setChanges([]);
              setNotice("");
              setCopied(false);
            }}
            maxLength={MAX_TEXT_LENGTH}
            rows={13}
            placeholder="Cole aqui o texto que deseja revisar..."
            className="w-full resize-y rounded-xl border border-[#303632] bg-[#101211] p-4 text-sm leading-7 text-neutral-100 outline-none transition-colors placeholder:text-neutral-600 focus:border-[#00e676]/60 focus:ring-2 focus:ring-[#00e676]/10"
          />

          <div className="mt-4">
            <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Estilo de revisão</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STYLE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setStyle(option.value);
                    setRewrittenText("");
                    setChanges([]);
                  }}
                  className={"rounded-xl border px-3 py-2.5 text-left transition-colors " + (
                    style === option.value
                      ? "border-[#00e676]/50 bg-[#00e676]/[0.08] text-white"
                      : "border-[#303632] bg-[#101211] text-neutral-400 hover:border-neutral-500"
                  )}
                >
                  <span className="block text-xs font-semibold">{option.label}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-neutral-500">{option.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#303632] bg-[#101211] p-4">
            <span className="mb-3 block text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">Ajustes automáticos</span>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["correctSpacing", "Corrigir espaços e pontuação"],
                ["removeRepeatedWords", "Remover palavras duplicadas"],
                ["simplifyExpressions", "Simplificar expressões formais"],
                ["removeRedundancies", "Eliminar redundâncias comuns"],
              ] as Array<[keyof TextRewriteOptions, string]>).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(event) => updateOption(key, event.target.checked)}
                    className="h-4 w-4 accent-[#00e676]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {notice && (
            <div className="mt-4 rounded-xl border border-[#00e676]/20 bg-[#00e676]/[0.05] p-3 text-xs leading-5 text-neutral-300">
              {notice}
            </div>
          )}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleRewrite}
              disabled={originalText.trim().length < 10}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3.5 text-sm font-black text-[#07110b] transition-colors hover:bg-[#18f58a] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              Revisar texto localmente
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={!originalText && !rewrittenText}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#303632] bg-[#111413] px-4 py-3.5 text-xs font-semibold text-neutral-300 transition-colors hover:border-neutral-500 disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              Limpar
            </button>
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
              {changes.length > 0 ? (
                <div className="mt-3 rounded-xl border border-[#303632] bg-[#101211] p-3">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">Alterações realizadas</p>
                  <ul className="space-y-1.5">
                    {changes.map((change) => (
                      <li key={change} className="flex items-center gap-2 text-[11px] text-neutral-300">
                        <Check className="h-3.5 w-3.5 text-[#00e676]" />
                        {change}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-neutral-500">Nenhum padrão selecionado precisou de alteração.</p>
              )}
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
                O processamento é local e aplica apenas regras explícitas de revisão.
              </p>
            </div>
          )}

          <div className="mt-5 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3 text-[10px] leading-5 text-neutral-400">
            Este algoritmo não entende o contexto como um modelo de linguagem: ele altera somente padrões conhecidos. Revise o resultado. Não foi projetado para contornar detectores de IA e não garante classificação por scanners.
          </div>
        </section>
      </div>
    </div>
  );
};
