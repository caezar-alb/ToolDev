import React, { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  ImagePlus,
  Loader2,
  Maximize,
  Minimize,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import {
  formatUsageReset,
  getToolUsage,
  type AiUsageSnapshot,
} from "../../utils/anonymousUsage";
import { useAuth } from "../../context/AuthContext";
import { getAppCheckHeaders } from "../../lib/firebase";
import { trackToolEvent } from '../../utils/analytics';

type GeneratedCode = {
  summary: string;
  html: string;
  css: string;
  js: string;
  assetNotes: string[];
};

type ApiResponse = {
  code?: GeneratedCode;
  error?: string;
  model?: string;
  usage?: AiUsageSnapshot;
};

type GroqDiagnosticResult = { ok?: boolean; code?: string; providerStatus?: number | null; modelAvailable?: boolean | null; error?: string };

type GenerationAction = "generate" | "refine";
type GenerationMode = "faithful" | "custom";
type ResultTab = "preview" | "code";
type CodeTab = "html" | "css" | "js";
type PreviewSize = "desktop" | "mobile";

const MAX_IMAGE_SIZE = 6 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Não foi possível ler a imagem."));
    };
    reader.onerror = () => reject(new Error("Falha ao ler a imagem selecionada."));
    reader.readAsDataURL(file);
  });
}

function buildPreviewDocument(code: GeneratedCode): string {
  const safeScript = (code.js || "").replace(/<\/script/gi, "<\\/script");
  return (
    "<!doctype html><html lang=\"pt-BR\"><head>" +
    "<meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">" +
    "<meta name=\"color-scheme\" content=\"light dark\"><style>" +
    code.css +
    "</style></head><body>" +
    code.html +
    "<script>" +
    safeScript +
    "</script><script>" +
    "document.addEventListener('click',function(event){var target=event.target;var link=target instanceof Element?target.closest('a'):null;if(link)event.preventDefault();},true);" +
    "document.addEventListener('submit',function(event){event.preventDefault();},true);" +
    "</script></body></html>"
  );
}

function buildExportHtml(): string {
  return (
    "<!doctype html>\n<html lang=\"pt-BR\">\n<head>\n" +
    "  <meta charset=\"UTF-8\">\n" +
    "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n" +
    "  <title>Interface gerada pelo TemperDevWorks</title>\n" +
    "  <link rel=\"stylesheet\" href=\"style.css\">\n" +
    "</head>\n<body>\n" +
    "{{HTML}}\n" +
    "  <script src=\"script.js\" defer></script>\n</body>\n</html>"
  );
}

