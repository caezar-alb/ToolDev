import React, { useState } from 'react';
import { trackToolEvent } from '../../utils/analytics';
import { Copy, Check, Trash2, Sparkles, AlertCircle, FileCode, Minimize2, Maximize2 } from 'lucide-react';

export const JsonFormatter: React.FC = () => {
  const [input, setInput] = useState<string>(`{
  "project": "TemperDevWorks",
  "version": "1.0.0",
  "features": [
    "batch-renaming",
    "webp-conversion",
    "zip-bundling"
  ],
  "settings": {
    "zeroPadding": 2,
    "quality": 0.85,
    "localProcessing": true
  }
}`);
  const [indent, setIndent] = useState<number>(2);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleFormat = () => {
    trackToolEvent('tool_use', 'utilities', 'Utilitários do desenvolvedor', 'format_json');
    try {
      if (!input.trim()) {
        setError(null);
        return;
      }
      const parsed = JSON.parse(input);
      setInput(JSON.stringify(parsed, null, indent));
      setError(null);
      trackToolEvent('tool_success', 'utilities', 'Utilitários do desenvolvedor', 'format_json');
    } catch (err: unknown) {
      trackToolEvent('tool_error', 'utilities', 'Utilitários do desenvolvedor', 'format_json');
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('JSON Inválido');
      }
    }
  };

  const handleMinify = () => {
    trackToolEvent('tool_use', 'utilities', 'Utilitários do desenvolvedor', 'minify_json');
    try {
      if (!input.trim()) return;
      const parsed = JSON.parse(input);
      setInput(JSON.stringify(parsed));
      setError(null);
      trackToolEvent('tool_success', 'utilities', 'Utilitários do desenvolvedor', 'minify_json');
    } catch (err: unknown) {
      trackToolEvent('tool_error', 'utilities', 'Utilitários do desenvolvedor', 'minify_json');
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('JSON Inválido');
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(input);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00703a] mb-1">
          <span>Utilidade Dev</span>
          <span aria-hidden="true">·</span>
          <span>Validação & Formatação</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Formatador & Validador JSON
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Valide payloads de APIs, identifique erros de sintaxe e embeleze ou minifique arquivos JSON em tempo real.
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-card border border-line-default">
        <div className="flex items-center gap-2">
          <button
            onClick={handleFormat}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#00703a] hover:bg-[#00703a] rounded-lg transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Formatar</span>
          </button>
          <button
            onClick={handleMinify}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-surface-raised hover:bg-surface-overlay rounded-lg transition-colors"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Minificar</span>
          </button>
          <div className="h-4 w-px bg-surface-raised mx-1" />
          <select
            value={indent}
            onChange={(e) => {
              setIndent(parseInt(e.target.value));
              setTimeout(handleFormat, 0);
            }}
            className="px-2.5 py-1.5 text-xs bg-surface-low border border-line-default rounded-lg text-neutral-300 focus:outline-none"
          >
            <option value={2}>2 espaços</option>
            <option value={4}>4 espaços</option>
            <option value={1}>1 espaço</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setInput('');
              setError(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-400 hover:text-rose-400 rounded-lg transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Limpar</span>
          </button>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-surface-raised hover:bg-surface-overlay rounded-lg transition-colors"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00703a]" />
                <span>Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar JSON</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Erro de Sintaxe:</span> {error}
          </div>
        </div>
      )}

      {/* Editor Area */}
      <div className="rounded-xl border border-line-default bg-surface-low overflow-hidden shadow-sm">
        <div className="flex items-center justify-between border-b border-line-default px-4 py-2 bg-surface-card text-xs text-neutral-400">
          <div className="flex items-center gap-2">
            <FileCode className="h-3.5 w-3.5 text-[#00703a]" />
            <span className="font-mono">payload.json</span>
          </div>
          <span className="font-mono text-[11px] text-neutral-500">
            {input.length} caracteres · {input.split('\n').length} linhas
          </span>
        </div>
        <textarea
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            try {
              JSON.parse(e.target.value);
              setError(null);
            } catch {
              // Wait for user to finish or click format
            }
          }}
          placeholder="Cole seu JSON aqui..."
          rows={18}
          className="w-full bg-transparent p-4 font-mono text-xs text-neutral-200 focus:outline-none resize-y leading-relaxed"
          spellCheck={false}
        />
      </div>
    </div>
  );
};
