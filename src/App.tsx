/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { AssetOrganizer } from './components/tools/AssetOrganizer.tsx';
import { ImageConverter } from './components/tools/ImageConverter.tsx';
import { BackgroundRemover } from './components/tools/BackgroundRemover.tsx';
import { DevTaskList } from './components/workspace/DevTaskList.tsx';
import { DevUtilitiesHub } from './components/tools/DevUtilitiesHub.tsx';
import { QrGenerator } from './components/tools/QrGenerator.tsx';
import { ErrorExplainer } from './components/tools/ErrorExplainer.tsx';
import { ImageToCodeBuilder } from './components/tools/ImageToCodeBuilder.tsx';
import { ForgeDashboard } from './components/dashboard/ForgeDashboard.tsx';
import { AdBlockGuard } from './components/adblock/AdBlockGuard.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';
import { AiToolAuthGate } from './components/auth/AiToolAuthGate.tsx';
import {
  getRouteByPath,
  getRouteById,
  updatePageSeo,
  TOOL_ROUTES,
} from './utils/seoRoutes.ts';

export default function App() {
  // Resolve initial tab from current browser URL path for direct SEO landing
  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const initialRoute = getRouteByPath(window.location.pathname);
      // Canonicalize alias URLs in the browser address bar
      if (
        window.location.pathname !== initialRoute.canonicalPath &&
        initialRoute.id !== 'dashboard'
      ) {
        window.history.replaceState(
          { tab: initialRoute.id },
          '',
          initialRoute.canonicalPath
        );
      }
      updatePageSeo(initialRoute);
      return initialRoute.id;
    }
    return 'dashboard';
  });

  const [sharedFileForOrganizer, setSharedFileForOrganizer] = useState<File | null>(null);
  const [sharedFileForRemover, setSharedFileForRemover] = useState<File | null>(null);

  // Atmospheric Neon Glow State
  const [isGlowActive, setIsGlowActive] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('forgedev_glow');
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  // Handle browser back and forward button navigation (popstate)
  useEffect(() => {
    const handlePopState = () => {
      const route = getRouteByPath(window.location.pathname);
      setCurrentTab(route.id);
      updatePageSeo(route);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectTab = (tab: string, pushHistory: boolean = true) => {
    const route = getRouteById(tab);
    setCurrentTab(route.id);
    updatePageSeo(route);

    if (pushHistory && typeof window !== 'undefined') {
      if (window.location.pathname !== route.canonicalPath) {
        window.history.pushState({ tab: route.id }, '', route.canonicalPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendFileToOrganizer = (file: File) => {
    setSharedFileForOrganizer(file);
    handleSelectTab('organizer');
  };

  const handleSendFileToRemover = (file: File) => {
    setSharedFileForRemover(file);
    handleSelectTab('remover');
  };

  const currentRoute = getRouteById(currentTab);

  return (
    <AuthProvider>
      <AdBlockGuard>
        <div className="min-h-screen relative flex flex-col bg-[#111111] text-neutral-100 selection:bg-[#00e676]/20 selection:text-[#00e676] transition-colors duration-300">
          {/* Atmospheric Depth Gradients in #111111 and Charcoal Gray */}
          <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
            {/* Top-center radial illumination providing spatial 3D depth */}
            <div
              className={`absolute top-0 left-1/2 -tranneutral-x-1/2 w-[1100px] h-[550px] blur-[60px] transition-all duration-500 ${
                isGlowActive
                  ? 'bg-[radial-gradient(ellipse_at_top,rgba(0,230,118,0.08)_0%,rgba(26,26,26,0.6)_50%,transparent_80%)] opacity-100'
                  : 'bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.03)_0%,rgba(26,26,26,0.4)_50%,transparent_80%)] opacity-70'
              }`}
            />
            {/* Top-right atmospheric aura */}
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

          {/* Top Header with Sign In / Sign Up in top right */}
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
                {/* Back-to-Dashboard Navigation Link with real semantic anchor */}
                <div className="mb-6 flex items-center justify-between border-b border-[#242424] pb-3">
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectTab('dashboard');
                    }}
                    className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider transition-colors group text-neutral-400 hover:text-[#00e676]"
                  >
                    <span className="text-base group-hover:-tranneutral-x-1 transition-transform">←</span>
                    <span>Voltar para o Painel</span>
                  </a>
                  <div className="text-[11px] font-mono tracking-wider font-semibold flex items-center gap-1.5 text-[#00e676]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00e676] animate-pulse" />
                    <span>ForgeDev</span>
                    <span className="text-neutral-500">·</span>
                    <span className="text-neutral-300 font-mono text-[10px]">
                      {currentRoute.canonicalPath}
                    </span>
                  </div>
                </div>

                {/* AI Tools guarded with mandatory login */}
                {currentTab === 'ui-builder' && (
                  <AiToolAuthGate
                    toolName="Gerador de Interfaces (UI)"
                    toolDescription="Transforme capturas de tela e prompts em código HTML, CSS e JavaScript funcional"
                  >
                    <ImageToCodeBuilder />
                  </AiToolAuthGate>
                )}

                {currentTab === 'errors' && (
                  <AiToolAuthGate
                    toolName="Explicador de Erros & IA Dev"
                    toolDescription="Diagnostique mensagens de erro e gere soluções automáticas estruturadas com IA"
                  >
                    <ErrorExplainer />
                  </AiToolAuthGate>
                )}

                {/* 100% Local tools (Free and unblocked) */}
                {currentTab === 'remover' && (
                  <BackgroundRemover
                    onSendToOrganizer={handleSendFileToOrganizer}
                    initialFile={sharedFileForRemover}
                  />
                )}

                {currentTab === 'qr' && <QrGenerator />}

                {currentTab === 'organizer' && (
                  <AssetOrganizer externalFile={sharedFileForOrganizer} />
                )}

                {currentTab === 'converter' && <ImageConverter />}

                {currentTab === 'kanban' && <DevTaskList />}

                {currentTab === 'utilities' && <DevUtilitiesHub />}
              </div>
            )}
          </main>

          {/* Footer with SEO-friendly links */}
          <Footer onSelectTab={handleSelectTab} />

          {/* Global Auth Modal for Login and Registration */}
          <AuthModal />
        </div>
      </AdBlockGuard>
    </AuthProvider>
  );
}
