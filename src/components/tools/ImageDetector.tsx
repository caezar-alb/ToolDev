import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  FlaskConical,
  Download,
  FileSearch,
  HelpCircle,
  Image as ImageIcon,
  RefreshCw,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import {
  createImageDiagnosticVariants,
  detectAiImage,
  type ImageDetectorProgress,
  type ImageDetectorResult,
} from "../../utils/aiImageDetection.ts";

const MAX_FILE_BYTES = 12 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface ImageDiagnosticRow {
  label: string;
  result: ImageDetectorResult | null;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function getResultCopy(result: ImageDetectorResult): {
  title: string;
  description: string;
  tone: string;
  icon: React.ReactNode;
} {
  if (result.classification === "ai") {
    return {
      title: "Indícios compatíveis com imagem gerada por IA",
      description: "O classificador encontrou sinais que se aproximam das imagens artificiais presentes em seu treinamento. Isso não comprova a origem.",
      tone: "border-amber-500/30 bg-amber-500/[0.07]",
      icon: <ShieldAlert className="h-6 w-6 text-amber-400" />,
    };
  }
  if (result.classification === "real") {
    return {
      title: "Indícios mais compatíveis com imagem real",
      description: "O classificador favoreceu a classe de imagens reais. Isso não comprova que a imagem seja uma fotografia autêntica.",
      tone: "border-emerald-500/30 bg-emerald-500/[0.07]",
      icon: <ShieldCheck className="h-6 w-6 text-emerald-400" />,
    };
  }
  return {
    title: "Resultado inconclusivo",
    description: "As pontuações ficaram próximas demais para uma indicação segura. Não force uma conclusão a partir desta análise.",
    tone: "border-neutral-700 bg-neutral-900/70",
    icon: <HelpCircle className="h-6 w-6 text-neutral-300" />,
  };
}

export const ImageDetector: React.FC = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState<ImageDetectorProgress>({ stage: "", percent: 0 });
  const [result, setResult] = useState<ImageDetectorResult | null>(null);
  const [diagnosticRows, setDiagnosticRows] = useState<ImageDiagnosticRow[]>([]);
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (nextFile?: File) => {
    if (!nextFile) return;
    setResult(null);
    setDiagnosticRows([]);
    setCopyMessage("");
    setError(null);
    setProgress({ stage: "", percent: 0 });

    const extensionIsSupported = /\.(jpe?g|png|webp)$/i.test(nextFile.name);
    if (!ACCEPTED_TYPES.includes(nextFile.type) && !extensionIsSupported) {
      setError("Formato não suportado. Selecione uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setError("A imagem ultrapassa o limite de 12 MB.");
      return;
    }
    if (!nextFile.size) {
      setError("O arquivo selecionado está vazio.");
      return;
    }

    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
  };

  const handleAnalyze = async () => {
    if (!file || isAnalyzing) return;
    setIsAnalyzing(true);
    setError(null);
    setResult(null);
    setProgress({ stage: "Iniciando análise local...", percent: 2 });

    try {
      const analysis = await detectAiImage(file, setProgress);
      setResult(analysis);
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "Não foi possível analisar esta imagem."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunDiagnostics = async () => {
    if (!file || !result || isDiagnosing) return;
    setIsDiagnosing(true);
    setDiagnosticRows([{ label: "Original", result }]);
    setCopyMessage("");
    setError(null);

    try {
      const variants = await createImageDiagnosticVariants(file);
      const rows: ImageDiagnosticRow[] = [{ label: "Original", result }];

      for (let index = 0; index < variants.length; index++) {
        const variant = variants[index];
        setProgress({
          stage: `Teste ${index + 1} de ${variants.length}: ${variant.label}`,
          percent: Math.round((index / variants.length) * 100),
        });

        try {
          const variantResult = await detectAiImage(variant.file, (status) => {
            const combinedPercent = Math.round(
              ((index + status.percent / 100) / variants.length) * 100
            );
            setProgress({
              stage: `${variant.label}: ${status.stage}`,
              percent: Math.min(99, combinedPercent),
            });
          });
          rows.push({ label: variant.label, result: variantResult });
        } catch (variantError) {
          rows.push({
            label: variant.label,
            result: null,
            error:
              variantError instanceof Error
                ? variantError.message
                : "Falha ao testar esta versão.",
          });
        }
        setDiagnosticRows([...rows]);
      }

      setProgress({ stage: "Diagnóstico concluído.", percent: 100 });
    } catch (diagnosticError) {
      setError(
        diagnosticError instanceof Error
          ? diagnosticError.message
          : "Não foi possível executar o diagnóstico."
      );
    } finally {
      setIsDiagnosing(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    if (!result || !diagnosticRows.length) return;
    const lines = [
      "ForgeDev — Diagnóstico de estabilidade do detector",
      "Arquivo: " + (file?.name ?? "imagem"),
      "Nota: as variações medem sensibilidade a transformações; não comprovam autenticidade nem precisão.",
      "",
      "Versão | IA | Real | Resultado",
      ...diagnosticRows.map((row) => {
        if (!row.result) return row.label + " | — | — | Falha: " + (row.error ?? "desconhecida");
        const classification =
          row.result.classification === "ai"
            ? "Indícios de IA"
            : row.result.classification === "real"
              ? "Indícios de imagem real"
              : "Inconclusivo";
        return `${row.label} | ${row.result.aiScore}/100 | ${row.result.realScore}/100 | ${classification}`;
      }),
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopyMessage("Resultados copiados. Cole o texto aqui na conversa.");
    } catch {
      setError("Não foi possível copiar automaticamente. Tente usar o relatório baixado.");
    }
  };

  const handleReset = () => {
    setFile(null);
    setPreviewUrl(null);
    setResult(null);
    setDiagnosticRows([]);
    setCopyMessage("");
    setError(null);
    setProgress({ stage: "", percent: 0 });
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleDownloadReport = () => {
    if (!file || !result) return;
    const classification =
      result.classification === "ai"
        ? "Indícios compatíveis com imagem gerada por IA"
        : result.classification === "real"
          ? "Indícios mais compatíveis com imagem real"
          : "Inconclusivo";
    const lines = [
      "ForgeDev — Relatório de análise de imagem",
      "Data: " + new Date().toLocaleString("pt-BR"),
      "Arquivo: " + file.name,
      "Tamanho: " + formatBytes(file.size),
      "Dimensões: " + result.width + " × " + result.height + " px",
      "",
      "Resultado: " + classification,
      "Pontuação do modelo — IA: " + result.aiScore + "/100",
      "Pontuação do modelo — real: " + result.realScore + "/100",
      "Modelo: " + result.modelName,
      "Revisão: " + result.modelRevision,
      "",
      "Marcadores de software em metadados: " +
        (result.softwareMarkers.length ? result.softwareMarkers.join(", ") : "Nenhum encontrado"),
      "Marcador C2PA/JUMBF: " + (result.c2paMarkerFound ? "Encontrado (não validado criptograficamente)" : "Não encontrado"),
      "",
      "Limitações: o modelo é experimental e pode errar. As pontuações não são probabilidades calibradas. Metadados podem ser removidos ou alterados. Ausência de marcadores não comprova autenticidade.",
      "Privacidade: a imagem foi analisada no navegador e não foi enviada ao ForgeDev.",
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "forgedev-relatorio-imagem.txt";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const resultCopy = result ? getResultCopy(result) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <div className="border-b border-neutral-800/70 pb-5">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#00e676]">
          <ScanEye className="h-4 w-4" />
          <span>Análise forense de imagens</span>
          <span className="rounded-full border border-neutral-700 bg-neutral-900 px-2 py-0.5 text-[9px] tracking-wider text-neutral-300">
            BETA
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Verificador de imagens geradas por IA
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-neutral-400">
          Combine um classificador visual local com sinais encontrados nos metadados. A análise é experimental e não substitui a verificação da origem da imagem.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          {!file ? (
            <div
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                handleFile(event.dataTransfer.files?.[0]);
              }}
              className={
                "flex min-h-[310px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all " +
                (isDragging
                  ? "border-[#00e676] bg-[#00e676]/[0.07]"
                  : "border-neutral-700 bg-neutral-900/40 hover:border-neutral-500 hover:bg-neutral-900/70")
              }
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  handleFile(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00e676]/20 bg-[#00e676]/10 text-[#00e676]">
                <UploadCloud className="h-7 w-7" />
              </div>
              <h2 className="text-base font-semibold text-white">Envie uma imagem para analisar</h2>
              <p className="mt-1 max-w-sm text-xs leading-5 text-neutral-500">
                Arraste o arquivo até aqui ou clique para selecionar. Formatos JPG, PNG e WebP.
              </p>
              <span className="mt-4 rounded-lg border border-neutral-700 bg-neutral-800/70 px-3 py-1.5 text-[11px] font-semibold text-neutral-200">
                Selecionar imagem
              </span>
              <span className="mt-3 text-[10px] text-neutral-600">Máximo de 12 MB</span>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/50">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <ImageIcon className="h-4 w-4 shrink-0 text-[#00e676]" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{file.name}</p>
                    <p className="text-[10px] text-neutral-500">{formatBytes(file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isAnalyzing}
                  className="rounded-lg border border-neutral-700 px-3 py-1.5 text-[11px] font-medium text-neutral-300 transition-colors hover:border-neutral-500 hover:text-white disabled:opacity-50"
                >
                  Trocar imagem
                </button>
              </div>
              <div className="flex min-h-[260px] items-center justify-center bg-[#0b0b0b] p-4">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Pré-visualização da imagem selecionada"
                    className="max-h-[440px] max-w-full rounded-lg object-contain"
                  />
                )}
              </div>
              <div className="border-t border-neutral-800 p-4">
                {!result && (
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3 text-sm font-bold text-[#07110b] transition-colors hover:bg-[#18f58a] disabled:cursor-wait disabled:opacity-60"
                  >
                    {isAnalyzing ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanEye className="h-4 w-4" />
                    )}
                    {isAnalyzing ? "Analisando imagem..." : "Analisar imagem"}
                  </button>
                )}
                {isAnalyzing && (
                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between gap-3 text-[11px]">
                      <span className="text-neutral-400">{progress.stage}</span>
                      <span className="font-mono text-[#00e676]">{progress.percent}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className="h-full rounded-full bg-[#00e676] transition-all duration-300"
                        style={{ width: progress.percent + "%" }}
                      />
                    </div>
                    <p className="text-[10px] text-neutral-600">
                      Na primeira utilização, o navegador baixa o modelo. Ele poderá ser reutilizado em análises seguintes.
                    </p>
                  </div>
                )}
                {result && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadReport}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:border-neutral-500"
                    >
                      <Download className="h-4 w-4" />
                      Baixar relatório
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-neutral-700 px-3 py-2.5 text-xs font-semibold text-neutral-300 transition-colors hover:text-white"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Nova análise
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/[0.07] p-4 text-xs leading-5 text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && resultCopy && (
            <section className={"rounded-2xl border p-5 sm:p-6 " + resultCopy.tone}>
              <div className="flex items-start gap-3">
                <div className="mt-0.5">{resultCopy.icon}</div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                    Resultado do classificador
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">{resultCopy.title}</h2>
                  <p className="mt-2 text-xs leading-5 text-neutral-400">{resultCopy.description}</p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-neutral-800/80 bg-black/20 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-neutral-300">Pontuação para IA</span>
                    <strong className="font-mono text-lg text-amber-300">{result.aiScore}/100</strong>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-800">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: result.aiScore + "%" }} />
                  </div>
                </div>
                <div className="rounded-xl border border-neutral-800/80 bg-black/20 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-neutral-300">Pontuação para real</span>
                    <strong className="font-mono text-lg text-emerald-300">{result.realScore}/100</strong>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-800">
                    <div className="h-full rounded-full bg-emerald-400" style={{ width: result.realScore + "%" }} />
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[10px] leading-5 text-neutral-500">
                São pontuações internas do modelo, não probabilidades calibradas nem uma prova de autenticidade.
              </p>
            </section>
          )}

          {result && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl border border-[#00e676]/20 bg-[#00e676]/10 p-2 text-[#00e676]">
                    <FlaskConical className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white">Diagnóstico de estabilidade</h2>
                    <p className="mt-1 max-w-xl text-[11px] leading-5 text-neutral-400">
                      Testa cópias com compressão, brilho, contraste e redimensionamento. Tudo acontece neste navegador; a imagem não é enviada.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRunDiagnostics}
                  disabled={isDiagnosing}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00e676] px-3 py-2 text-xs font-bold text-[#07110b] transition-colors hover:bg-[#18f58a] disabled:cursor-wait disabled:opacity-60"
                >
                  {isDiagnosing ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <FlaskConical className="h-4 w-4" />
                  )}
                  {isDiagnosing ? "Testando versões..." : "Executar diagnóstico"}
                </button>
              </div>

              {isDiagnosing && (
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between gap-3 text-[10px]">
                    <span className="text-neutral-400">{progress.stage}</span>
                    <span className="font-mono text-[#00e676]">{progress.percent}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-800">
                    <div
                      className="h-full rounded-full bg-[#00e676] transition-all duration-300"
                      style={{ width: progress.percent + "%" }}
                    />
                  </div>
                </div>
              )}

              {diagnosticRows.length > 0 && (
                <div className="mt-5">
                  <div className="overflow-x-auto rounded-xl border border-neutral-800">
                    <table className="w-full min-w-[490px] text-left text-[11px]">
                      <thead className="bg-neutral-900 text-neutral-500">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Versão testada</th>
                          <th className="px-3 py-2.5 font-semibold">IA</th>
                          <th className="px-3 py-2.5 font-semibold">Real</th>
                          <th className="px-3 py-2.5 font-semibold">Indicação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diagnosticRows.map((row) => (
                          <tr key={row.label} className="border-t border-neutral-800">
                            <td className="px-3 py-2.5 text-neutral-200">{row.label}</td>
                            <td className="px-3 py-2.5 font-mono text-amber-200">
                              {row.result ? row.result.aiScore + "/100" : "—"}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-emerald-200">
                              {row.result ? row.result.realScore + "/100" : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-neutral-300">
                              {row.result
                                ? row.result.classification === "ai"
                                  ? "Indícios de IA"
                                  : row.result.classification === "real"
                                    ? "Indícios de imagem real"
                                    : "Inconclusivo"
                                : row.error ?? "Falha"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopyDiagnostics}
                      className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:border-neutral-500"
                    >
                      <ClipboardCopy className="h-4 w-4" />
                      Copiar resultados
                    </button>
                    {copyMessage && <span className="text-[10px] text-emerald-300">{copyMessage}</span>}
                  </div>
                </div>
              )}

              <p className="mt-4 text-[10px] leading-5 text-neutral-500">
                Importante: este teste mede quanto a pontuação muda após pequenas alterações. Se ela oscilar bastante, o detector é sensível e instável. Mesmo que permaneça igual, isso não prova que a classificação esteja correta.
              </p>
            </section>
          )}
        </div>

        <aside className="space-y-3">
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#00e676]" />
              <h3 className="text-xs font-bold text-white">Como funciona</h3>
            </div>
            <p className="text-[11px] leading-5 text-neutral-400">
              Um modelo ONNX pré-treinado compara padrões visuais com exemplos reais e sintéticos. A análise roda no próprio navegador, via CPU/WASM.
            </p>
          </div>

          {result && (
            <>
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <FileSearch className="h-4 w-4 text-[#00e676]" />
                  <h3 className="text-xs font-bold text-white">Metadados e procedência</h3>
                </div>
                <div className="space-y-3 text-[11px]">
                  <div>
                    <p className="text-neutral-500">Ferramentas reconhecidas</p>
                    {result.softwareMarkers.length ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {result.softwareMarkers.map((marker) => (
                          <span key={marker} className="rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                            {marker}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-neutral-300">Nenhum marcador conhecido encontrado.</p>
                    )}
                  </div>
                  <div className="border-t border-neutral-800 pt-3">
                    <p className="text-neutral-500">Marcador C2PA / JUMBF</p>
                    <p className="mt-1 text-neutral-300">
                      {result.c2paMarkerFound ? "Encontrado — assinatura não validada." : "Não encontrado nos metadados examinados."}
                    </p>
                  </div>
                  <div className="border-t border-neutral-800 pt-3">
                    <p className="text-neutral-500">Dimensões originais</p>
                    <p className="mt-1 text-neutral-300">{result.width} × {result.height} px</p>
                  </div>
                </div>
              </div>

              {result.smallImageWarning && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-[10px] leading-5 text-amber-100/80">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  A imagem original tem menos de 224 px em uma das dimensões. O resultado pode ser menos confiável.
                </div>
              )}
            </>
          )}

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-4">
            <div className="mb-2 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#00e676]" />
              <h3 className="text-xs font-bold text-white">Privacidade</h3>
            </div>
            <p className="text-[11px] leading-5 text-neutral-400">
              A imagem escolhida permanece neste navegador. O ForgeDev não envia nem armazena o arquivo. Somente o modelo público é baixado do Hugging Face na primeira análise.
            </p>
          </div>

          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
            <div className="mb-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-300" />
              <h3 className="text-xs font-bold text-amber-100">Limitações do beta</h3>
            </div>
            <p className="text-[10px] leading-5 text-neutral-400">
              O modelo foi treinado com geradores mais antigos e pode falhar com ferramentas recentes, edições ou compressão. A ausência de metadados ou marcadores não prova que uma imagem seja real. Não use o resultado como única evidência em decisões importantes.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
