import React from 'react';
import { Code2 } from 'lucide-react';
import { TOOL_ROUTES } from '../../utils/seoRoutes';

interface FooterProps {
  onSelectTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab }) => {
  return (
    <footer className="mt-20 border-t border-[#222222] bg-[#111111] py-8 text-xs text-neutral-400">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-semibold">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('dashboard');
              }}
              className="flex items-center hover:opacity-90 transition-opacity select-none"
              title="ForgeDevWorks"
            >
              <img
                src="/assets/aistudio/ForgeDrv-removebg-preview_7252c80d.png"
                alt="ForgeDevWorks"
                draggable={false}
                className="h-9 sm:h-11 w-auto object-contain select-none"
              />
            </a>
            <span className="text-neutral-700 font-normal">|</span>
            <span className="text-neutral-400 font-normal text-[11px]">
              Ferramentas para criar, organizar e trabalhar melhor.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            <a
              href={TOOL_ROUTES.dashboard.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('dashboard');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Início
            </a>
            <a
              href={TOOL_ROUTES['ui-builder'].canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('ui-builder');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Gerador de Interfaces
            </a>
            <a
              href={TOOL_ROUTES.remover.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('remover');
              }}
              className="hover:text-[#00e676] transition-colors font-semibold text-neutral-300"
            >
              Removedor de Fundo
            </a>
            <a
              href={TOOL_ROUTES.errors.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('errors');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Explicador de Erros
            </a>
            <a
              href={TOOL_ROUTES['text-humanizer'].canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('text-humanizer');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Humanizador de Textos
            </a>
            <a
              href={TOOL_ROUTES.qr.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('qr');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Gerador QR Code
            </a>
            <a
              href={TOOL_ROUTES.organizer.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('organizer');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Organizador de Assets
            </a>
            <a
              href={TOOL_ROUTES.converter.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('converter');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Conversor de Imagens
            </a>
            <a
              href={TOOL_ROUTES.kanban.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('kanban');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Quadro de Tarefas
            </a>
            <a
              href={TOOL_ROUTES.utilities.canonicalPath}
              onClick={(e) => {
                e.preventDefault();
                onSelectTab('utilities');
              }}
              className="hover:text-[#00e676] transition-colors"
            >
              Utilitários Dev
            </a>
          </div>

          <a
            href="/privacidade"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('privacy');
            }}
            className="text-[11px] text-neutral-500 underline underline-offset-4 hover:text-[#00e676] transition-colors"
          >
            Privacidade e Termos
          </a>

          <div className="text-[11px] text-neutral-500">
            © {new Date().getFullYear()} ForgeDevWorks. Feito para desenvolvedores e criadores.
          </div>
        </div>
      </div>
    </footer>
  );
};