export const ImageToCodeBuilder: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const pendingGenerationRef = useRef<GenerationAction | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mode, setMode] = useState<GenerationMode>("faithful");
  const [prompt, setPrompt] = useState("");
  const [refinement, setRefinement] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<GeneratedCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>("preview");
  const [codeTab, setCodeTab] = useState<CodeTab>("html");
  const [previewSize, setPreviewSize] = useState<PreviewSize>("desktop");
  const [copied, setCopied] = useState(false);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const [isCheckingGroq, setIsCheckingGroq] = useState(false);
  const [groqDiagnostic, setGroqDiagnostic] = useState<{ kind: "success" | "warning" | "error"; message: string } | null>(null);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);

  useEffect(() => {
    const updateFullscreenState = () => {
      setIsPreviewFullscreen(document.fullscreenElement === previewContainerRef.current);
    };
    document.addEventListener("fullscreenchange", updateFullscreenState);
    return () => document.removeEventListener("fullscreenchange", updateFullscreenState);
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  useEffect(() => {
    let cancelled = false;
    const loadUsage = async () => {
      try {
        const idToken = user ? await user.getIdToken() : undefined;
        const result = await getToolUsage("ui-builder", idToken);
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
      const result = await getToolUsage("ui-builder", idToken);
      setUsage(result);
      setUsageUnavailable(false);
      return result;
    } catch {
      setUsageUnavailable(true);
      return null;
    }
  };

  const checkGroqConnection = async () => {
    if (!user) {
      openAuthModal("signin", "Entre na sua conta para verificar a conexão com o provedor de IA.");
      return;
    }

    setIsCheckingGroq(true);
    setGroqDiagnostic(null);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/groq-diagnostic", {
        method: "GET",
        credentials: "same-origin",
        headers: { Authorization: "Bearer " + idToken, ...(await getAppCheckHeaders()) },
      });
      const data = await response.json() as GroqDiagnosticResult;

      if (!response.ok) {
        throw new Error(data.error || `Não foi possível executar o diagnóstico (HTTP ${response.status}).`);
      }

      if (data.code === "MISSING_SECRET") {
        setGroqDiagnostic({ kind: "error", message: "O Cloudflare não está entregando GROQ_API_KEY à função de produção." });
      } else if (data.providerStatus === 401) {
        setGroqDiagnostic({ kind: "error", message: "O Groq rejeitou a chave configurada no Cloudflare (HTTP 401)." });
      } else if (data.providerStatus === 403) {
        setGroqDiagnostic({ kind: "error", message: "O Groq bloqueou o acesso dessa chave (HTTP 403)." });
      } else if (data.providerStatus === 429) {
        setGroqDiagnostic({ kind: "warning", message: "A chave chegou ao Groq, mas a consulta foi limitada temporariamente (HTTP 429)." });
      } else if (!data.ok && data.code === "PROVIDER_UNREACHABLE") {
        setGroqDiagnostic({ kind: "error", message: "A função do Cloudflare não conseguiu alcançar o Groq." });
      } else if (!data.ok) {
        setGroqDiagnostic({ kind: "error", message: `O Groq respondeu com HTTP ${data.providerStatus ?? "desconhecido"}.` });
      } else if (data.modelAvailable === false) {
        setGroqDiagnostic({ kind: "warning", message: "A chave foi aceita, mas o modelo qwen/qwen3.8-27b não aparece na lista disponível para ela." });
      } else {
        setGroqDiagnostic({ kind: "success", message: "Conexão confirmada: o Groq aceitou a chave de produção e o modelo qwen/qwen3.8-27b está disponível." });
      }
    } catch (diagnosticError) {
      setGroqDiagnostic({
        kind: "error",
        message: diagnosticError instanceof Error ? diagnosticError.message : "Falha ao verificar a conexão com o Groq.",
      });
    } finally {
      setIsCheckingGroq(false);
    }
  };

  const acceptFile = (file?: File) => {
    if (!file) return;
    setError(null);

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Escolha uma imagem PNG, JPG ou WebP.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError("A imagem ultrapassa 6 MB. Reduza o tamanho e tente novamente.");
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setGeneratedCode(null);
    setRefinement("");
    setResultTab("preview");
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setGeneratedCode(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const runGeneration = async (action: GenerationAction) => {
    if (!imageFile) {
      setError("Envie uma imagem de referência antes de gerar a interface.");
      return;
    }

    const activePrompt = action === "refine" ? refinement.trim() : prompt.trim();

    if (action === "refine" && !generatedCode) return;
    if (action === "refine" && !activePrompt) {
      setError("Descreva o ajuste que deseja realizar.");
      return;
    }
    if (action === "generate" && mode === "custom" && !activePrompt) {
      setError("Descreva o que deseja alterar no modo personalizado.");
      return;
    }

    if (!user) {
      pendingGenerationRef.current = action;
      openAuthModal(
        'signin',
        'Entre gratuitamente para gerar a interface. Sua imagem e suas instruções ficarão guardadas.'
      );
      return;
    }

    // The server-side D1 counter is authoritative; a client snapshot may be stale.

    setIsGenerating(true);
    trackToolEvent('tool_use', 'ui-builder', 'Gerador de interfaces', action);
    setError(null);
    setCopied(false);

    try {
      const image = await readFileAsDataUrl(imageFile);
      const idToken = await user.getIdToken();
      const response = await fetch("/api/ui-builder", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + idToken,
          ...(await getAppCheckHeaders()),
        },
        body: JSON.stringify({
          action,
          mode,
          image,
          prompt: activePrompt,
          code: action === "refine" ? generatedCode : undefined,
        }),
      });

      // Read the body as text first: some proxy/platform failures return an
      // empty body or non-JSON HTML, which makes response.json() throw
      // "Unexpected end of JSON input" and hides the real HTTP failure.
      const responseText = await response.text();
      let data: ApiResponse = {};
      if (responseText.trim()) {
        try {
          data = JSON.parse(responseText) as ApiResponse;
        } catch {
          const detail = response.status
            ? `O servidor respondeu com HTTP ${response.status}, mas retornou um conteúdo inválido.`
            : "O servidor retornou uma resposta inválida.";
          throw new Error(detail + " Tente novamente em instantes.");
        }
      } else if (!response.ok) {
        throw new Error(`O servidor encerrou a solicitação sem resposta (HTTP ${response.status}). Verifique a conexão e tente novamente.`);
      } else {
        throw new Error("O servidor retornou uma resposta vazia. Tente novamente.");
      }

      if (data.usage) setUsage(data.usage);

      if (!response.ok || !data.code) {
        throw new Error(data.error || `Não foi possível gerar a interface (HTTP ${response.status}).`);
      }

      // The API already recorded this request in D1; no Firestore quota write is needed.

      setGeneratedCode(data.code);
      setResultTab("preview");
      setCodeTab("html");
      setRefinement("");
      trackToolEvent('tool_success', 'ui-builder', 'Gerador de interfaces', action);
    } catch (generationError) {
      trackToolEvent('tool_error', 'ui-builder', 'Gerador de interfaces', action);
      setError(
        generationError instanceof Error
          ? generationError.message
          : "Falha ao gerar a interface. Tente novamente."
      );
    } finally {
      setIsGenerating(false);
      await refreshUsage();
    }
  };

  useEffect(() => {
    const pendingAction = pendingGenerationRef.current;
    if (!user || !pendingAction) return;
    pendingGenerationRef.current = null;
    void runGeneration(pendingAction);
  }, [user]);

  const currentCode = generatedCode ? generatedCode[codeTab] : "";
  const previewDocument = generatedCode ? buildPreviewDocument(generatedCode) : "";
  const quotaRemaining = usage?.remaining ?? 0;
  const quotaPercent = usage ? (usage.used / usage.limit) * 100 : 0;

  const copyCurrentCode = async () => {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o código e copie manualmente.");
    }
  };

  const togglePreviewFullscreen = async () => {
    try {
      if (document.fullscreenElement === previewContainerRef.current) {
        await document.exitFullscreen();
      } else if (previewContainerRef.current?.requestFullscreen) {
        await previewContainerRef.current.requestFullscreen();
      } else {
        setError("A visualização em tela cheia não é compatível com este navegador.");
      }
    } catch (fullscreenError) {
      setError(fullscreenError instanceof Error
        ? `Não foi possível abrir a tela cheia: ${fullscreenError.message}`
        : "Não foi possível abrir a visualização em tela cheia.");
    }
  };

  const downloadProject = async () => {
    if (!generatedCode) return;

    const zip = new JSZip();
    const indexHtml = buildExportHtml().replace("{{HTML}}", generatedCode.html);
    zip.file("index.html", indexHtml);
    zip.file("style.css", generatedCode.css);
    zip.file("script.js", generatedCode.js || "// Nenhum JavaScript adicional foi necessário.\n");

    const notes = generatedCode.assetNotes.length
      ? generatedCode.assetNotes.map((note) => "- " + note).join("\n")
      : "- Nenhuma dependência externa foi indicada.";

    zip.file(
      "README.txt",
      "PROJETO GERADO PELO TemperDevWorks\n\n" +
        generatedCode.summary +
        "\n\nCOMO EXECUTAR\n1. Extraia os arquivos na mesma pasta.\n2. Abra index.html no navegador.\n3. Recursos externos podem exigir conexão com a internet.\n\nOBSERVAÇÕES\n" +
        notes +
        "\n\nConfira licenças e atribuições de recursos externos antes de publicar."
    );

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "forgedev-interface.zip";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-12 text-neutral-100">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Gerador de Interfaces a partir de Imagem
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-neutral-400">
          Transforme uma imagem de referência em uma interface frontend. Gere HTML, CSS e JavaScript,
          visualize o resultado e refine o código para adaptar ao seu projeto.
        </p>
      </header>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(340px,0.82fr)_minmax(0,1.18fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line-default bg-surface-card p-5 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00703a]">Etapa 01</div>
                <h2 className="mt-1 text-sm font-bold text-white">Imagem de referência</h2>
              </div>
              <span className="rounded-lg border border-line-default bg-surface-card px-2.5 py-1.5 text-[9px] font-mono text-neutral-500">
                MÁX. 6 MB
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => acceptFile(event.target.files?.[0])}
            />

            {imagePreview ? (
              <div className="space-y-3">
                <div className="group relative overflow-hidden rounded-xl border border-line-default bg-surface-low">
                  <img
                    src={imagePreview}
                    alt="Imagem enviada como referência"
                    className="max-h-[310px] min-h-[190px] w-full object-contain"
                  />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-10">
                    <span className="min-w-0 truncate text-xs font-medium text-white">{imageFile?.name}</span>
                    <button
                      type="button"
                      onClick={removeImage}
                      aria-label="Remover imagem"
                      className="shrink-0 rounded-lg border border-white/10 bg-black/50 p-2 text-neutral-300 transition hover:border-red-400/40 hover:text-red-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-neutral-500">
                  <span>Referência carregada</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-semibold text-[#00703a] transition hover:text-white"
                  >
                    Trocar imagem
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                  acceptFile(event.dataTransfer.files?.[0]);
                }}
                className={
                  "flex min-h-[250px] w-full flex-col items-center justify-center rounded-xl border border-dashed px-5 text-center transition " +
                  (isDragging
                    ? "border-[#00703a] bg-[#00703a]/10"
                    : "border-line-default bg-surface-card hover:border-[#00703a]/65 hover:bg-surface-raised")
                }
              >
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00703a]/20 bg-[#00703a]/10 text-[#00703a]">
                  <ImagePlus className="h-7 w-7" />
                </div>
                <span className="text-sm font-bold text-neutral-100">Arraste sua imagem até aqui</span>
                <span className="mt-2 text-xs text-neutral-500">ou clique para procurar no computador</span>
                <span className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line-default bg-surface-raised px-3 py-2 text-[10px] font-bold text-neutral-300">
                  <Upload className="h-3.5 w-3.5 text-[#00703a]" />
                  Selecionar arquivo
                </span>
                <span className="mt-3 text-[9px] font-mono tracking-wider text-neutral-600">PNG · JPG · WEBP</span>
              </button>
            )}
          </section>

          <section className="rounded-2xl border border-line-default bg-surface-card p-5 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
            <div className="mb-4">
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00703a]">Etapa 02</div>
              <h2 className="mt-1 text-sm font-bold text-white">Como deseja reconstruir?</h2>
              <p className="mt-1 text-xs leading-5 text-neutral-500">Escolha o quanto a IA pode modificar a referência.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("faithful")}
                disabled={isGenerating}
                className={
                  "rounded-xl border p-3.5 text-left transition " +
                  (mode === "faithful"
                    ? "border-[#00703a]/70 bg-[#00703a]/[0.07] shadow-[inset_0_0_0_1px_rgba(0,112,58,0.08)]"
                    : "border-line-default bg-surface-card hover:border-line-strong")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={"flex h-9 w-9 items-center justify-center rounded-lg " + (mode === "faithful" ? "bg-[#00703a]/15 text-[#00703a]" : "bg-surface-overlay text-neutral-400")}>
                    <Eye className="h-4 w-4" />
                  </span>
                  {mode === "faithful" && <Check className="h-4 w-4 text-[#00703a]" />}
                </div>
                <div className="mt-3 text-xs font-bold text-white">Fiel à referência</div>
                <p className="mt-1 text-[10px] leading-4 text-neutral-500">
                  Reproduz cores, posições, proporções e elementos sem redesenhar.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode("custom")}
                disabled={isGenerating}
                className={
                  "rounded-xl border p-3.5 text-left transition " +
                  (mode === "custom"
                    ? "border-[#00703a]/70 bg-[#00703a]/[0.07] shadow-[inset_0_0_0_1px_rgba(0,112,58,0.08)]"
                    : "border-line-default bg-surface-card hover:border-line-strong")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={"flex h-9 w-9 items-center justify-center rounded-lg " + (mode === "custom" ? "bg-[#00703a]/15 text-[#00703a]" : "bg-surface-overlay text-neutral-400")}>
                    <WandSparkles className="h-4 w-4" />
                  </span>
                  {mode === "custom" && <Check className="h-4 w-4 text-[#00703a]" />}
                </div>
                <div className="mt-3 text-xs font-bold text-white">Personalizar</div>
                <p className="mt-1 text-[10px] leading-4 text-neutral-500">
                  Mantém a identidade visual e aplica as mudanças que você descrever.
                </p>
              </button>
            </div>

            {mode === "custom" && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-neutral-300">O que deseja modificar?</label>
                  <span className="text-[10px] text-neutral-600">{prompt.length}/3000</span>
                </div>
                <textarea
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={4}
                  maxLength={3000}
                  disabled={isGenerating}
                  placeholder="Ex.: mantenha o layout e adicione uma mulher robótica 3D animada à direita, com iluminação azul. Não altere o cabeçalho nem os cards..."
                  className="w-full resize-y rounded-xl border border-line-default bg-surface-card p-3.5 text-xs leading-5 text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-[#00703a]/60 focus:ring-2 focus:ring-[#00703a]/10"
                />
                <p className="mt-2 text-[10px] leading-4 text-neutral-600">
                  A IA deve preservar tudo que não estiver incluído no seu pedido.
                </p>
              </div>
            )}

            {mode === "faithful" && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line-default bg-surface-card p-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" />
                <p className="text-[10px] leading-5 text-neutral-500">
                  O modo fiel prioriza a reprodução visual. Nenhuma alteração será solicitada além do necessário para tornar a interface funcional.
                </p>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-line-default pt-4">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-neutral-300 flex items-center gap-2">
                  <span>{usage ? usage.remaining + " de 2 gerações restantes" : "2 gerações por período"}</span>
                </div>
                <div className="mt-1 text-[9px] text-neutral-600">
                  {usage ? formatUsageReset(usage.resetAt) : "Renovação após 24 horas"}
                </div>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-overlay">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#00703a] to-[#00703a] transition-all"
                style={{ width: quotaPercent + "%" }}
              />
            </div>
            {usageUnavailable && (
              <p className="mt-2 text-[10px] text-amber-300/80">
                Não foi possível consultar seu limite agora. Você ainda pode tentar gerar a interface.
              </p>
            )}

            <div className="mt-4 border-t border-line-default pt-4">
              <button
                type="button"
                onClick={() => void checkGroqConnection()}
                disabled={isCheckingGroq}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface-card px-4 py-2.5 text-[10px] font-bold text-neutral-200 transition hover:border-[#00703a]/50 hover:text-[#00703a] disabled:cursor-wait disabled:opacity-60"
              >
                {isCheckingGroq ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                {isCheckingGroq ? "Verificando conexão..." : "Verificar conexão com o Groq"}
              </button>
              {groqDiagnostic && (
                <p
                  role="status"
                  className={
                    "mt-2 rounded-lg border px-3 py-2 text-[10px] leading-5 " +
                    (groqDiagnostic.kind === "success"
                      ? "border-[#00703a]/20 bg-[#00703a]/[0.06] text-[#00703a]"
                      : groqDiagnostic.kind === "warning"
                        ? "border-amber-500/20 bg-amber-500/[0.06] text-amber-200"
                        : "border-red-500/20 bg-red-500/[0.06] text-red-200")
                  }
                >
                  {groqDiagnostic.message}
                </p>
              )}
              <p className="mt-2 text-center text-[9px] leading-4 text-neutral-600">
                Este teste não gera interface nem consome solicitações.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void runGeneration("generate")}
              disabled={!imageFile || isGenerating || (mode === "custom" && !prompt.trim())}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#00703a] px-4 py-3.5 text-xs font-black uppercase tracking-[0.08em] text-white shadow-[0_0_25px_rgba(0,112,58,0.13)] transition hover:bg-[#00703a] disabled:cursor-not-allowed disabled:opacity-35"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Construindo interface...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Gerar interface
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[9px] leading-4 text-neutral-600">
              Cada geração ou refinamento consome 1 solicitação.
            </p>
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          {error && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4 text-xs leading-5 text-amber-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{error}</span>
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-line-default bg-surface-card shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
            <div className="flex flex-col gap-3 border-b border-line-default px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#00703a]">Resultado</div>
                <h2 className="mt-1 text-sm font-bold text-white">Sua interface</h2>
              </div>
              {generatedCode && !isGenerating && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-lg border border-line-default bg-surface-card p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewSize("desktop")}
                      aria-label="Visualização desktop"
                      className={"rounded-md p-2 transition " + (previewSize === "desktop" ? "bg-surface-overlay text-[#00703a]" : "text-neutral-500 hover:text-white")}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSize("mobile")}
                      aria-label="Visualização mobile"
                      className={"rounded-md p-2 transition " + (previewSize === "mobile" ? "bg-surface-overlay text-[#00703a]" : "text-neutral-500 hover:text-white")}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {resultTab === "preview" && <button
                    type="button"
                    onClick={() => void togglePreviewFullscreen()}
                    aria-label={isPreviewFullscreen ? "Sair da tela cheia" : "Visualizar em tela cheia"}
                    title={isPreviewFullscreen ? "Sair da tela cheia" : "Visualizar em tela cheia"}
                    className="inline-flex items-center gap-2 rounded-lg border border-line-default bg-surface-card px-3 py-2 text-[10px] font-bold text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white"
                  >
                    {isPreviewFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                    {isPreviewFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                  </button>}
                  <button
                    type="button"
                    onClick={downloadProject}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#00703a]/30 bg-[#00703a]/10 px-3 py-2 text-[10px] font-bold text-[#00703a] transition hover:bg-[#00703a]/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar ZIP
                  </button>
                </div>
              )}
            </div>

            {isGenerating ? (
              <div className="flex min-h-[520px] flex-col items-center justify-center bg-surface-card px-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00703a]/20 bg-[#00703a]/10">
                  <Loader2 className="h-8 w-8 animate-spin text-[#00703a]" />
                </div>
                <h3 className="mt-5 text-base font-bold text-white">Dando forma à sua interface</h3>
                <p className="mt-2 max-w-sm text-xs leading-5 text-neutral-500">
                  A IA está analisando a composição e escrevendo HTML, CSS e JavaScript para reconstruir a referência.
                </p>
              </div>
            ) : generatedCode ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-default bg-surface-card px-4 py-3">
                  <div className="flex items-center gap-1 rounded-lg bg-surface-low p-1">
                    <button
                      type="button"
                      onClick={() => setResultTab("preview")}
                      className={"inline-flex items-center gap-2 rounded-md px-3 py-2 text-[10px] font-bold transition " + (resultTab === "preview" ? "bg-surface-overlay text-[#00703a]" : "text-neutral-500 hover:text-white")}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Prévia
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultTab("code")}
                      className={"inline-flex items-center gap-2 rounded-md px-3 py-2 text-[10px] font-bold transition " + (resultTab === "code" ? "bg-surface-overlay text-[#00703a]" : "text-neutral-500 hover:text-white")}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      Código
                    </button>
                  </div>
                  <div className="text-[9px] font-mono text-neutral-600">
                    {mode === "faithful" ? "RECONSTRUÇÃO FIEL" : "PERSONALIZADA"}
                  </div>
                </div>

                {resultTab === "preview" ? (
                  <div
                    ref={previewContainerRef}
                    className={"relative flex min-h-[520px] justify-center overflow-auto bg-surface-low p-3 sm:p-5 " +
                      (isPreviewFullscreen ? "h-screen w-screen items-stretch overflow-hidden p-0" : "")}
                    style={isPreviewFullscreen ? { height: "100vh", width: "100vw" } : undefined}
                  >
                    {isPreviewFullscreen && (
                      <button
                        type="button"
                        onClick={() => void togglePreviewFullscreen()}
                        aria-label="Sair da tela cheia"
                        className="absolute right-4 top-4 z-10 rounded-lg border border-neutral-300/30 bg-black/70 p-2 text-white hover:bg-black"
                      >
                        <Minimize className="h-4 w-4" />
                      </button>
                    )}
                    <iframe
                      title="Prévia da interface gerada"
                      srcDoc={previewDocument}
                      sandbox="allow-scripts"
                      referrerPolicy="no-referrer"
                      style={{
                        width: isPreviewFullscreen ? "100%" : previewSize === "mobile" ? "390px" : "100%",
                        height: isPreviewFullscreen ? "100%" : undefined,
                        minHeight: isPreviewFullscreen ? 0 : undefined,
                      }}
                      className={"max-w-full rounded-lg border border-line-default bg-white shadow-2xl " +
                        (isPreviewFullscreen ? "h-full max-w-none flex-1 rounded-none" : "min-h-[500px]")}
                    />
                  </div>
                ) : (
                  <div className="min-w-0 bg-surface-card">
                    <div className="flex items-center justify-between border-b border-line-subtle px-3 pt-3">
                      <div className="flex gap-1">
                        {(["html", "css", "js"] as CodeTab[]).map((tab) => (
                          <button
                            type="button"
                            key={tab}
                            onClick={() => {
                              setCodeTab(tab);
                              setCopied(false);
                            }}
                            className={"rounded-t-lg border-b-2 px-4 py-2 text-[10px] font-bold uppercase tracking-wider transition " + (codeTab === tab ? "border-[#00703a] bg-surface-raised text-[#00703a]" : "border-transparent text-neutral-500 hover:text-white")}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={copyCurrentCode}
                        className="mb-1 inline-flex items-center gap-2 rounded-lg border border-line-default px-3 py-2 text-[10px] font-semibold text-neutral-300 transition hover:border-[#00703a]/40 hover:text-white"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-[#00703a]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <pre className="max-h-[560px] min-h-[450px] overflow-auto p-4 text-left text-[11px] leading-6 text-[#00703a]">
                      <code>{currentCode || "// Nenhum JavaScript adicional foi necessário."}</code>
                    </pre>
                  </div>
                )}
              </>
            ) : (
              <div className="flex min-h-[520px] flex-col items-center justify-center bg-surface-card px-6 text-center">
                <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-[26px] border border-[#00703a]/15 bg-[#00703a]/[0.06]">
                  <Eye className="h-9 w-9 text-[#00703a]/80" />
                  <div className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-line-default bg-surface-raised text-[#00703a]">
                    <Code2 className="h-3.5 w-3.5" />
                  </div>
                </div>
                <h3 className="text-base font-bold text-white">O espaço da sua criação</h3>
                <p className="mt-2 max-w-sm text-xs leading-6 text-neutral-500">
                  Quando você gerar a interface, a prévia aparecerá aqui. Depois, você poderá alternar entre o resultado visual e os arquivos de código.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[9px] font-mono text-neutral-600">
                  <span className="rounded-md border border-line-default bg-surface-card px-2.5 py-1.5">HTML</span>
                  <span className="rounded-md border border-line-default bg-surface-card px-2.5 py-1.5">CSS</span>
                  <span className="rounded-md border border-line-default bg-surface-card px-2.5 py-1.5">JAVASCRIPT</span>
                </div>
              </div>
            )}
          </section>

          {generatedCode && !isGenerating && (
            <>
              <section className="rounded-2xl border border-line-default bg-surface-card p-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00703a]/20 bg-[#00703a]/10 text-[#00703a]">
                    <Check className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">Interface gerada</div>
                    <p className="mt-1 text-xs leading-5 text-neutral-400">{generatedCode.summary}</p>
                  </div>
                </div>
                {generatedCode.assetNotes.length > 0 && (
                  <div className="mt-4 border-t border-line-default pt-3">
                    <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-neutral-300">
                      <FileCode2 className="h-3.5 w-3.5 text-[#00703a]" />
                      Recursos e observações
                    </div>
                    <ul className="space-y-1.5">
                      {generatedCode.assetNotes.map((note, index) => (
                        <li key={index} className="text-[10px] leading-5 text-neutral-500">• {note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-line-default bg-surface-card p-5">
                <div className="mb-3 flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-[#00703a]" />
                  <h3 className="text-xs font-bold text-white">Refinar esta versão</h3>
                </div>
                <textarea
                  value={refinement}
                  onChange={(event) => setRefinement(event.target.value)}
                  rows={3}
                  maxLength={3000}
                  disabled={isGenerating || quotaRemaining <= 0}
                  placeholder="Ex.: aumente o espaço entre os cards, deixe a animação mais suave e mantenha as cores exatamente como estão..."
                  className="w-full resize-y rounded-xl border border-line-default bg-surface-card p-3.5 text-xs leading-5 text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-[#00703a]/60"
                />
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[10px] leading-4 text-neutral-600">
                    A imagem original será enviada novamente para preservar a referência.
                  </span>
                  <button
                    type="button"
                    onClick={() => void runGeneration("refine")}
                    disabled={!refinement.trim() || isGenerating || quotaRemaining <= 0}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#00703a]/30 bg-[#00703a]/10 px-4 py-3 text-[10px] font-bold text-[#00703a] transition hover:bg-[#00703a]/20 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Aplicar ajustes
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-line-default bg-surface-card p-4 text-[11px] leading-5 text-neutral-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" />
        <p>
          Sua imagem é enviada para processamento e usada para gerar a interface. Evite enviar capturas com senhas, tokens ou dados pessoais.
        </p>
      </div>
    </div>
  );
};
