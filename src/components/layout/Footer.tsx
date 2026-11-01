import React from 'react';
import { ShieldCheck, Code2 } from 'lucide-react';

interface FooterProps {
  onSelectTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab }) => {
  return (
    <footer className="mt-20 border-t border-[#222222] bg-[#111111] py-8 text-xs text-neutral-400">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-semibold">
            <Code2 className="h-4 w-4 text-[#00e676]" />
            <span className="font-bold text-white">
              Forge<span className="text-[#00e676]">Dev</span>
            </span>
            <span className="text-neutral-700 font-normal">|</span>
            <span className="text-neutral-400 font-normal text-[11px] flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#00e676]" />
              Recursos locais e execução protegida
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            <button onClick={() => onSelectTab('dashboard')} className="hover:text-[#00e676] transition-colors">
              Início
            </button>
            <button onClick={() => onSelectTab('ui-builder')} className="hover:text-[#00e676] transition-colors">
              Gerador de Interfaces
            </button>
            <button onClick={() => onSelectTab('remover')} className="hover:text-[#00e676] transition-colors">
              Removedor de Fundo
            </button>
            <button onClick={() => onSelectTab('errors')} className="hover:text-[#00e676] transition-colors">
              Explicador de Erros
            </button>
            <button onClick={() => onSelectTab('qr')} className="hover:text-[#00e676] transition-colors">
              Gerador QR Code
            </button>
            <button onClick={() => onSelectTab('organizer')} className="hover:text-[#00e676] transition-colors">
              Organizador de Assets
            </button>
            <button onClick={() => onSelectTab('converter')} className="hover:text-[#00e676] transition-colors">
              Conversor de Imagens
            </button>
            <button onClick={() => onSelectTab('kanban')} className="hover:text-[#00e676] transition-colors">
              Quadro de Tarefas
            </button>
            <button onClick={() => onSelectTab('utilities')} className="hover:text-[#00e676] transition-colors">
              Utilitários Dev
            </button>
          </div>

          <div className="text-[11px] text-neutral-500">
            © {new Date().getFullYear()} ForgeDev. Feito para desenvolvedores e criadores.
          </div>
        </div>
      </div>
    </footer>
  );
};
