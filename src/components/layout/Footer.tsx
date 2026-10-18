import React from 'react';
import { ShieldCheck, Code2 } from 'lucide-react';

interface FooterProps {
  onSelectTab: (tab: string) => void;
  onOpenRpmCalculator: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectTab, onOpenRpmCalculator }) => {
  return (
    <footer className="mt-16 border-t border-slate-800/60 bg-slate-950/80 py-8 text-xs text-slate-400">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Code2 className="h-4 w-4 text-emerald-400" />
            <span>ToolDev</span>
            <span className="text-slate-600 font-normal">|</span>
            <span className="text-slate-400 font-normal text-[11px] flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              100% Client-Side
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
            <button onClick={() => onSelectTab('organizer')} className="hover:text-white transition-colors">
              Organizer
            </button>
            <button onClick={() => onSelectTab('kanban')} className="hover:text-white transition-colors">
              Kanban & To-Do
            </button>
            <button onClick={() => onSelectTab('converter')} className="hover:text-white transition-colors">
              Conversor
            </button>
            <button onClick={() => onSelectTab('remover')} className="hover:text-white transition-colors">
              Removedor
            </button>
            <button onClick={() => onSelectTab('workspace')} className="hover:text-white transition-colors">
              Workspace
            </button>
            <button onClick={() => onSelectTab('utilities')} className="hover:text-white transition-colors">
              Utilidades
            </button>
            <button onClick={onOpenRpmCalculator} className="text-emerald-400 hover:text-emerald-300 transition-colors">
              Simulador RPM
            </button>
          </div>

          <div className="text-[11px] text-slate-500">
            © {new Date().getFullYear()} ToolDev. Rápido e privado.
          </div>
        </div>
      </div>
    </footer>
  );
};
