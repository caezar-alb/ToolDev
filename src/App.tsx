/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/layout/Header.tsx';
import type { DashboardSection } from './components/layout/Header.tsx';
import { Footer } from './components/layout/Footer.tsx';
import { ForgeDashboard } from './components/dashboard/ForgeDashboard.tsx';
import { AdBlockGuard } from './components/adblock/AdBlockGuard.tsx';
import { PrivacyAcceptanceGate } from './components/auth/PrivacyAcceptanceGate.tsx';
import { PrivacyPolicy } from './components/legal/PrivacyPolicy.tsx';
import { AIKeyHelp } from './components/ai/AIKeyHelp.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';
import { AnalyticsConsent } from './components/analytics/AnalyticsConsent.tsx';
import { trackAnalyticsEvent, trackToolEvent } from './utils/analytics.ts';

const ImageConverter = lazy(async () => ({ default: (await import('./components/tools/ImageConverter.tsx')).ImageConverter }));
const BackgroundRemover = lazy(async () => ({ default: (await import('./components/tools/BackgroundRemover.tsx')).BackgroundRemover }));
const DevTaskList = lazy(async () => ({ default: (await import('./components/workspace/DevTaskList.tsx')).DevTaskList }));
const DevUtilitiesHub = lazy(async () => ({ default: (await import('./components/tools/DevUtilitiesHub.tsx')).DevUtilitiesHub }));
const QrGenerator = lazy(async () => ({ default: (await import('./components/tools/QrGenerator.tsx')).QrGenerator }));
const Council = lazy(async () => ({ default: (await import('./components/tools/Council.tsx')).Council }));
const ImageToCodeBuilder = lazy(async () => ({ default: (await import('./components/tools/ImageToCodeBuilder.tsx')).ImageToCodeBuilder }));
const TRACKED_TOOL_TABS = new Set(['ui-builder', 'kanban', 'qr', 'converter', 'background-remover', 'utilities', 'council']);
const TOOL_ANALYTICS_NAMES: Record<string, string> = {
  'ui-builder': 'Gerador de interfaces',
  kanban: 'Quadro de tarefas',
  qr: 'Gerador de QR Code',
  converter: 'Conversor de imagens',
  'background-remover': 'Removedor de fundo',
  utilities: 'Utilitários do desenvolvedor',
  council: 'Salão do Júri',
};
type CouncilExitProtection = { active: boolean; downloadPdf: () => Promise<void> };
import {
  getRouteByPath,
  getRouteById,
  updatePageSeo,
  updateNotFoundSeo,
} from './utils/seoRoutes.ts';

