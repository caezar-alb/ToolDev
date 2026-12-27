import React, { useEffect, useRef, useState } from "react";
import { removeBackground as removeBgLocal } from "@bg0/browser";
import { Download, ImagePlus, LoaderCircle, ShieldCheck, Sparkles, X } from "lucide-react";

const MAX_FILE_SIZE = 40 * 1024 * 1024;

export const BackgroundRemover: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const selectFile = (next?: File) => {
    if (!next) return;
    setError(""); setResultUrl((url) => { if (url) URL.revokeObjectURL(url); return null; });
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) { setError("Escolha uma imagem PNG, JPG ou WebP."); return; }
    if (next.size > MAX_FILE_SIZE) { setError("A imagem precisa ter até 40 MB."); return; }
    setFile(next);
    setSourceUrl((url) => { if (url) URL.revokeObjectURL(url); return URL.createObjectURL(next); });
  };

  const removeBackground = async () => {
    if (!file || busy) return;
    setBusy(true); setError(""); setStatus("Preparando o modelo local…");
    try {
      const result = await removeBgLocal(file, {
        quality: "quality",
        onProgress: ({ stage, progress }) => {
          if (stage === "downloading") setStatus(`Baixando modelo local: ${Math.round(progress * 100)}%`);
          else if (stage === "processing") setStatus("Removendo o fundo no dispositivo…");
          else if (stage === "finishing") setStatus("Ajustando as bordas…");
          else setStatus("Preparando imagem…");
        },
      });
      setResultUrl((url) => { if (url) URL.revokeObjectURL(url); return URL.createObjectURL(result.blob); });
      setStatus("Fundo removido localmente.");
    } catch (failure) {
      const code = typeof failure === "object" && failure !== null && "code" in failure ? String((failure as { code: unknown }).code) : "";
      const messages: Record<string, string> = {
        "model-load-failed": "Não foi possível carregar o modelo. Verifique a conexão e tente novamente.",
        "unsupported-image": "O formato da imagem não é compatível. Use PNG, JPG ou WebP.",
        "image-too-large": "A imagem ultrapassa o limite de 40 MB.",
        "decode-failed": "O navegador não conseguiu abrir esta imagem.",
        "out-of-memory": "O dispositivo ficou sem memória para processar a imagem. Tente uma imagem menor.",
        "inference-failed": "O modelo não conseguiu processar esta imagem neste navegador.",
      };
      setError(messages[code] || (failure instanceof Error ? failure.message : "Não foi possível remover o fundo."));
      setStatus("");
    } finally { setBusy(false); }
  };

  const download = () => {
    if (!resultUrl) return;
    const link = document.createElement("a");
    link.href = resultUrl; link.download = `${file?.name.replace(/\.[^.]+$/, "") || "imagem"}-sem-fundo.png`;
    link.click();
  };

  return <div className="mx-auto max-w-5xl space-y-6 pb-12 text-neutral-100">
    <section className="rounded-3xl border border-[#26372d] bg-gradient-to-br from-[#14251c] to-[#111] p-7 sm:p-9">
      <div className="flex items-center gap-3 text-[#00e676]"><Sparkles className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-[.16em]">Processamento local</span></div>
      <h1 className="mt-4 text-3xl font-black text-white sm:text-4xl">Removedor de fundo</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-400">Crie um PNG transparente com IA executada no seu navegador. Na primeira vez, o modelo é baixado e pode ser mantido em cache para as próximas imagens.</p>
    </section>
    <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5 sm:p-7">
      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" id="bg-remover-input" onChange={(event) => selectFile(event.target.files?.[0])} />
      {!sourceUrl ? <label htmlFor="bg-remover-input" className="flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#3b4c40] bg-[#111413] text-center hover:border-[#00e676]/60">
        <ImagePlus className="h-9 w-9 text-[#00e676]" /><span className="mt-4 text-sm font-bold text-white">Escolha uma imagem</span><span className="mt-2 text-xs text-neutral-500">PNG, JPG ou WebP · até 40 MB</span>
      </label> : <div className="grid gap-4 md:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-[#303833] bg-[#101311]">
          <div className="flex items-center justify-between border-b border-[#303833] px-3 py-2"><span className="text-xs font-bold">Original</span><button onClick={() => { setFile(null); setSourceUrl((url) => { if (url) URL.revokeObjectURL(url); return null; }); setResultUrl((url) => { if (url) URL.revokeObjectURL(url); return null; }); setStatus(""); }} aria-label="Remover imagem" className="text-neutral-500 hover:text-white"><X className="h-4 w-4" /></button></div>
          <img src={sourceUrl} alt="Imagem original" className="h-72 w-full object-contain" />
        </div>
        <div className="overflow-hidden rounded-xl border border-[#303833] bg-[#101311]">
          <div className="border-b border-[#303833] px-3 py-2 text-xs font-bold">Resultado transparente</div>
          {resultUrl ? <img src={resultUrl} alt="Imagem sem fundo" className="h-72 w-full object-contain [background-image:linear-gradient(45deg,#202522_25%,transparent_25%),linear-gradient(-45deg,#202522_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#202522_75%),linear-gradient(-45deg,transparent_75%,#202522_75%)] [background-position:0_0,0_8px,8px_-8px,-8px_0] [background-size:16px_16px]" /> : <div className="flex h-72 items-center justify-center text-xs text-neutral-600">A prévia transparente aparece aqui</div>}
        </div>
      </div>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-500/20 bg-red-500/[.06] p-3 text-xs text-red-200">{error}</p>}
      {status && <p role="status" className="mt-3 text-xs text-neutral-400">{status}</p>}
      {sourceUrl && <div className="mt-5 flex flex-wrap gap-3"><button onClick={() => void removeBackground()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#00e676] px-5 py-3 text-xs font-black text-[#06130b] disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? "Processando…" : "Remover fundo"}</button>{resultUrl && <button onClick={download} className="inline-flex items-center gap-2 rounded-xl border border-[#00e676]/30 bg-[#00e676]/10 px-5 py-3 text-xs font-bold text-[#8affbf]"><Download className="h-4 w-4" />Baixar PNG</button>}</div>}
    </section>
    <div className="flex items-start gap-3 rounded-xl border border-[#303833] bg-[#141816] p-4 text-[11px] leading-5 text-neutral-400"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00e676]" /><p>A imagem é processada no seu dispositivo e não é enviada ao servidor. O resultado depende da imagem; cabelos, transparências, contornos finos e fundos muito parecidos com o objeto podem exigir retoque manual.</p></div>
  </div>;
};
