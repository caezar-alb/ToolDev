import React, { useState, useEffect, useCallback } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, AlertTriangle, ExternalLink, HelpCircle } from 'lucide-react';

interface AdBlockGuardProps {
  children: React.ReactNode;
}

export const AdBlockGuard: React.FC<AdBlockGuardProps> = ({ children }) => {
  const [isAdBlockActive, setIsAdBlockActive] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [hasManuallyBypassed, setHasManuallyBypassed] = useState<boolean>(false);
  const [checkCount, setCheckCount] = useState<number>(0);

  const checkAdBlock = useCallback(async () => {
    setIsChecking(true);
    let adBlockDetected = false;

    try {
      // Vector 1: DOM Bait Element
      const bait = document.createElement('div');
      bait.className = 'pub_300x250 pub_300x250m pub_728x90 text-ad textAd text_ad text_ads text-ads text-ad-links banner-ad adsbox adsbygoogle';
      bait.style.position = 'absolute';
      bait.style.left = '-9999px';
      bait.style.top = '-9999px';
      bait.style.width = '1px';
      bait.style.height = '1px';
      bait.innerHTML = '&nbsp;';
      document.body.appendChild(bait);

      // Give browser extensions time to inspect and hide
      await new Promise((r) => setTimeout(r, 80));

      const computedStyle = window.getComputedStyle(bait);
      if (
        computedStyle.display === 'none' ||
        computedStyle.visibility === 'hidden' ||
        bait.offsetParent === null ||
        bait.offsetHeight === 0 ||
        bait.offsetWidth === 0
      ) {
        adBlockDetected = true;
      }

      if (bait.parentNode) {
        document.body.removeChild(bait);
      }

      // Vector 2: Ad Script Request Probe
      if (!adBlockDetected) {
        try {
          const request = new Request(
            'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
            { method: 'HEAD', mode: 'no-cors' }
          );
          await fetch(request);
        } catch {
          // Blocked by network rule / adblock filter list
          adBlockDetected = true;
        }
      }
    } catch {
      adBlockDetected = true;
    }

    setIsAdBlockActive(adBlockDetected);
    setIsChecking(false);
  }, []);

  useEffect(() => {
    checkAdBlock();
  }, [checkAdBlock, checkCount]);

  // If user is allowed through or bypassed
  if (!isAdBlockActive || hasManuallyBypassed) {
    return (
      <>
        {children}
        {/* Floating subtle test indicator for developer convenience */}
        <div className="fixed bottom-3 right-3 z-30">
          <button
            onClick={() => {
              setIsAdBlockActive(true);
              setHasManuallyBypassed(false);
            }}
            className="px-2 py-1 text-[11px] bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 rounded shadow backdrop-blur-sm transition-colors"
            title="Testar tela de bloqueio do AdBlock"
          >
            🛡️ Simular AdBlock Ativado
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/95 backdrop-blur-md select-none">
      <div className="relative w-full max-w-lg rounded-2xl border-2 border-rose-500/40 bg-slate-900 p-6 sm:p-8 shadow-2xl text-slate-100 space-y-6 animate-fade-in">
        {/* Top Icon Badge */}
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/30 shrink-0">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-semibold text-rose-400 uppercase tracking-wider">
              Acesso Bloqueado
            </div>
            <h2 className="text-xl font-bold text-white">
              AdBlock Detectado no seu Navegador
            </h2>
          </div>
        </div>

        {/* Reason */}
        <p className="text-xs text-slate-300 leading-relaxed">
          O <strong>ToolDev</strong> é uma ferramenta 100% gratuita que executa todo o processamento localmente no seu computador, sem cobrar mensalidades ou assinaturas. Para manter o serviço online e os servidores ativos, <strong>precisamos que os anúncios não invasivos estejam liberados</strong>.
        </p>

        {/* Steps to Unblock */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
          <div className="font-semibold text-white flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>Como liberar o acesso ao ToolDev:</span>
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 text-slate-300 leading-relaxed">
            <li>
              Clique no ícone da sua extensão de bloqueio (uBlock Origin, AdBlock Plus, Brave Shields, etc.) no canto superior do navegador.
            </li>
            <li>
              Selecione <strong>&quot;Pausar neste site&quot;</strong> ou <strong>&quot;Desativar no ToolDev&quot;</strong>.
            </li>
            <li>
              Clique no botão <strong>&quot;Verificar Novamente&quot;</strong> logo abaixo.
            </li>
          </ol>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          <button
            onClick={() => {
              setCheckCount((c) => c + 1);
            }}
            disabled={isChecking}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-lg transition-all disabled:opacity-50"
          >
            {isChecking ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>Verificar Novamente e Liberar Acesso</span>
          </button>

          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span>Já desativou a extensão?</span>
            <button
              onClick={() => setHasManuallyBypassed(true)}
              className="text-slate-400 hover:text-emerald-400 underline transition-colors"
            >
              Continuar mesmo assim (Liberar acesso)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