export default function App() {
  // Resolve initial tab from current browser URL path for direct SEO landing
  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const initialRoute = getRouteByPath(window.location.pathname);
      if (!initialRoute) {
        updateNotFoundSeo();
        return 'not-found';
      }
      // Canonicalize alias URLs in the browser address bar
      if (window.location.pathname !== initialRoute.canonicalPath) {
        window.history.replaceState(
          { tab: initialRoute.id },
          '',
          `${initialRoute.canonicalPath}${window.location.search}${window.location.hash}`
        );
      }
      updatePageSeo(initialRoute);
      return initialRoute.id;
    }
    return 'dashboard';
  });
  const [activeSection, setActiveSection] = useState<DashboardSection>('tools');
  const [recentToolIds, setRecentToolIds] = useState<string[]>([]);
  const [aiSettingsOpen, setAISettingsOpen] = useState(false);
  const [exitConfirmationOpen, setExitConfirmationOpen] = useState(false);
  const [exitDownloadError, setExitDownloadError] = useState('');
  const [exitDownloadPending, setExitDownloadPending] = useState(false);
  const currentTabRef = useRef(currentTab);
  const exitProtectionRef = useRef<CouncilExitProtection | null>(null);
  const pendingNavigationRef = useRef<(() => void) | null>(null);
  const modalOpenRef = useRef(false);
  const bypassNextPopStateRef = useRef(false);

  currentTabRef.current = currentTab;

  const publishCouncilExitProtection = useCallback((protection: CouncilExitProtection | null) => {
    exitProtectionRef.current = protection;
  }, []);

  const performTabSelection = useCallback((tab: string, pushHistory: boolean = true) => {
    const route = getRouteById(tab);
    currentTabRef.current = route.id;
    setCurrentTab(route.id);
    updatePageSeo(route);
    if (TRACKED_TOOL_TABS.has(route.id)) {
      setRecentToolIds((recent) => [route.id, ...recent.filter((id) => id !== route.id)].slice(0, 6));
      setActiveSection('tools');
    }

    if (pushHistory && typeof window !== 'undefined') {
      if (window.location.pathname !== route.canonicalPath) {
        window.history.pushState({ tab: route.id }, '', route.canonicalPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const requestTabSelection = useCallback((tab: string, pushHistory: boolean = true) => {
    const route = getRouteById(tab);
    if (
      currentTabRef.current === 'council' &&
      route.id !== 'council' &&
      exitProtectionRef.current?.active
    ) {
      pendingNavigationRef.current = () => performTabSelection(route.id, pushHistory);
      setExitDownloadError('');
      modalOpenRef.current = true;
      setExitConfirmationOpen(true);
      return;
    }
    performTabSelection(route.id, pushHistory);
  }, [performTabSelection]);

  const cancelExitConfirmation = useCallback(() => {
    pendingNavigationRef.current = null;
    modalOpenRef.current = false;
    setExitDownloadError('');
    setExitConfirmationOpen(false);
  }, []);

  const continuePendingNavigation = useCallback(() => {
    const continueNavigation = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    modalOpenRef.current = false;
    setExitDownloadError('');
    setExitConfirmationOpen(false);
    continueNavigation?.();
  }, []);

  const downloadAndContinue = useCallback(async () => {
    if (exitDownloadPending) return;
    setExitDownloadPending(true);
    try {
      const protection = exitProtectionRef.current;
      if (!protection?.active) throw new Error('A avaliação não está disponível para exportação.');
      await protection.downloadPdf();
      continuePendingNavigation();
    } catch {
      setExitDownloadError('Não foi possível gerar ou iniciar o download do PDF. A avaliação foi preservada.');
    } finally {
      setExitDownloadPending(false);
    }
  }, [continuePendingNavigation, exitDownloadPending]);

  const handleSelectTab = requestTabSelection;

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

  const handleSelectSection = (section: DashboardSection) => {
    if (currentTabRef.current !== 'dashboard') {
      const dashboardRoute = getRouteById('dashboard');
      if (currentTabRef.current === 'council' && exitProtectionRef.current?.active) {
        pendingNavigationRef.current = () => {
          setActiveSection(section);
          performTabSelection(dashboardRoute.id);
        };
        setExitDownloadError('');
        modalOpenRef.current = true;
        setExitConfirmationOpen(true);
        return;
      }
      setActiveSection(section);
      performTabSelection(dashboardRoute.id);
      return;
    }
    setActiveSection(section);
  };

  useEffect(() => {
    const toolName = TOOL_ANALYTICS_NAMES[currentTab];
    if (toolName) trackToolEvent('tool_open', currentTab, toolName);
  }, [currentTab]);

  useEffect(() => {
    const handleAnalyticsConsent = (event: Event) => {
      const granted = (event as CustomEvent<{ granted?: boolean }>).detail?.granted;
      if (!granted) return;
      trackAnalyticsEvent('page_view', {
        page_title: document.title,
        page_location: window.location.origin + window.location.pathname,
        page_path: window.location.pathname,
      });
      const toolName = TOOL_ANALYTICS_NAMES[currentTab];
      if (toolName) trackToolEvent('tool_open', currentTab, toolName);
    };
    window.addEventListener('temper:analytics-consent-changed', handleAnalyticsConsent);
    return () => window.removeEventListener('temper:analytics-consent-changed', handleAnalyticsConsent);
  }, [currentTab]);

  useEffect(() => {
    const handlePopState = () => {
      const route = getRouteByPath(window.location.pathname);
      const tabId = route?.id || 'not-found';
      if (bypassNextPopStateRef.current) {
        bypassNextPopStateRef.current = false;
        currentTabRef.current = tabId;
        setCurrentTab(tabId);
        if (route) updatePageSeo(route);
        else updateNotFoundSeo();
        return;
      }

      if (currentTabRef.current === 'council' && tabId !== 'council' && exitProtectionRef.current?.active) {
        if (!modalOpenRef.current) {
          pendingNavigationRef.current = () => {
            bypassNextPopStateRef.current = true;
            window.history.back();
          };
          setExitDownloadError('');
          modalOpenRef.current = true;
          setExitConfirmationOpen(true);
        }
        window.history.pushState({ tab: 'council' }, '', getRouteById('council').canonicalPath);
        return;
      }

      currentTabRef.current = tabId;
      setCurrentTab(tabId);
      if (route) updatePageSeo(route);
      else updateNotFoundSeo();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!exitConfirmationOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancelExitConfirmation();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [cancelExitConfirmation, exitConfirmationOpen]);

  return (
    <AuthProvider>
      <AdBlockGuard>
        <div className="forge-app min-h-screen relative flex flex-col bg-transparent text-neutral-100 selection:bg-[#00703a]/20 selection:text-[#00703a]">
          {/* Top Header with Sign In / Sign Up in top right */}
          <Header
            currentTab={currentTab}
            activeSection={activeSection}
            aiSettingsOpen={aiSettingsOpen}
            onAISettingsChange={setAISettingsOpen}
            onSelectSection={handleSelectSection}
            onSelectTab={handleSelectTab}
          />

          {/* Main Content Viewport */}
          <main className="relative isolate flex-1 mx-auto w-full">
            <div className="relative z-10 w-full">
              {currentTab === 'dashboard' && (
                <ForgeDashboard
                  activeSection={activeSection}
                  recentToolIds={recentToolIds}
                  onSelectTab={handleSelectTab}
                  aiSettingsOpen={aiSettingsOpen}
                  onAISettingsChange={setAISettingsOpen}
                />
              )}

              {currentTab === 'not-found' && (
                <section className="mx-auto flex min-h-[50vh] max-w-3xl flex-col items-center justify-center px-4 py-16 text-center" aria-labelledby="not-found-title">
                  <p className="text-sm font-semibold text-neutral-500">Erro 404</p>
                  <h1 id="not-found-title" className="mt-3 text-3xl font-bold text-white">Página não encontrada</h1>
                  <p className="mt-3 text-sm text-neutral-400">O endereço solicitado não corresponde a uma página disponível.</p>
                  <a href="/" onClick={(event) => { event.preventDefault(); handleSelectTab('dashboard'); }} className="mt-6 rounded-lg bg-[#00703a] px-4 py-2.5 text-sm font-semibold text-white">
                    Voltar ao início
                  </a>
                </section>
              )}

              <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-center text-sm text-neutral-500" role="status">Carregando ferramenta…</div>}>
                {currentTab !== 'dashboard' && currentTab !== 'not-found' && (
                  <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
                  <div className="mb-5">
                    <a
                      href="/"
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelectTab('dashboard');
                      }}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-500 transition-colors hover:text-[#00703a]"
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

                  {currentTab === 'council' && <Council onExitProtectionChange={publishCouncilExitProtection} />}

                  {currentTab === 'privacy' && <PrivacyPolicy />}

                  {currentTab === 'ai-help' && <AIKeyHelp />}
                  </div>
                )}
              </Suspense>
            </div>
          </main>

          {/* Footer with SEO-friendly links */}
          <Footer onSelectTab={handleSelectTab} />

          {/* Global Auth Modal for Login and Registration */}
          <AuthModal />
          <PrivacyAcceptanceGate />
          <AnalyticsConsent />
          {exitConfirmationOpen && (
            <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4">
              <section role="dialog" aria-modal="true" aria-labelledby="council-exit-title" aria-describedby="council-exit-message" className="w-full max-w-md rounded-2xl border border-line-default bg-surface-card p-6 shadow-2xl">
                <h2 id="council-exit-title" className="text-xl font-semibold text-white">Sair do Salão do Júri?</h2>
                <p id="council-exit-message" className="mt-3 text-sm leading-6 text-neutral-300">
                  Esta avaliação será perdida ao sair da ferramenta. Deseja baixar uma cópia antes de continuar?
                </p>
                {exitDownloadError && <p role="alert" className="mt-3 text-sm text-red-200">{exitDownloadError}</p>}
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={continuePendingNavigation} className="min-h-11 rounded-lg border border-line-default px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a]">OK</button>
                  <button type="button" onClick={cancelExitConfirmation} autoFocus className="min-h-11 rounded-lg border border-line-default px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a]">Cancelar</button>
                  <button type="button" onClick={() => void downloadAndContinue()} disabled={exitDownloadPending} className="min-h-11 rounded-lg bg-[#00703a] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#00703a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a] disabled:cursor-wait disabled:opacity-70">Fazer download</button>
                </div>
              </section>
            </div>
          )}
        </div>
      </AdBlockGuard>
    </AuthProvider>
  );
}
