/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect } from 'react';
import { Header } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { ForgeDashboard } from './components/dashboard/ForgeDashboard.tsx';
import { AdBlockGuard } from './components/adblock/AdBlockGuard.tsx';
import { PrivacyAcceptanceGate } from './components/auth/PrivacyAcceptanceGate.tsx';
import { PrivacyPolicy } from './components/legal/PrivacyPolicy.tsx';
import { AIKeyHelp } from './components/ai/AIKeyHelp.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';

const ImageConverter = lazy(async () => ({ default: (await import('./components/tools/ImageConverter.tsx')).ImageConverter }));
const BackgroundRemover = lazy(async () => ({ default: (await import('./components/tools/BackgroundRemover.tsx')).BackgroundRemover }));
const DevTaskList = lazy(async () => ({ default: (await import('./components/workspace/DevTaskList.tsx')).DevTaskList }));
const DevUtilitiesHub = lazy(async () => ({ default: (await import('./components/tools/DevUtilitiesHub.tsx')).DevUtilitiesHub }));
const QrGenerator = lazy(async () => ({ default: (await import('./components/tools/QrGenerator.tsx')).QrGenerator }));
const ImageToCodeBuilder = lazy(async () => ({ default: (await import('./components/tools/ImageToCodeBuilder.tsx')).ImageToCodeBuilder }));
const ProofLoop = lazy(async () => ({ default: (await import('./components/tools/ProofLoop.tsx')).ProofLoop }));
import {
  getRouteByPath,
  getRouteById,
  updatePageSeo,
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

  // Prevent ghost dragging of text, logos, and images (preserving HTML5 drag for Kanban cards)
  useEffect(() => {
    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Allow dragging only if the element or its parent explicitly has draggable="true"
      if (target.closest && target.closest('[draggable="true"]')) {
        return;
      }
      e.preventDefault();
    };

    window.addEventListener('dragstart', handleDragStart, { capture: true });
    return () => {
      window.removeEventListener('dragstart', handleDragStart, { capture: true });
    };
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

  return (
    <AuthProvider>
      <AdBlockGuard>
        <div className="min-h-screen relative flex flex-col bg-[#111111] text-neutral-100 selection:bg-[#00e676]/20 selection:text-[#00e676]">
          {/* Top Header with Sign In / Sign Up in top right */}
          <Header
            currentTab={currentTab}
            onSelectTab={handleSelectTab}
            />

          {/* Main Content Viewport */}
          <main className="flex-1 w-full mx-auto relative z-10">
            {currentTab === 'dashboard' && (
              <ForgeDashboard onSelectTab={handleSelectTab} />
            )}

            <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-center text-sm text-neutral-500" role="status">Carregando ferramenta…</div>}>
              {currentTab !== 'dashboard' && (
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="mb-5">
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectTab('dashboard');
                    }}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-500 transition-colors hover:text-[#00e676]"
                  >
                    <span className="text-base">←</span>
                    <span>Voltar ao início</span>
                  </a>
                </div>

                {/* Ferramentas de IA públicas: autenticação solicitada somente ao iniciar uma geração. */}
                {currentTab === 'ui-builder' && <ImageToCodeBuilder />}

                {currentTab === 'qr' && <QrGenerator />}

                {currentTab === 'converter' && <ImageConverter />}

                {currentTab === 'background-remover' && <BackgroundRemover />}

                {currentTab === 'kanban' && <DevTaskList />}

                {currentTab === 'utilities' && <DevUtilitiesHub />}

                {currentTab === 'proofloop' && <ProofLoop />}

                {currentTab === 'privacy' && <PrivacyPolicy />}

                {currentTab === 'ai-help' && <AIKeyHelp />}
                </div>
              )}
            </Suspense>
          </main>

          {/* Footer with SEO-friendly links */}
          <Footer onSelectTab={handleSelectTab} />

          {/* Global Auth Modal for Login and Registration */}
          <AuthModal />
          <PrivacyAcceptanceGate />
        </div>
      </AdBlockGuard>
    </AuthProvider>
  );
}
