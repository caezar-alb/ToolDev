import React, { useMemo, useState } from 'react';
import { Search, Sparkles, QrCode, RefreshCw, Kanban, Wrench, Bug, WandSparkles, FilePenLine, Workflow } from 'lucide-react';
import { UserAIConnect } from '../ai/UserAIConnect';
import { detectUserLocale } from '../../utils/i18n';
import { useAuth } from '../../context/AuthContext';
import { TOOL_ROUTES } from '../../utils/seoRoutes';

interface ToolItem {
  id: string;
  title: string;
  description: string;
  badge?: 'NOVO' | 'BETA' | 'TOP';
  icon: React.ReactNode;
  tags: string[];
}

interface ForgeDashboardProps {
  onSelectTab: (tabId: string) => void;
  isGlowActive?: boolean;
}

export const ForgeDashboard: React.FC<ForgeDashboardProps> = ({ onSelectTab }) => {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const locale = useMemo(() => detectUserLocale(), []);
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    const prefix = hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 18 || hour < 5 ? 'Boa noite' : 'Boa tarde';
    const accountName = user?.displayName?.trim() || user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
    const firstName = accountName.split(/\s+/).filter(Boolean)[0]?.toLocaleUpperCase(locale.language);
    return firstName ? `${prefix}, ${firstName}` : prefix;
  }, [user?.displayName, user?.email, locale]);

  const allTools: ToolItem[] = [
    { id: 'ui-builder', title: 'Gerador de interfaces', badge: 'NOVO', description: 'Transforme uma imagem de referência em código frontend.', icon: <WandSparkles />, tags: ['ui', 'html', 'css', 'javascript', 'interface', 'imagem'] },
    { id: 'text-humanizer', title: 'Humanizador de textos', badge: 'NOVO', description: 'Reescreva textos com clareza e naturalidade.', icon: <FilePenLine />, tags: ['texto', 'reescrever', 'revisão', 'redação'] },
    { id: 'remover', title: 'Removedor de fundo', badge: 'BETA', description: 'Remova o fundo de imagens diretamente no navegador.', icon: <Sparkles />, tags: ['imagem', 'png', 'recorte', 'fundo'] },
    { id: 'errors', title: 'Explicador de erros', badge: 'NOVO', description: 'Entenda mensagens de erro e investigue possíveis correções.', icon: <Bug />, tags: ['erro', 'debug', 'código', 'stack trace'] },
    { id: 'proofloop', title: 'ProofLoop · QA', badge: 'BETA', description: 'Analise repositórios e encontre problemas no projeto.', icon: <Workflow />, tags: ['qa', 'github', 'testes', 'bugs'] },
    { id: 'qr', title: 'Gerador de QR Code', description: 'Crie QR Codes para links, Wi-Fi e textos.', icon: <QrCode />, tags: ['qr', 'qrcode', 'wifi', 'link'] },
    { id: 'converter', title: 'Conversor de imagens', description: 'Converta imagens entre formatos comuns.', icon: <RefreshCw />, tags: ['imagem', 'webp', 'png', 'jpg', 'avif'] },
    { id: 'kanban', title: 'Quadro de tarefas', badge: 'TOP', description: 'Organize tarefas e acompanhe o andamento do trabalho.', icon: <Kanban />, tags: ['kanban', 'tarefas', 'todo', 'equipe'] },
    { id: 'utilities', title: 'Utilitários do desenvolvedor', description: 'Formate JSON e use ferramentas rápidas para desenvolvimento.', icon: <Wrench />, tags: ['json', 'base64', 'hash', 'uuid', 'regex'] },
  ];

  const filteredTools = useMemo(() => {
    const q = searchQuery.toLocaleLowerCase().trim();
    if (!q) return allTools;
    return allTools.filter(tool => [tool.title, tool.description, ...tool.tags].join(' ').toLocaleLowerCase().includes(q));
  }, [searchQuery]);

  return (
    <div className="w-full min-h-[calc(100vh-8rem)] px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
      <section className="mx-auto w-full max-w-5xl">
        <div className="flex flex-col items-center text-center">
          <p className="text-sm font-medium text-neutral-500">{greeting}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#18181B] sm:text-4xl">O que vamos criar hoje?</h1>
          <p className="mt-3 text-sm text-neutral-600">Ferramentas para o seu fluxo de desenvolvimento.</p>
          <div className="mt-7 w-full max-w-xl">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Buscar ferramenta..." className="w-full rounded-lg border border-neutral-300 bg-white py-3 pl-11 pr-4 text-sm text-neutral-900 outline-none transition focus:border-[#016338] focus:ring-2 focus:ring-[#016338]/10" />
            </label>
          </div>
          <UserAIConnect onOpenHelp={() => onSelectTab('ai-help')} />
        </div>

        <div className="mt-10 flex flex-wrap justify-center">
          {filteredTools.map(tool => (
            <div key={tool.id} className="w-1/2 p-1.5 sm:w-1/3 sm:p-2 lg:w-1/4">
              <a href={TOOL_ROUTES[tool.id]?.canonicalPath || '/'} onClick={event => { event.preventDefault(); onSelectTab(tool.id); }} className="group flex min-h-[150px] h-full flex-col items-start rounded-xl border border-neutral-200 bg-white p-4 text-left no-underline transition-colors hover:border-[#016338]/50 hover:bg-neutral-50 sm:min-h-[164px] sm:p-5">
                <div className="flex w-full items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-100 text-neutral-700 transition-colors group-hover:bg-[#016338]/10 group-hover:text-[#016338] [&_svg]:h-[18px] [&_svg]:w-[18px]">{tool.icon}</span>
                  {tool.badge && <span className="text-[10px] font-medium tracking-wide text-neutral-500">{tool.badge}</span>}
                </div>
                <h2 className="mt-5 text-sm font-semibold leading-snug text-neutral-900">{tool.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">{tool.description}</p>
              </a>
            </div>
          ))}
        </div>

        {filteredTools.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-sm text-neutral-500">Nenhuma ferramenta encontrada.</p>
            <button onClick={() => setSearchQuery('')} className="mt-3 text-sm font-medium text-[#016338] hover:underline">Limpar busca</button>
          </div>
        )}
      </section>
    </div>
  );
};
