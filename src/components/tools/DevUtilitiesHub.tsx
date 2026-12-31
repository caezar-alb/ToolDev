import React, { useState } from 'react';
import { FileCode, QrCode, Binary, Sliders } from 'lucide-react';
import { JsonFormatter } from './JsonFormatter.tsx';
import { QrGenerator } from './QrGenerator.tsx';
import { Base64Tool } from './Base64Tool.tsx';

export const DevUtilitiesHub: React.FC = () => {
  const [activeUtil, setActiveUtil] = useState<'json' | 'qr' | 'base64'>('json');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-line-default pb-4">
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          Utilidades Rápidas
        </h1>
        <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
          Formatador JSON, Gerador de QR Code customizável e Codificador Base64.
        </p>
      </div>

      {/* Segmented Switcher */}
      <div className="flex items-center gap-2 p-1 rounded-xl bg-surface-card border border-line-default max-w-md">
        <button
          onClick={() => setActiveUtil('json')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-colors ${
            activeUtil === 'json'
              ? 'bg-surface-raised text-white font-semibold shadow-sm'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <FileCode className="h-4 w-4 text-[#00703a]" />
          <span>Formatador JSON</span>
        </button>

        <button
          onClick={() => setActiveUtil('qr')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-colors ${
            activeUtil === 'qr'
              ? 'bg-surface-raised text-white font-semibold shadow-sm'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <QrCode className="h-4 w-4 text-[#00703a]" />
          <span>Gerador QR Code</span>
        </button>

        <button
          onClick={() => setActiveUtil('base64')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-colors ${
            activeUtil === 'base64'
              ? 'bg-surface-raised text-white font-semibold shadow-sm'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Binary className="h-4 w-4 text-[#00703a]" />
          <span>Base64 / Data URI</span>
        </button>
      </div>

      {/* Active Utility View */}
      <div className="pt-2">
        {activeUtil === 'json' && <JsonFormatter />}
        {activeUtil === 'qr' && <QrGenerator />}
        {activeUtil === 'base64' && (
          <div className="max-w-4xl mx-auto">
            <Base64Tool />
          </div>
        )}
      </div>
    </div>
  );
};
