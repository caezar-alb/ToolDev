import React from 'react';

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
  return (
    <header className="relative w-full border-b border-[#222222] bg-[#111111]/95 backdrop-blur-md z-40 transition-colors duration-300">
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-10 h-20 sm:h-24 flex items-center justify-between relative">
        {/* Left: ForgeDev Wordmark matching user screenshot */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center text-3xl sm:text-4xl font-black tracking-tight hover:opacity-90 transition-opacity focus:outline-none text-white"
            title="ForgeDev - Voltar ao Painel"
          >
            <span>Forge</span>
            <span className="text-[#00e676]">Dev</span>
          </button>
        </div>

        {/* Center: Centered Hammer Asset straddling the header and hero divider line */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/3 pointer-events-auto">
          <button
            onClick={() => onSelectTab('dashboard')}
            className="group block focus:outline-none"
            title="ForgeDev Home"
          >
            <img
              src="/assets/aistudio/ForgeDev__1_-removebg-preview_24620fc2.png"
              alt="ForgeDev Hammer"
              className={`w-24 sm:w-28 md:w-32 h-auto object-contain transform group-hover:scale-105 group-hover:rotate-[-42deg] transition-all duration-300 ${
                isGlowActive
                  ? 'drop-shadow-[0_0_22px_rgba(0,230,118,0.45)]'
                  : 'drop-shadow-[0_0_12px_rgba(0,0,0,0.8)]'
              }`}
            />
          </button>
        </div>

        {/* Right: Clean minimal status/placeholder without sun icon */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#181818] border border-[#262626] text-[11px] font-mono text-neutral-400">
            <span className="w-2 h-2 rounded-full bg-[#00e676] animate-pulse" />
            <span className="font-semibold text-neutral-300">ForgeDev</span>
            <span className="text-neutral-500">•</span>
            <span>Online</span>
          </div>
        </div>
      </div>
    </header>
  );
};
