import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserAIConnect } from '../ai/UserAIConnect';
import animatedLogo from '../../../Forgedev Hammer Impact Animated.svg';

export type DashboardSection = 'tools' | 'recent' | 'integrations';

interface HeaderProps {
  currentTab: string;
  activeSection: DashboardSection;
  aiSettingsOpen: boolean;
  onAISettingsChange: (open: boolean) => void;
  onSelectSection: (section: DashboardSection) => void;
  onSelectTab: (tabId: string) => void;
}

const sections: Array<{ id: DashboardSection; label: string }> = [
  { id: 'tools', label: 'Ferramentas' },
  { id: 'recent', label: 'Recentes' },
  { id: 'integrations', label: 'Integrações' },
];

export function Header({
  currentTab,
  activeSection,
  aiSettingsOpen,
  onAISettingsChange,
  onSelectSection,
  onSelectTab,
}: HeaderProps) {
  const { user, openAuthModal, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountPanel, setAccountPanel] = useState<'preferences' | 'shortcuts' | null>(null);
  const selectedSection = currentTab === 'dashboard' ? activeSection : 'tools';
  const displayName = user?.displayName?.trim() || user?.email?.split('@')[0] || '';
  const initials = displayName
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U';

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setAccountPanel(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  const openAISettings = () => {
    setMenuOpen(false);
    if (!user) {
      openAuthModal('signin', 'Entre na TemperDevWorks para conectar sua própria chave de API.');
      return;
    }
    onAISettingsChange(true);
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line-subtle bg-transparent">
        <div className="mx-auto grid h-[84px] max-w-7xl grid-cols-[minmax(0,1fr)_auto] grid-rows-[44px_40px] items-center gap-x-2 px-3 sm:h-14 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:grid-rows-1 sm:gap-x-1 sm:px-6">
          <a
            href="/"
            aria-label="TemperDevWorks - início"
            onClick={(event) => { event.preventDefault(); onSelectTab('dashboard'); }}
            className="col-start-1 row-start-1 flex min-w-0 items-center"
          >
            <img
              src={animatedLogo}
              alt="TemperDevWorks"
              draggable={false}
              className="h-11 max-w-[170px] object-contain object-left sm:h-14 sm:max-w-[220px]"
            />
          </a>

          <nav aria-label="Navegação principal" className="col-span-2 row-start-2 flex h-full items-center justify-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:gap-5">
            {sections.map((section) => {
              const active = selectedSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => onSelectSection(section.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full whitespace-nowrap px-1 text-[10px] transition-colors sm:px-1.5 sm:text-xs ${
                    active ? 'text-white' : 'text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  {section.label}
                  {active && <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#00703a] sm:inset-x-1.5" />}
                </button>
              );
            })}
          </nav>

          <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-end gap-1 sm:col-start-3 sm:row-start-1 sm:gap-2">
            <UserAIConnect
              variant="header"
              onOpenHelp={() => onSelectTab('ai-help')}
              open={aiSettingsOpen}
              onOpenChange={onAISettingsChange}
            />
            {user ? (
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1.5 text-left transition hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-[#00703a]/30 sm:px-2"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-raised text-[10px] font-semibold text-neutral-200">
                    {initials}
                  </span>
                  <span className="hidden max-w-40 truncate text-xs text-white lg:inline">{displayName}</span>
                </button>
                {menuOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Fechar menu do usuário"
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-48 rounded-lg border border-line-subtle bg-surface-card p-1 shadow-xl">
                      <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); setAccountPanel('preferences'); }} className="w-full rounded-md px-3 py-2 text-left text-xs text-neutral-300 hover:bg-surface-raised hover:text-white">
                        Preferências
                      </button>
                      <button role="menuitem" type="button" onClick={openAISettings} className="w-full rounded-md px-3 py-2 text-left text-xs text-neutral-300 hover:bg-surface-raised hover:text-white">
                        Chave de IA
                      </button>
                      <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); setAccountPanel('shortcuts'); }} className="w-full rounded-md px-3 py-2 text-left text-xs text-neutral-300 hover:bg-surface-raised hover:text-white">
                        Atalhos
                      </button>
                      <div className="my-1 border-t border-line-subtle" />
                      <button role="menuitem" type="button" onClick={() => { setMenuOpen(false); signOut(); }} className="w-full rounded-md px-3 py-2 text-left text-xs text-neutral-400 hover:bg-surface-raised hover:text-white">
                        Sair
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="rounded-md px-2 py-2 text-xs font-medium text-neutral-300 transition hover:bg-surface-raised hover:text-white"
              >
                Entrar
              </button>
            )}
          </div>
        </div>
      </header>

      {accountPanel && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAccountPanel(null);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="account-panel-title" className="w-full max-w-sm rounded-xl border border-line-subtle bg-surface-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="account-panel-title" className="text-base font-semibold text-white">
                {accountPanel === 'preferences' ? 'Preferências' : 'Atalhos'}
              </h2>
              <button type="button" onClick={() => setAccountPanel(null)} aria-label="Fechar" className="rounded-md px-2 py-1 text-neutral-400 hover:bg-surface-raised hover:text-white">×</button>
            </div>
            {accountPanel === 'preferences' ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-line-subtle pb-3">
                  <span className="text-neutral-300">Aparência</span><span className="text-xs text-neutral-500">Escuro</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-neutral-300">Idioma</span><span className="text-xs text-neutral-500">Português</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between"><span className="text-neutral-300">Buscar ferramenta</span><kbd className="rounded border border-line-default px-1.5 py-0.5 text-xs text-neutral-400">⌘ K</kbd></div>
                <div className="flex items-center justify-between"><span className="text-neutral-300">Fechar menu</span><kbd className="rounded border border-line-default px-1.5 py-0.5 text-xs text-neutral-400">Esc</kbd></div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
