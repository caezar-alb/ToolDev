import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Gavel, Kanban, QrCode, RefreshCw, Search, WandSparkles, Wrench } from 'lucide-react';
import { UserAIConnect } from '../ai/UserAIConnect';
import { detectUserLocale } from '../../utils/i18n';
import { useAuth } from '../../context/AuthContext';
import { TOOL_ROUTES } from '../../utils/seoRoutes';
import type { DashboardSection } from '../layout/Header';

type ToolCategory = 'code' | 'qa' | 'utility';
type ToolItem = {
  id: string;
  title: string;
  description: string;
  badge?: 'NOVO' | 'BETA' | 'TOP';
  icon: React.ReactNode;
  tags: string[];
  category: ToolCategory;
};

interface ForgeDashboardProps {
  activeSection: DashboardSection;
  recentToolIds: string[];
  onSelectTab: (tabId: string) => void;
  aiSettingsOpen: boolean;
  onAISettingsChange: (open: boolean) => void;
}

const filters: Array<{ id: 'all' | ToolCategory; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'code', label: 'Código & UI' },
  { id: 'qa', label: 'QA & Gestão' },
  { id: 'utility', label: 'Utilitários' },
];

export const ForgeDashboard: React.FC<ForgeDashboardProps> = ({
  activeSection,
  recentToolIds,
  onSelectTab,
  aiSettingsOpen,
  onAISettingsChange,
}) => {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]['id']>('all');
  const searchRef = useRef<HTMLInputElement>(null);
  const locale = useMemo(() => detectUserLocale(), []);
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    const prefix = hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 18 || hour < 5 ? 'Boa noite' : 'Boa tarde';
    const accountName = user?.displayName?.trim() || user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
    const firstName = accountName.split(/\s+/).filter(Boolean)[0];
    const formattedFirstName = firstName
      ? `${firstName[0].toLocaleUpperCase(locale.language)}${firstName.slice(1).toLocaleLowerCase(locale.language)}`
      : '';
    return formattedFirstName ? `${prefix}, ${formattedFirstName}` : prefix;
  }, [user?.displayName, user?.email, locale]);

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  const allTools: ToolItem[] = [
    { id: 'ui-builder', title: 'Gerador de interfaces', badge: 'NOVO', description: 'Transforme uma imagem de referência em código frontend pronto para adaptar ao seu projeto.', icon: <WandSparkles />, tags: ['ui', 'html', 'css', 'javascript', 'interface', 'imagem'], category: 'code' },
    { id: 'kanban', title: 'Quadro de tarefas', badge: 'TOP', description: 'Organize tarefas e acompanhe o andamento do trabalho.', icon: <Kanban />, tags: ['kanban', 'tarefas', 'todo', 'equipe'], category: 'qa' },
    { id: 'council', title: 'Salão do Júri', badge: 'NOVO', description: 'Avalie um projeto por perspectivas diferentes e receba um veredito fundamentado.', icon: <Gavel />, tags: ['conselho', 'jurados', 'projeto', 'ideia', 'veredito'], category: 'qa' },
    { id: 'qr', title: 'Gerador de QR Code', description: 'Crie QR Codes para links, Wi-Fi e textos.', icon: <QrCode />, tags: ['qr', 'qrcode', 'wifi', 'link'], category: 'utility' },
    { id: 'converter', title: 'Conversor de imagens', description: 'Converta imagens entre formatos comuns.', icon: <RefreshCw />, tags: ['imagem', 'webp', 'png', 'jpg', 'avif'], category: 'utility' },
    { id: 'background-remover', title: 'Removedor de fundo', badge: 'NOVO', description: 'Remova o fundo de imagens no navegador e exporte PNG transparente.', icon: <Eraser />, tags: ['imagem', 'fundo', 'transparente', 'recorte', 'ia'], category: 'utility' },
    { id: 'utilities', title: 'Utilitários do desenvolvedor', description: 'Formate JSON e use ferramentas rápidas para desenvolvimento.', icon: <Wrench />, tags: ['json', 'base64', 'hash', 'uuid', 'regex'], category: 'utility' },
  ];

  const filteredTools = useMemo(() => {
    const query = searchQuery.toLocaleLowerCase().trim();
    return allTools.filter((tool) => {
      const matchesCategory = activeFilter === 'all' || tool.category === activeFilter;
      const matchesQuery = !query || [tool.title, tool.description, ...tool.tags].join(' ').toLocaleLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [activeFilter, searchQuery]);

  const toolById = new Map(allTools.map((tool) => [tool.id, tool]));
  const recentTools = recentToolIds.map((id) => toolById.get(id)).filter((tool): tool is ToolItem => Boolean(tool));
  const featuredTools = filteredTools.filter((tool) => tool.id === 'ui-builder' || tool.id === 'kanban');
  const otherTools = filteredTools.filter((tool) => tool.id !== 'ui-builder' && tool.id !== 'kanban');
  const hasBothFeatured = featuredTools.length === 2;

  const renderToolCard = (tool: ToolItem, featured = false) => (
    <a
      key={tool.id}
      href={TOOL_ROUTES[tool.id]?.canonicalPath || '/'}
      onClick={(event) => { event.preventDefault(); onSelectTab(tool.id); }}
      className={`group flex h-full min-h-[220px] flex-col items-start rounded-xl border border-line-subtle bg-surface-raised p-5 text-left text-[#f5f5f5] no-underline transition-colors duration-200 hover:border-line-default hover:bg-surface-raised sm:p-6 ${
        featured ? 'sm:min-h-[250px] sm:p-7' : ''
      }`}
    >
      <div className="flex w-full items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-overlay text-[#3ECF8E] [&_svg]:h-[19px] [&_svg]:w-[19px]">{tool.icon}</span>
        {tool.badge && <span className="text-[10px] font-medium tracking-[0.12em] text-neutral-500">{tool.badge}</span>}
      </div>
      <div className="flex-1" />
      <h2 className="text-base font-semibold leading-snug text-white">{tool.title}</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">{tool.description}</p>
    </a>
  );

  return (
    <div className="relative z-10 min-h-[calc(100vh-3.5rem)] w-full bg-transparent px-4 pb-16 pt-12 text-[#f5f5f5] sm:px-6 sm:pt-16">
      <section className="mx-auto w-full max-w-6xl">
        {activeSection === 'tools' && (
          <>
            <div className="flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-neutral-500">{greeting}</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">O que vamos criar hoje?</h1>
                <p className="mt-3 text-sm text-neutral-400">Ferramentas para o seu fluxo de desenvolvimento.</p>
              </div>
              <label className="relative block w-full shrink-0 md:max-w-[360px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3ECF8E]" />
                <input
                  ref={searchRef}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Buscar ferramenta..."
                  aria-label="Buscar ferramenta"
                  className="w-full rounded-lg border border-line-subtle bg-surface-card py-3 pl-11 pr-16 text-sm text-white outline-none transition focus:border-line-default"
                />
                <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-line-default px-1.5 py-0.5 text-[10px] text-neutral-500">⌘K</kbd>
              </label>
            </div>

            <div className="mt-12 flex flex-col gap-4 border-b border-line-subtle pb-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-neutral-500">
                {filteredTools.length} {filteredTools.length === 1 ? 'FERRAMENTA' : 'FERRAMENTAS'}
              </p>
              <div className="flex flex-wrap gap-1.5" aria-label="Filtrar ferramentas">
                {filters.map((filter) => {
                  const active = activeFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setActiveFilter(filter.id)}
                      aria-pressed={active}
                      className={`rounded-md border px-3 py-1.5 text-xs transition ${
                        active ? 'border-line-default bg-surface-raised text-white' : 'border-transparent text-neutral-500 hover:text-neutral-300'
                      }`}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {featuredTools.length > 0 && (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {featuredTools.map((tool) => (
                  <div
                    key={tool.id}
                    className={tool.id === 'ui-builder' || !hasBothFeatured ? 'sm:col-span-2' : ''}
                  >
                    {renderToolCard(tool, true)}
                  </div>
                ))}
              </div>
            )}

            {otherTools.length > 0 && (
              <div className="mt-4 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {otherTools.map((tool) => renderToolCard(tool))}
              </div>
            )}

            {filteredTools.length === 0 && (
              <div className="py-12 text-left">
                <p className="text-sm text-neutral-500">Nenhuma ferramenta encontrada.</p>
                <button type="button" onClick={() => { setSearchQuery(''); setActiveFilter('all'); }} className="mt-3 text-sm font-medium text-[#3ECF8E] hover:underline">Limpar busca e filtros</button>
              </div>
            )}
          </>
        )}

        {activeSection === 'recent' && (
          <section>
            <p className="text-sm font-medium text-neutral-500">Seu espaço de trabalho</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Acessadas recentemente</h1>
            <p className="mt-3 text-sm text-neutral-400">Retome rapidamente as ferramentas que você abriu nesta sessão.</p>
            {recentTools.length > 0 ? (
              <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recentTools.map((tool) => renderToolCard(tool))}
              </div>
            ) : (
              <p className="mt-10 rounded-lg border border-line-subtle bg-surface-raised p-5 text-sm text-neutral-500">As ferramentas que você abrir aparecerão aqui.</p>
            )}
          </section>
        )}

        {activeSection === 'integrations' && (
          <section>
            <p className="text-sm font-medium text-neutral-500">Personalize seu fluxo</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Integrações</h1>
            <p className="mt-3 text-sm text-neutral-400">Conecte seus provedores para usar suas próprias chaves de API.</p>
            <div className="mt-10 max-w-2xl rounded-xl border border-line-subtle bg-surface-raised p-6 sm:p-8">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-overlay text-[#3ECF8E]"><WandSparkles className="h-5 w-5" /></div>
              <h2 className="mt-6 text-lg font-semibold text-white">Provedor de IA</h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-neutral-400">Conecte OpenAI, Grok, Gemini ou Claude. Sua chave fica protegida e pode ser removida quando quiser.</p>
              <UserAIConnect
                onOpenHelp={() => onSelectTab('ai-help')}
                open={aiSettingsOpen}
                onOpenChange={onAISettingsChange}
              />
            </div>
          </section>
        )}
      </section>
    </div>
  );
};
