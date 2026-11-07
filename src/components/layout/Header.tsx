import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { LogOut, User as UserIcon, Sparkles } from 'lucide-react';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  isGlowActive?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  isGlowActive = true,
}) => {
  const { user, openAuthModal, signOut } = useAuth();
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);

  return (
    <header className="relative w-full border-b border-[#222222] bg-[#111111]/95 backdrop-blur-md z-40 transition-colors duration-300">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 h-20 sm:h-24 flex items-center justify-between relative">
        {/* Left: ForgeDevWorks Logo */}
        <div className="flex items-center gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('dashboard');
            }}
            className="flex items-center hover:opacity-90 transition-opacity focus:outline-none select-none"
            title="ForgeDevWorks - Voltar ao Painel"
          >
            <img
              src="/assets/aistudio/ForgeDrv-removebg-preview_7252c80d.png"
              alt="ForgeDevWorks"
              draggable={false}
              className="h-12 sm:h-16 md:h-18 lg:h-20 max-h-[76px] w-auto object-contain select-none"
            />
          </a>
        </div>

        {/* Center: Centered Hammer Asset */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto hidden md:block">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('dashboard');
            }}
            className="group block focus:outline-none select-none"
            title="ForgeDevWorks Home"
          >
            <img
              src="/assets/aistudio/ForgeDev__1_-removebg-preview_24620fc2.png"
              alt="ForgeDevWorks Hammer"
              draggable={false}
              className={`w-16 sm:w-20 md:w-24 max-h-16 h-auto object-contain select-none transform group-hover:scale-105 group-hover:rotate-[-42deg] transition-all duration-300 ${
                isGlowActive
                  ? 'drop-shadow-[0_0_22px_rgba(0,230,118,0.45)]'
                  : 'drop-shadow-[0_0_12px_rgba(0,0,0,0.8)]'
              }`}
            />
          </a>
        </div>

        {/* Right: Sign In / Sign Up buttons or Logged User Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {user ? (
            <div className="relative">
              <button
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#00e676]/60 transition-all text-left"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Avatar'}
                    className="w-7 h-7 rounded-full object-cover border border-[#00e676]/40"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#242424] text-[#00e676] flex items-center justify-center font-bold text-xs">
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="hidden sm:block">
                  <div className="text-xs font-bold text-white max-w-[130px] truncate leading-tight">
                    {user.displayName || user.email?.split('@')[0]}
                  </div>
                  <div className="text-[10px] text-[#00e676] font-mono leading-none">
                    Logado
                  </div>
                </div>
              </button>

              {/* User Dropdown */}
              {isDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-52 rounded-xl bg-[#161616] border border-[#2a2a2a] p-2 shadow-xl z-40">
                    <div className="px-3 py-2 border-b border-[#242424] mb-1">
                      <div className="text-xs font-bold text-white truncate">
                        {user.displayName || 'Usuário ForgeDevWorks'}
                      </div>
                      <div className="text-[10px] text-neutral-400 truncate">
                        {user.email}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setIsDropdownOpen(false);
                        signOut();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors font-semibold"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sair da conta</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="px-3 sm:px-4 py-2 rounded-xl border border-[#2e2e2e] bg-[#1a1a1a] hover:bg-[#222222] text-xs font-bold uppercase tracking-wider text-neutral-200 transition-all hover:border-neutral-500"
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="px-3 sm:px-4 py-2 rounded-xl bg-[#00e676] hover:bg-[#00c853] text-[#06130b] text-xs font-black uppercase tracking-wider shadow-[0_0_18px_rgba(0,230,118,0.22)] transition-all"
              >
                Criar Conta
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
