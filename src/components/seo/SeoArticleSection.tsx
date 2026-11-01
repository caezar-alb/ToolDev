import React, { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle, BookOpen, ShieldCheck, Zap } from 'lucide-react';

export const SeoArticleSection: React.FC<{ activeTool: string; onSelectTab: (tab: string) => void }> = () => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const faqs = [
    {
      q: 'Os arquivos são enviados para algum servidor?',
      a: 'Depende da ferramenta. O UI to Code envia a imagem escolhida ao backend do ForgeDev para análise pelo Gemini; a chave da API permanece protegida no servidor. Outras ferramentas podem processar arquivos localmente no navegador.',
    },
    {
      q: 'Qual formato escolher: WebP ou PNG?',
      a: 'Use WebP para imagens da web (até 80% mais leve com transparência). Use PNG para ícones ou capturas de tela com texto fino.',
    },
    {
      q: 'Como funciona a prevenção de colisão de nomes?',
      a: 'Se dois arquivos ficarem com o mesmo nome, um sufixo numérico é adicionado automaticamente para não sobrescrever nada.',
    },
    {
      q: 'Como usar o ZIP no projeto?',
      a: 'Basta extrair o arquivo na pasta do seu projeto (ex: public/ ou assets/) e copiar os caminhos recomendados.',
    },
  ];

  return (
    <section className="mt-12 pt-6 border-t border-slate-800/60">
      {/* Discreet collapsed toggle */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800/60 text-xs text-slate-400 hover:text-slate-200 transition-colors"
      >
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-emerald-400/80" />
          <span className="font-medium text-slate-300">Dúvidas rápidas & Guia de Formatos</span>
          <span className="text-[10px] text-slate-500">• recursos locais + IA protegida</span>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-slate-400">
          <span>{isExpanded ? 'Ocultar' : 'Ver perguntas e formatos'}</span>
          {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </div>
      </button>

      {/* Expanded lightweight content */}
      {isExpanded && (
        <div className="mt-4 p-5 rounded-xl border border-slate-800/80 bg-slate-900/40 space-y-5 animate-in fade-in duration-200">
          {/* Quick format guide */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <span className="font-bold text-emerald-400 font-mono">WebP</span>
              <p className="text-slate-400 text-[11px] mt-1">Até 80% mais leve. Ideal para web, banners e produtos.</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <span className="font-bold text-white font-mono">PNG</span>
              <p className="text-slate-400 text-[11px] mt-1">Sem perdas e com transparência nítida para ícones e UI.</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <span className="font-bold text-slate-300 font-mono">JPEG</span>
              <p className="text-slate-400 text-[11px] mt-1">Universal e compatível com sistemas e fotos legadas.</p>
            </div>
          </div>

          {/* Quick FAQ */}
          <div className="space-y-2 pt-2">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800/60 bg-slate-950/40 overflow-hidden"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between p-3 text-left text-xs font-medium text-slate-300 hover:text-white"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 text-emerald-400 shrink-0 ml-2" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0 ml-2" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 text-xs text-slate-400 border-t border-slate-800/40 pt-2">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
