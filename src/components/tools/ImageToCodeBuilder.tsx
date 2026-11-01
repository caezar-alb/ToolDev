import React, { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";

type GeneratedCode = {
  summary: string;
  html: string;
  css: string;
  js: string;
  assetNotes: string[];
};

type WebSource = {
  title: string;
  url: string;
};

type ApiResponse = {
  code?: GeneratedCode;
  sources?: WebSource[];
  error?: string;
  model?: string;
  searchedWeb?: boolean;
};

type CodeTab = "html" | "css" | "js";
type ResultTab = "preview" | "code";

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
    "</script></body></html>"
  );
}

function buildExportHtml(code: GeneratedCode): string {
  return (
    "<!doctype html>\n<html lang=\"pt-BR\">\n<head>\n" +
    "  <meta charset=\"UTF-8\">\n" +
    "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n" +
    "  <title>Interface gerada pelo ForgeDev</title>\n" +
    "  <link rel=\"stylesheet\" href=\"style.css\">\n" +
    "</head>\n<body>\n" +
    code.html +
    "\n  <script src=\"script.js\" defer></script>\n</body>\n</html>"
  );
}

export const ImageToCodeBuilder: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<GeneratedCode | null>(null);
  const [sources, setSources] = useState<WebSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>("preview");
  const [codeTab, setCodeTab] = useState<CodeTab>("html");
  const [refinement, setRefinement] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const acceptFile = (file?: File) => {
    if (!file) return;
    setError(null);

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Use uma imagem PNG, JPG ou WebP.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError("A imagem ultrapassa 6 MB. Reduza o tamanho e tente novamente.");
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setGeneratedCode(null);
    setSources([]);
    setRefinement("");
  };

  const runGeneration = async (action: "generate" | "refine") => {
    if (!imageFile) {
      setError("Envie uma captura de tela ou imagem de referência primeiro.");
      return;
    }
    if (action === "refine" && !generatedCode) return;

    setIsGenerating(true);
    setError(null);

    try {
      const image = await readFileAsDataUrl(imageFile);
      const response = await fetch("/api/ui-builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          image,
          prompt: action === "refine" ? refinement : prompt,
          webSearch,
          code: action === "refine" ? generatedCode : undefined,
        }),
      });

      const data = (await response.json()) as ApiResponse;
      if (!response.ok || !data.code) {
        throw new Error(data.error || "Não foi possível gerar o código.");
      }

      setGeneratedCode(data.code);
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setResultTab("preview");
      setRefinement("");
    } catch (generationError) {
      setError(
        generationError instanceof Error
          ? generationError.message
          : "Falha ao gerar a interface. Tente novamente."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const currentCode = generatedCode ? generatedCode[codeTab] : "";
  const previewDocument = generatedCode ? buildPreviewDocument(generatedCode) : "";

  const copyCurrentCode = async () => {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Não foi possível copiar automaticamente. Selecione o código e copie manualmente.");
    }
  };

  const downloadProject = async () => {
    if (!generatedCode) return;

    const zip = new JSZip();
    zip.file("index.html", buildExportHtml(generatedCode));
    zip.file("style.css", generatedCode.css);
    zip.file("script.js", generatedCode.js || "// Nenhum JavaScript adicional foi necessário.\n");

    const sourceLines = sources.length
      ? sources.map((source) => "- " + source.title + ": " + source.url).join("\n")
      : "- Nenhuma fonte externa foi retornada nesta geração.";

    const assetLines = generatedCode.assetNotes.length
      ? generatedCode.assetNotes.map((note) => "- " + note).join("\n")
      : "- Nenhum recurso externo adicional foi indicado.";

    zip.file(
      "README.txt",
      "PROJETO GERADO PELO FORGEDEV\n\n" +
        generatedCode.summary +
        "\n\nCOMO EXECUTAR\n1. Extraia todos os arquivos na mesma pasta.\n2. Abra index.html no navegador.\n3. Para recursos que dependem de servidor local, execute a pasta com um servidor estático.\n\nRECURSOS E OBSERVAÇÕES\n" +
        assetLines +
        "\n\nFONTES CONSULTADAS\n" +
        sourceLines +
        "\n\nConfira as licenças e os requisitos de atribuição dos recursos externos antes de publicar o projeto."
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
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <section className="relative overflow-hidden rounded-3xl border border-[#26352d] bg-gradient-to-br from-[#14251c] via-[#151a18] to-[#171717] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full bg-[#00e676]/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#75ffb2]">
              <Sparkles className="h-3.5 w-3.5" />
              Gemini Vision + Google Search
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              UI <span className="text-[#00e676]">to Code</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
              Transforme uma captura de tela em uma interface funcional. A IA analisa o visual,
              procura referências quando solicitado e monta HTML, CSS e JavaScript.
            </p>
          </div>
          <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#00e676]/20 bg-black/20 sm:flex">
            <WandSparkles className="h-10 w-10 text-[#00e676]" />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#292929] bg-[#181818] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">1. Imagem de referência</h2>
              <span className="text-[10px] font-mono text-neutral-500">PNG / JPG / WEBP</span>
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
                <div className="relative overflow-hidden rounded-xl border border-[#353535] bg-[#101010]">
                  <img
                    src={imagePreview}
                    alt="Imagem enviada como referência"
                    className="max-h-64 w-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(null);
                      setGeneratedCode(null);
                      setSources([]);
                    }}
                    className="absolute right-2 top-2 rounded-lg border border-white/10 bg-black/75 p-2 text-white transition hover:bg-red-500/80"
                    aria-label="Remover imagem"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-400">
                  <span className="truncate">{imageFile?.name}</span>
                  <span className="shrink-0">{((imageFile?.size || 0) / 1024 / 1024).toFixed(1)} MB</span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border border-[#353535] bg-[#202020] px-3 py-2.5 text-xs font-semibold text-neutral-300 transition hover:border-[#00e676]/50 hover:text-white"
                >
                  Trocar imagem
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  acceptFile(event.dataTransfer.files?.[0]);
                }}
                className="flex min-h-56 w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#3d4b43] bg-[#111613] px-5 text-center transition hover:border-[#00e676]/70 hover:bg-[#142019]"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#00e676]/10 text-[#00e676]">
                  <ImagePlus className="h-6 w-6" />
                </div>
                <span className="text-sm font-bold text-neutral-200">Enviar imagem ou arrastar aqui</span>
                <span className="mt-2 text-xs text-neutral-500">Captura de tela, mockup ou referência visual</span>
                <span className="mt-3 text-[10px] font-mono text-neutral-600">MÁXIMO: 6 MB</span>
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[#292929] bg-[#181818] p-5">
            <h2 className="mb-3 text-sm font-bold text-white">2. Descreva o resultado</h2>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Ex.: mantenha o layout, mas adicione uma mulher robótica 3D animada à direita, com iluminação azul e movimentos suaves. Procure um modelo ou animação que possa ser usado no projeto."
              rows={5}
              maxLength={5000}
              disabled={isGenerating}
              className="w-full resize-y rounded-xl border border-[#333] bg-[#111] p-3 text-sm leading-6 text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-[#00e676]/60 focus:ring-2 focus:ring-[#00e676]/10"
            />
            <div className="mt-2 flex justify-end text-[10px] text-neutral-600">
              {prompt.length}/5000
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[#2f3c33] bg-[#111713] p-3">
              <input
                type="checkbox"
                checked={webSearch}
                onChange={(event) => setWebSearch(event.target.checked)}
                disabled={isGenerating}
                className="mt-0.5 h-4 w-4 accent-[#00e676]"
              />
              <span>
                <span className="flex items-center gap-2 text-xs font-bold text-neutral-200">
                  <Search className="h-3.5 w-3.5 text-[#00e676]" />
                  Pesquisar recursos na internet
                </span>
                <span className="mt-1 block text-[11px] leading-5 text-neutral-500">
                  Busca imagens, animações e referências externas. Pode consumir a cota de pesquisa do Google.
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={() => runGeneration("generate")}
              disabled={!imageFile || isGenerating}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3.5 text-sm font-black text-[#07130b] shadow-[0_0_24px_rgba(0,230,118,0.12)] transition hover:bg-[#46f99a] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isGenerating ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Analisando e construindo...</>
              ) : (
                <><WandSparkles className="h-4 w-4" /> Gerar interface</>
              )}
            </button>
            <p className="mt-3 text-center text-[10px] leading-5 text-neutral-600">
              Gemini 3.8 Flash · imagem processada no backend · chave protegida
            </p>
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          {error && (
            <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!generatedCode && !isGenerating && (
            <div className="flex min-h-[490px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#303030] bg-[#151515] px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00e676]/20 bg-[#00e676]/10">
                <Eye className="h-8 w-8 text-[#00e676]" />
              </div>
              <h2 className="text-lg font-bold text-white">Sua prévia aparecerá aqui</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">
                Envie uma imagem e gere uma versão funcional. Depois, ajuste o resultado conversando com a IA ou baixe os arquivos.
              </p>
            </div>
          )}

          {isGenerating && (
            <div className="flex min-h-[490px] flex-col items-center justify-center rounded-2xl border border-[#263b2d] bg-[#151a17] px-6 text-center">
              <Loader2 className="h-12 w-12 animate-spin text-[#00e676]" />
              <h2 className="mt-5 text-lg font-bold text-white">Construindo sua interface</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">
                A IA está analisando a composição, criando os arquivos e verificando referências visuais.
              </p>
            </div>
          )}

          {generatedCode && !isGenerating && (
            <>
              <div className="rounded-2xl border border-[#292929] bg-[#181818] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00e676]">
                      <Check className="h-4 w-4" /> Interface gerada
                    </div>
                    <p className="mt-2 text-sm leading-6 text-neutral-300">{generatedCode.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={downloadProject}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#00e676]/30 bg-[#00e676]/10 px-4 py-2.5 text-xs font-bold text-[#75ffb2] transition hover:bg-[#00e676]/20"
                  >
                    <Download className="h-4 w-4" /> Baixar ZIP
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#292929] bg-[#181818]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a2a2a] px-4 py-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#111] p-1">
                    <button
                      type="button"
                      onClick={() => setResultTab("preview")}
                      className={"inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-bold transition " + (resultTab === "preview" ? "bg-[#252525] text-[#00e676]" : "text-neutral-500 hover:text-white")}
                    >
                      <Eye className="h-3.5 w-3.5" /> Prévia
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultTab("code")}
                      className={"inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-bold transition " + (resultTab === "code" ? "bg-[#252525] text-[#00e676]" : "text-neutral-500 hover:text-white")}
                    >
                      <Code2 className="h-3.5 w-3.5" /> Código
                    </button>
                  </div>
                  {resultTab === "preview" ? (
                    <span className="text-[10px] font-mono text-neutral-600">IFRAME SANDBOX</span>
                  ) : (
                    <button
                      type="button"
                      onClick={copyCurrentCode}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#333] px-3 py-2 text-xs font-semibold text-neutral-300 transition hover:border-[#00e676]/40 hover:text-white"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[#00e676]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copiado" : "Copiar código"}
                    </button>
                  )}
                </div>

                {resultTab === "preview" ? (
                  <iframe
                    title="Prévia da interface gerada"
                    srcDoc={previewDocument}
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    className="h-[620px] w-full bg-white"
                  />
                ) : (
                  <div className="min-w-0">
                    <div className="flex gap-1 border-b border-[#292929] px-3 pt-3">
                      {(["html", "css", "js"] as CodeTab[]).map((tab) => (
                        <button
                          type="button"
                          key={tab}
                          onClick={() => {
                            setCodeTab(tab);
                            setCopied(false);
                          }}
                          className={"rounded-t-lg border-b-2 px-4 py-2 text-xs font-bold uppercase " + (codeTab === tab ? "border-[#00e676] bg-[#202020] text-[#00e676]" : "border-transparent text-neutral-500 hover:text-white")}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                    <pre className="max-h-[620px] overflow-auto p-4 text-left text-xs leading-6 text-[#d4e9dc]">
                      <code>{currentCode || "// Nenhum JavaScript adicional foi necessário."}</code>
                    </pre>
                  </div>
                )}
              </div>

              {(generatedCode.assetNotes.length > 0 || sources.length > 0) && (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {generatedCode.assetNotes.length > 0 && (
                    <div className="rounded-2xl border border-[#292929] bg-[#181818] p-5">
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                        <FileCode2 className="h-4 w-4 text-[#00e676]" /> Recursos e observações
                      </h3>
                      <ul className="space-y-2">
                        {generatedCode.assetNotes.map((note, index) => (
                          <li key={index} className="text-xs leading-5 text-neutral-400">• {note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {sources.length > 0 && (
                    <div className="rounded-2xl border border-[#292929] bg-[#181818] p-5">
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
                        <Search className="h-4 w-4 text-[#00e676]" /> Referências encontradas
                      </h3>
                      <ul className="space-y-2">
                        {sources.map((source) => (
                          <li key={source.url} className="flex items-start gap-2 text-xs">
                            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00e676]" />
                            <a href={source.url} target="_blank" rel="noreferrer" className="break-all text-neutral-400 transition hover:text-[#75ffb2]">
                              {source.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[#292929] bg-[#181818] p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                  <RefreshCw className="h-4 w-4 text-[#00e676]" /> Refinar o resultado
                </h3>
                <textarea
                  value={refinement}
                  onChange={(event) => setRefinement(event.target.value)}
                  rows={3}
                  maxLength={5000}
                  placeholder="Ex.: aumente o personagem, deixe a animação mais suave, aproxime as cores da referência e melhore a versão mobile..."
                  disabled={isGenerating}
                  className="w-full resize-y rounded-xl border border-[#333] bg-[#111] p-3 text-sm leading-6 text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-[#00e676]/60"
                />
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[10px] text-neutral-600">A imagem original será enviada novamente para manter a referência.</span>
                  <button
                    type="button"
                    onClick={() => runGeneration("refine")}
                    disabled={isGenerating}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#252525] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#303830] disabled:opacity-50"
                  >
                    {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-[#00e676]" />}
                    Aplicar ajustes
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-[#303030] bg-[#151515] p-4 text-[11px] leading-5 text-neutral-500">
        <Upload className="mt-0.5 h-4 w-4 shrink-0 text-[#00e676]" />
        <p>
          A prévia roda em um iframe isolado. Recursos externos podem depender de conexão com a internet,
          disponibilidade do servidor de origem e licença do criador. Antes de publicar, confira as condições
          de uso e atribuição de cada imagem, modelo ou animação.
        </p>
      </div>
    </div>
  );
};
