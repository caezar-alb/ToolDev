import React, { useState, useRef } from 'react';
import { UploadCloud, Copy, Check, FileCode, ArrowRight } from 'lucide-react';
import { formatBytes } from '../../utils/fileRenamer.ts';
import { trackToolEvent } from '../../utils/analytics';

export const Base64Tool: React.FC = () => {
  const [dataUri, setDataUri] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    trackToolEvent('tool_use', 'utilities', 'Utilitários do desenvolvedor', 'encode_base64');
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setDataUri(result);
      setFileName(file.name);
      setFileSize(file.size);
      trackToolEvent('tool_success', 'utilities', 'Utilitários do desenvolvedor', 'encode_base64');
    };
    reader.onerror = () => trackToolEvent('tool_error', 'utilities', 'Utilitários do desenvolvedor', 'encode_base64');
    reader.readAsDataURL(file);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(dataUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4 rounded-xl border border-line-default bg-surface-card p-5">
      <div>
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <FileCode className="h-4 w-4 text-[#00703a]" />
          <span>Conversor para Base64 / Data URI</span>
        </h3>
        <p className="text-xs text-neutral-400 mt-1">
          Codifique ícones SVG ou imagens pequenas para embutir diretamente em CSS ou HTML sem requisições HTTP adicionais.
        </p>
      </div>

      {!dataUri ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer flex flex-col items-center justify-center p-8 border border-dashed border-line-default rounded-lg bg-surface-low hover:border-line-strong text-center"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.svg"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <UploadCloud className="h-6 w-6 text-[#00703a] mb-2" />
          <span className="text-xs font-medium text-neutral-200">
            Selecione uma imagem ou SVG para gerar Data URI
          </span>
          <span className="text-[11px] text-neutral-500 mt-0.5">
            Ideal para ícones pequenos e favicons
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>
              Arquivo: <strong className="text-neutral-200 font-mono">{fileName}</strong> ({formatBytes(fileSize)})
            </span>
            <button
              onClick={() => {
                setDataUri('');
                setFileName('');
              }}
              className="hover:text-rose-400"
            >
              Trocar arquivo
            </button>
          </div>

          <div className="relative">
            <textarea
              readOnly
              value={dataUri}
              rows={4}
              className="w-full p-3 text-xs bg-surface-low border border-line-default rounded-lg text-neutral-300 font-mono resize-none"
            />
            <button
              onClick={handleCopy}
              className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 text-xs bg-[#00703a] hover:bg-[#00703a] text-white font-medium rounded-md shadow-sm transition-colors"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copiar URI</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
