/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Header } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { AssetOrganizer } from './components/tools/AssetOrganizer.tsx';
import { ImageConverter } from './components/tools/ImageConverter.tsx';
import { BackgroundRemover } from './components/tools/BackgroundRemover.tsx';
import { DevWorkspace } from './components/workspace/DevWorkspace.tsx';
import { DevTaskList } from './components/workspace/DevTaskList.tsx';
import { DevUtilitiesHub } from './components/tools/DevUtilitiesHub.tsx';
import { QrGenerator } from './components/tools/QrGenerator.tsx';
import { ErrorExplainer } from './components/tools/ErrorExplainer.tsx';
import { ImageToCodeBuilder } from './components/tools/ImageToCodeBuilder.tsx';
import { ForgeDashboard } from './components/dashboard/ForgeDashboard.tsx';
import { SeoArticleSection } from './components/seo/SeoArticleSection.tsx';
import { RpmCalculatorModal } from './components/monetization/RpmCalculatorModal.tsx';
import { AdBlockGuard } from './components/adblock/AdBlockGuard.tsx';
import { ShieldCheck, Kanban, Split, Home } from 'lucide-react';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [isRpmModalOpen, setIsRpmModalOpen] = useState<boolean>(false);
  const [sharedFileForOrganizer, setSharedFileForOrganizer] = useState<File | null>(null);
  const [sharedFileForRemover, setSharedFileForRemover] = useState<File | null>(null);

  // Atmospheric Neon Glow State (without color inversion)
  const [isGlowActive, setIsGlowActive] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('forgedev_glow');
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleGlow = () => {
    setIsGlowActive((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('forgedev_glow', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSelectTab = (tab: string) => {
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendFileToOrganizer = (file: File) => {
    setSharedFileForOrganizer(file);
    setCurrentTab('organizer');
  };

  const handleSendFileToRemover = (file: File) => {
    setSharedFileForRemover(file);
    setCurrentTab('remover');
  };

  return (
    <AdBlockGuard>
      <div className="min-h-screen relative flex flex-col bg-[#111111] text-neutral-100 selection:bg-[#00e676]/20 selection:text-[#00e676] transition-colors duration-300">
        {/* Atmospheric Depth Gradients in #111111 and Charcoal Gray */}
        <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
          {/* Top-center radial illumination providing spatial 3D depth */}
          <div
            className={`absolute top-0 left-1/2 -translate-x-1/2 w-[1100px] h-[550px] blur-[60px] transition-all duration-500 ${
              isGlowActive
                ? 'bg-[radial-gradient(ellipse_at_top,rgba(0,230,118,0.08)_0%,rgba(26,26,26,0.6)_50%,transparent_80%)] opacity-100'
                : 'bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03)_0%,rgba(26,26,26,0.4)_50%,transparent_80%)] opacity-70'
            }`}
          />
          {/* Top-right atmospheric aura matching ForgeDev artwork */}
          <div
            className={`absolute top-0 right-0 w-[600px] h-[600px] rounded-full blur-[110px] transition-all duration-500 ${
              isGlowActive
                ? 'bg-[radial-gradient(circle,rgba(0,230,118,0.06)_0%,transparent_75%)] opacity-100'
                : 'opacity-0'
            }`}
          />
          {/* Bottom subtle grounding vignette for dark depth */}
          <div className="absolute bottom-0 inset-x-0 h-96 bg-gradient-to-t from-[#0a0a0a] via-[#111111]/60 to-transparent" />
        </div>

        {/* Top Header matching exact screenshot (ForgeDev + Centered Hammer) */}
        <Header
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          isGlowActive={isGlowActive}
        />

        {/* Main Content Viewport */}
        <main className="flex-1 w-full mx-auto relative z-10">
          {currentTab === 'dashboard' && (
            <ForgeDashboard onSelectTab={handleSelectTab} isGlowActive={isGlowActive} />
          )}

          {currentTab !== 'dashboard' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
              {/* Single Back-to-Dashboard Navigation Link */}
              <div className="mb-6 flex items-center justify-between border-b border-[#242424] pb-3">
                <button
                  onClick={() => handleSelectTab('dashboard')}
                  className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider transition-colors group text-neutral-400 hover:text-[#00e676]"
                >
                  <span className="text-base group-hover:-translate-x-1 transition-transform">←</span>
                  <span>Voltar para o Painel</span>
                </button>
                <div className="text-[11px] font-mono uppercase tracking-widest font-semibold flex items-center gap-1.5 text-[#00e676]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00e676] animate-pulse" />
                  ForgeDev / {currentTab}
                </div>
              </div>

              {currentTab === 'remover' && (
                <BackgroundRemover
                  onSendToOrganizer={handleSendFileToOrganizer}
                  initialFile={sharedFileForRemover}
                />
              )}

              {currentTab === 'qr' && <QrGenerator />}

              {currentTab === 'errors' && <ErrorExplainer />}

              {currentTab === 'ui-builder' && <ImageToCodeBuilder />}

              {currentTab === 'organizer' && (
                <AssetOrganizer externalFile={sharedFileForOrganizer} />
              )}

              {currentTab === 'kanban' && <DevTaskList />}

              {currentTab === 'converter' && <ImageConverter />}

              {currentTab === 'workspace' && <DevWorkspace />}

              {currentTab === 'utilities' && <DevUtilitiesHub />}
            </div>
          )}

          {/* Rich SEO Content, Guidelines & FAQ */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SeoArticleSection activeTool={currentTab} onSelectTab={handleSelectTab} />
          </div>
        </main>

        {/* Footer */}
        <Footer
          onSelectTab={handleSelectTab}
          onOpenRpmCalculator={() => setIsRpmModalOpen(true)}
        />

        {/* RPM & Monetization Simulator Modal */}
        <RpmCalculatorModal
          isOpen={isRpmModalOpen}
          onClose={() => setIsRpmModalOpen(false)}
        />
      </div>
    </AdBlockGuard>
  );
}
