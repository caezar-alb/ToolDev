import React, { useState, useMemo } from 'react';
import { UserAIConnect } from '../ai/UserAIConnect';
import {
  Search,
  Sparkles,
  QrCode,
  Folder,
  RefreshCw,
  Kanban,
  Wrench,
  Bug,
  WandSparkles,
  FilePenLine,
  Workflow,
} from 'lucide-react';
import { detectUserLocale } from '../../utils/i18n';
import { useAuth } from '../../context/AuthContext';
import { TOOL_ROUTES } from '../../utils/seoRoutes';

interface ToolItem {
  id: string;
  titleTop: string;
  titleBottom: string;
  description: string;
  badge?: 'NOVO' | 'BETA' | 'TOP';
  iconType: 'sparkles' | 'qr' | 'folder' | 'converter' | 'kanban' | 'utilities' | 'bug' | 'ai' | 'humanizer' | 'proofloop';
  tags: string[];
}

interface ForgeDashboardProps {
  onSelectTab: (tabId: string) => void;
  isGlowActive?: boolean;
}

export const ForgeDashboard: React.FC<ForgeDashboardProps> = ({
  onSelectTab,
  isGlowActive = true,
}) => {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');

  // Detect user locale (defaults to pt-BR)
  const locale = useMemo(() => detectUserLocale(), []);

  // Personal greeting based on the signed-in Firebase account and local time.
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    let prefix = 'BOA TARDE';
    if (hour >= 5 && hour < 12) {
      prefix = 'BOM DIA';
    } else if (hour >= 18 || hour < 5) {
      prefix = 'BOA NOITE';
    }

    const accountName = user?.displayName?.trim()
      || user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim()
      || '';
    const firstName = accountName.split(/\s+/).filter(Boolean)[0]?.toLocaleUpperCase(locale.language);

    return {
      top: firstName ? `${prefix}, ${firstName}` : prefix,
      bottom: 'O QUE VAMOS CRIAR HOJE?',
    };
  }, [user?.displayName, user?.email, locale]);

  // Ordered tools: 1. UI Builder (NOVO), 2. Remover de Fundo (BETA), 3. Explicador de Erros (NOVO), etc.
  const allTools: ToolItem[] = [
    {
      id: 'ui-builder',
      titleTop: 'GERADOR DE',
      titleBottom: 'INTERFACES (UI)',
      badge: 'NOVO',
      description: 'Envie uma imagem de referência para gerar HTML, CSS e JavaScript com IA.',
      iconType: 'ai',
      tags: ['gerador de ui', 'ui to code', 'interface', 'html', 'css', 'javascript', 'screenshot', 'design', 'codigo'],
    },
    {
      id: 'text-humanizer',
      titleTop: 'HUMANIZADOR DE',
      titleBottom: 'TEXTOS',
      badge: 'NOVO',
      description: 'Reescreva textos com mais naturalidade, clareza e fluidez, preservando suas ideias.',
      iconType: 'humanizer',
      tags: ['humanizador de textos', 'reescrever texto', 'revisão de texto', 'escrita natural', 'melhorar redação', 'parafrasear', 'editor de texto'],
    },
    {
      id: 'remover',
      titleTop: 'REMOVEDOR',
      titleBottom: 'DE FUNDO',
      badge: 'BETA',
      description: 'Remova fundos no navegador e refine o recorte com ferramentas locais de edição.',
      iconType: 'sparkles',
      tags: ['removedor de fundo', 'recorte', 'transparente', 'png', 'remover fundo', 'folhas', 'cabelo', 'matting'],
    },
    {
      id: 'errors',
      titleTop: 'EXPLICADOR',
      titleBottom: 'DE ERROS & CÓDIGO',
      badge: 'NOVO',
      description: 'Cole uma mensagem de erro ou stack trace para entender a causa e investigar a solução.',
      iconType: 'bug',
      tags: ['explicador de erros', 'erros', 'debugger', 'stack trace', 'bug', 'terminal', 'diagnostico', 'ia'],
    },
    {
      id: 'proofloop',
      titleTop: 'PROOFLOOP',
      titleBottom: 'QA AUTÔNOMO',
      badge: 'BETA',
      description: 'Explore aplicações web, encontre falhas e gere relatórios de QA a partir de repositórios GitHub.',
      iconType: 'proofloop',
      tags: ['proofloop', 'qa', 'testes', 'github', 'playwright', 'bugs', 'qualidade', 'análise de repositório'],
    },
    {
      id: 'qr',
      titleTop: 'GERADOR DE',
      titleBottom: 'QR CODE',
      description: 'Crie QR Codes personalizados para links, redes Wi-Fi e outros textos.',
      iconType: 'qr',
      tags: ['gerador de qr code', 'qrcode', 'wifi', 'link', 'texto', 'personalizado'],
    },
    {
      id: 'organizer',
      titleTop: 'ORGANIZADOR',
      titleBottom: 'DE ASSETS',
      description: 'Agrupe, categorize, renomeie em lote e inspecione dimensões dos arquivos do projeto.',
      iconType: 'folder',
      tags: ['organizador de assets', 'arquivos', 'lote', 'imagens', 'organizar', 'dimensoes'],
    },
    {
      id: 'converter',
      titleTop: 'CONVERSOR',
      titleBottom: 'DE IMAGENS',
      description: 'Converta imagens para WebP, PNG, JPEG, AVIF, ICO e BMP, conforme o formato escolhido.',
      iconType: 'converter',
      tags: ['conversor de imagens', 'converter', 'webp', 'png', 'jpg', 'avif', 'svg', 'compressao'],
    },
    {
      id: 'kanban',
      badge: 'TOP',
      titleTop: 'QUADRO DE',
      titleBottom: 'TAREFAS & KANBAN',
      description: 'Organize tarefas, prioridades e colaboração em quadros compartilhados por convite.',
      iconType: 'kanban',
      tags: ['quadro de tarefas', 'kanban', 'tarefas', 'todo', 'produtividade', 'sprint', 'agil'],
    },
    {
      id: 'utilities',
      titleTop: 'UTILITÁRIOS',
      titleBottom: 'DO DESENVOLVEDOR',
      description: 'Formatador JSON, codificador e decodificador Base64 e gerador de QR Code.',
      iconType: 'utilities',
      tags: ['utilitarios do desenvolvedor', 'dev utilities', 'json', 'base64', 'hash', 'uuid', 'regex'],
    },
  ];

  const filteredTools = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return allTools;
    return allTools.filter(
      (t) =>
        `${t.titleTop} ${t.titleBottom}`.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }, [searchQuery, allTools]);

  const renderIcon = (type: ToolItem['iconType']) => {
    switch (type) {
      case 'sparkles':
        return (
          <div className="w-12 h-12 rounded-xl bg-[#00e676] text-black flex items-center justify-center shadow-[0_0_16px_rgba(0,230,118,0.4)] group-hover:shadow-[0_0_24px_rgba(0,230,118,0.7)] group-hover:scale-105 transition-all duration-300">
            <svg
              className="w-7 h-7 fill-current text-neutral-950 drop-shadow-[0_0_6px_rgba(0,0,0,0.5)]"
              viewBox="0 0 24 24"
            >
              <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
              <path d="M19 1L19.8 3.2L22 4L19.8 4.8L19 7L18.2 4.8L16 4L18.2 3.2L19 1Z" opacity="0.8" />
              <path d="M5 16L5.8 18.2L8 19L5.8 19.8L5 22L4.2 19.8L2 19L4.2 18.2L5 16Z" opacity="0.8" />
            </svg>
          </div>
        );
      case 'qr':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <svg
              className="w-11 h-11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#00e676"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="2" width="7" height="7" rx="1.5" />
              <rect x="4.5" y="4.5" width="2" height="2" fill="#00e676" stroke="none" />
              <rect x="15" y="2" width="7" height="7" rx="1.5" />
              <rect x="17.5" y="4.5" width="2" height="2" fill="#00e676" stroke="none" />
              <rect x="2" y="15" width="7" height="7" rx="1.5" />
              <rect x="4.5" y="17.5" width="2" height="2" fill="#00e676" stroke="none" />
              <line x1="15" y1="15" x2="15.01" y2="15" strokeWidth="3" />
              <line x1="18" y1="15" x2="22" y2="15" strokeWidth="2.5" />
              <line x1="15" y1="18" x2="19" y2="18" strokeWidth="2.5" />
              <line x1="21" y1="18" x2="21.01" y2="18" strokeWidth="3" />
              <line x1="15" y1="21" x2="22" y2="21" strokeWidth="2.5" />
            </svg>
          </div>
        );
      case 'ai':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <WandSparkles className="w-10 h-10 stroke-[2.2]" />
          </div>
        );
      case 'bug':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <Bug className="w-10 h-10 stroke-[2.3]" />
          </div>
        );
      case 'proofloop':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <Workflow className="w-10 h-10 stroke-[2.2]" />
          </div>
        );
      case 'humanizer':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <FilePenLine className="w-10 h-10 stroke-[2.2]" />
          </div>
        );
      case 'folder':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <svg
              className="w-11 h-11 text-[#00e676]"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M10 4H3C1.9 4 1 4.9 1 6V18C1 19.1 1.9 20 3 20H21C22.1 20 23 19.1 23 18V8C23 6.9 22.1 6 21 6H12L10 4Z" />
            </svg>
          </div>
        );
      case 'converter':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <RefreshCw className="w-9 h-9 stroke-[2.4]" />
          </div>
        );
      case 'kanban':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <Kanban className="w-9 h-9 stroke-[2.3]" />
          </div>
        );
      case 'utilities':
        return (
          <div className="w-12 h-12 flex items-center justify-center text-[#00e676] drop-shadow-[0_0_12px_rgba(0,230,118,0.5)] group-hover:drop-shadow-[0_0_18px_rgba(0,230,118,0.8)] group-hover:scale-105 transition-all duration-300">
            <Wrench className="w-9 h-9 stroke-[2.3]" />
          </div>
        );
    }
  };

  const handleToolClick = (tool: ToolItem) => {
    // As páginas de IA são públicas; o login é solicitado somente ao iniciar a geração.
    onSelectTab(tool.id);
  };

  return (
    <div className="relative w-full min-h-[calc(100vh-8rem)] flex flex-col items-center justify-start pt-14 sm:pt-16 pb-20 px-4 sm:px-6">
      {/* 
        Atmospheric Depth Gradient System in #111111 and Charcoal Gray
      */}
      <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
        {/* Top-center radial beam */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[450px] bg-[radial-gradient(ellipse_at_top,rgba(0,230,118,0.06)_0%,rgba(30,30,30,0.5)_45%,transparent_80%)] blur-[50px]" />
        
        {/* Top-right atmospheric emerald glow */}
        <div className="absolute top-0 right-0 w-[780px] h-[460px] bg-[radial-gradient(ellipse_at_top_right,rgba(0,230,118,0.07)_0%,rgba(0,230,118,0.025)_34%,transparent_74%)] blur-[65px]" />
        
        {/* Bottom grounding vignette */}
        <div className="absolute bottom-0 inset-x-0 h-80 bg-gradient-to-t from-[#0a0a0a] via-[#111111]/60 to-transparent" />
      </div>

      {/* Main Hero Header */}
      <div className="w-full max-w-4xl mx-auto text-center flex flex-col items-center">
        {/* Dynamic Greeting */}
        <h1 className="text-2xl sm:text-3xl md:text-5xl font-black tracking-tight uppercase leading-[1.15] text-white">
          {greeting.top}
          <br />
          {greeting.bottom}
        </h1>

        {/* Subtitle */}
        <p className="mt-3.5 text-xs sm:text-sm font-semibold tracking-wider uppercase max-w-2xl text-neutral-400">
          FERRAMENTAS GRATUITAS PARA DESENVOLVEDORES E CRIADORES
        </p>

        {/* Search Bar Capsule in #111111 and dark gray */}
        <div className="w-full max-w-xl mt-7 sm:mt-9">
          <div className="relative flex items-center w-full">
            <Search className="absolute left-5 w-5 h-5 text-[#00e676] drop-shadow-[0_0_8px_rgba(0,230,118,0.5)] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar ferramenta pelo nome, função ou formato..."
              className="w-full text-sm sm:text-base rounded-full py-3.5 pl-14 pr-12 focus:outline-none focus:ring-2 focus:ring-[#00e676]/30 transition-all shadow-inner bg-[#181818] border border-[#2a2a2a] hover:border-[#383838] focus:border-[#00e676] text-white placeholder-neutral-500 shadow-black/60"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-4 text-xs px-2.5 py-1 rounded-full transition-colors text-neutral-400 hover:text-white bg-[#262626]"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
        <UserAIConnect onOpenHelp={() => onSelectTab('ai-help')} />
      </div>

      {/* 
        Unified Tool Grid:
        8 tools with uniform gray cards, no blue, with distinctive top bar badges for NOVO / BETA
      */}
      <div className="w-full max-w-5xl mx-auto mt-10 sm:mt-12">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
          {filteredTools.map((tool) => (
            <a
              key={tool.id}
              href={TOOL_ROUTES[tool.id]?.canonicalPath || '/'}
              onClick={(e) => {
                e.preventDefault();
                handleToolClick(tool);
              }}
              className={`group relative rounded-2xl p-5 sm:p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 transform hover:-translate-y-1 min-h-[160px] sm:min-h-[175px] bg-[#1a1a1a] hover:bg-[#222222] border border-[#2a2a2a] hover:border-[#00e676]/70 shadow-lg shadow-black/40 overflow-hidden no-underline text-inherit ${
                isGlowActive
                  ? 'hover:shadow-[0_8px_25px_rgba(0,230,118,0.22)]'
                  : 'hover:shadow-[0_8px_25px_rgba(0,0,0,0.6)]'
              }`}
            >
              {/* Distinctive Top Bar Badge */}
              {tool.badge && (
                <div className="absolute top-0 inset-x-0 flex justify-center z-10 pointer-events-none">
                  <div
                    className={`px-3 py-0.5 rounded-b-md text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 border-b border-x ${
                      tool.badge === 'NOVO'
                        ? 'bg-[#142319] text-[#00e676] border-[#00e676]/50 shadow-[0_2px_10px_rgba(0,230,118,0.25)]'
                        : tool.badge === 'TOP'
                          ? 'bg-[#142319] text-[#00e676] border-[#00e676]/50 shadow-[0_2px_10px_rgba(0,230,118,0.25)]'
                          : 'bg-[#262626] text-neutral-300 border-[#3d3d3d] shadow-sm'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        tool.badge === 'BETA' ? 'bg-neutral-400' : 'bg-[#00e676]'
                      }`}
                    />
                    <span>{tool.badge}</span>
                  </div>
                </div>
              )}

              {/* Tool Icon with subtle neon glow */}
              <div className="mb-4 mt-2 flex items-center justify-center">
                {renderIcon(tool.iconType)}
              </div>

              {/* Title with exact 2-line uppercase layout in Portuguese */}
              <h3 className="text-sm sm:text-base font-black uppercase tracking-tight leading-tight transition-colors text-white group-hover:text-[#00e676]">
                {tool.titleTop}
                <br />
                {tool.titleBottom}
              </h3>
            </a>
          ))}
        </div>

        {filteredTools.length === 0 && (
          <div className="text-center py-12">
            <p className="text-sm text-neutral-400">
              Nenhuma ferramenta encontrada para &quot;{searchQuery}&quot;.
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="mt-3 px-4 py-2 rounded-full text-xs font-bold text-[#00e676] bg-[#00e676]/10 border border-[#00e676]/30 hover:bg-[#00e676]/20 transition-all"
            >
              Ver todas as ferramentas
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
