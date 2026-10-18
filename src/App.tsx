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
import { SeoArticleSection } from './components/seo/SeoArticleSection.tsx';
import { RpmCalculatorModal } from './components/monetization/RpmCalculatorModal.tsx';
import { AdBlockGuard } from './components/adblock/AdBlockGuard.tsx';
import { ShieldCheck, Kanban, Split } from 'lucide-react';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('organizer');
  const [isRpmModalOpen, setIsRpmModalOpen] = useState<boolean>(false);
  const [sharedFileForOrganizer, setSharedFileForOrganizer] = useState<File | null>(null);

  const handleSelectTab = (tab: string) => {
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendFileToOrganizer = (file: File) => {
    setSharedFileForOrganizer(file);
    setCurrentTab('organizer');
  };

  return (
    <AdBlockGuard>
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500/20 selection:text-emerald-300">
        {/* Top Bar Navigation (Strict 3-zone Top Bar Contract) */}
        <Header
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onOpenRpmCalculator={() => setIsRpmModalOpen(true)}
        />

        {/* Sleek Minimal Ribbon */}
        <div className="bg-slate-900/40 border-b border-slate-800/60 py-1.5 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-slate-400 text-xs">
            <div className="flex items-center gap-1.5 text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Processamento 100% local no seu navegador • Seguro e privado</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                onClick={() => handleSelectTab('kanban')}
                className="hover:text-emerald-400 text-slate-300 transition-colors flex items-center gap-1"
              >
                <Kanban className="h-3.5 w-3.5 text-emerald-400" />
                <span>Kanban</span>
              </button>
              <span className="text-slate-700">•</span>
              <button
                onClick={() => handleSelectTab('workspace')}
                className="hover:text-emerald-400 text-slate-300 transition-colors flex items-center gap-1"
              >
                <Split className="h-3.5 w-3.5 text-slate-400" />
                <span>Tela Dividida</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          {currentTab === 'organizer' && (
            <AssetOrganizer externalFile={sharedFileForOrganizer} />
          )}

          {currentTab === 'kanban' && <DevTaskList />}

          {currentTab === 'converter' && <ImageConverter />}

          {currentTab === 'remover' && (
            <BackgroundRemover onSendToOrganizer={handleSendFileToOrganizer} />
          )}

          {currentTab === 'workspace' && <DevWorkspace />}

          {currentTab === 'utilities' && <DevUtilitiesHub />}

          {/* Rich SEO Content, Guidelines & FAQ */}
          <SeoArticleSection activeTool={currentTab} onSelectTab={handleSelectTab} />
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
