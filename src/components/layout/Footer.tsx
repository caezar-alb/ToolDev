import React from 'react';
import { TOOL_ROUTES } from '../../utils/seoRoutes';

interface FooterProps {
  onSelectTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab }) => (
  <footer className="mt-20 border-t border-line-subtle bg-surface-canvas py-8 text-xs text-neutral-400">
    <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
      <a href="/" onClick={(event) => { event.preventDefault(); onSelectTab('dashboard'); }} className="flex items-center gap-3 transition-opacity hover:opacity-80" title="TemperDevWorks">
        <span className="text-sm font-black tracking-tight text-white">TemperDevWorks</span>
        <span className="text-neutral-500">Ferramentas para criar e trabalhar melhor.</span>
      </a>

      <nav aria-label="Ferramentas principais" className="flex flex-wrap items-center justify-center gap-4">
        <a href={TOOL_ROUTES['ui-builder'].canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('ui-builder'); }} className="transition-colors hover:text-white">Gerador de Interface</a>
        <a href={TOOL_ROUTES.kanban.canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('kanban'); }} className="transition-colors hover:text-white">Kanban</a>
        <a href={TOOL_ROUTES.council.canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('council'); }} className="transition-colors hover:text-white">Salão do Júri</a>
        <a href={TOOL_ROUTES.qr.canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('qr'); }} className="transition-colors hover:text-white">Gerador de QR Code</a>
        <a href={TOOL_ROUTES.converter.canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('converter'); }} className="transition-colors hover:text-white">Conversor de imagens</a>
        <a href={TOOL_ROUTES['background-remover'].canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('background-remover'); }} className="transition-colors hover:text-white">Removedor de fundo</a>
        <a href={TOOL_ROUTES.utilities.canonicalPath} onClick={(event) => { event.preventDefault(); onSelectTab('utilities'); }} className="transition-colors hover:text-white">Utilitários Dev</a>
      </nav>

      <a href="/privacidade" onClick={(event) => { event.preventDefault(); onSelectTab('privacy'); }} className="text-[11px] text-neutral-500 underline underline-offset-4 transition-colors hover:text-neutral-300">Privacidade e Termos</a>
      <button type="button" onClick={() => window.dispatchEvent(new Event('temper:open-analytics-preferences'))} className="text-[11px] text-neutral-500 underline underline-offset-4 transition-colors hover:text-neutral-300">Preferências de cookies</button>
      <span className="text-[11px] text-neutral-600">© {new Date().getFullYear()} TemperDevWorks</span>
    </div>
  </footer>
);
