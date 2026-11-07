import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  Lock,
  Bot,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

interface AdBlockGuardProps {
  children: React.ReactNode;
}

// Built-in browser/adblock guides
const ADBLOCK_GUIDES = [
  {
    name: 'uBlock Origin',
    icon: '🛡️',
    steps: [
      'Clique no ícone vermelho do uBlock Origin na barra de extensões.',
      'Clique no grande botão azul circular (Desativar para este site).',
      'Clique no botão verde "Verificar Novamente" abaixo ou recarregue a página.',
    ],
  },
  {
    name: 'Brave Shields',
    icon: '🦁',
    steps: [
      'Clique no ícone de leão do Brave Shields à direita da barra de URL.',
      'Mude a chave de "Proteções estão ATIVADAS" para "DESATIVADAS".',
      'A página recarregará automaticamente liberando o acesso total.',
    ],
  },
  {
    name: 'AdGuard / AdBlock',
    icon: '🛑',
    steps: [
      'Clique no ícone do AdBlock/AdGuard no canto superior do navegador.',
      'Selecione "Pausar neste site" ou "Não executar em páginas deste domínio".',
      'Clique em "Verificar Novamente" para liberar o acesso.',
    ],
  },
  {
    name: 'Opera / Opera GX',
    icon: '⭕',
    steps: [
      'Clique no ícone de escudo na barra de endereços (ao lado do cadeado).',
      'Desmarque a opção "Bloquear anúncios" para este site.',
      'Clique em "Verificar Novamente" logo abaixo.',
    ],
  },
];

// Offline AI Adblock Knowledge Q&A (Zero external API, zero keys, 100% client-side)
const OFFLINE_ADBLOCK_AI_QA: Record<string, string> = {
  brave:
    'No Brave Browser, o bloqueador é nativo (Brave Shields). Para desativar: clique no ícone do Leão na barra de endereços (à direita da URL) e desative a chave "Shields UP / Proteções ativadas". O ForgeDevWorks é 100% seguro e roda todo o código no seu próprio computador.',
  ublock:
    'No uBlock Origin: abra a extensão clicando no ícone do escudo vermelho no navegador. Clique no grande botão circular azul de liga/desliga. Ele ficará cinza para este domínio. Em seguida, clique em "Verificar Novamente".',
  adguard:
    'No AdGuard: abra a extensão e desative a chave de proteção para o site, ou adicione o domínio à lista de permissões (whitelist). O bloqueio é liberado instantaneamente.',
  whitelist:
    'Para colocar na Whitelist permanente: abra seu bloqueador de anúncios, acesse "Configurações" ou "Lista de Permissões" (Whitelist) e adicione o endereço do site. Assim você nunca mais precisará desativá-lo manualmente.',
  persistente:
    'Se você não usa adblock ou já desativou e o aviso apareceu por engano, você pode simplesmente clicar no botão "Não estou usando AdBlock (Continuar para as Ferramentas)" abaixo para acessar imediatamente.',
  motivo:
    'O ForgeDevWorks é gratuito e processa imagens e utilitários localmente no seu computador sem cobrar assinaturas. A liberação de anúncios leves é a única forma de custear a hospedagem e a manutenção contínua das ferramentas.',
};

export const AdBlockGuard: React.FC<AdBlockGuardProps> = ({ children }) => {
  // Check if previously dismissed in this browser session
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('forgedev_adblock_dismissed') === 'true';
    } catch {
      return false;
    }
  });

  const [isAdBlockActive, setIsAdBlockActive] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(true);
  const [activeGuideTab, setActiveGuideTab] = useState<number>(0);
  const [aiQuestion, setAiQuestion] = useState<string>('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);

  // Reliable AdBlock Detection Engine without False Positives
  const runDetection = useCallback(async (): Promise<boolean> => {
    // If the user already confirmed in this session that they don't have adblock, don't block them
    try {
      if (sessionStorage.getItem('forgedev_adblock_dismissed') === 'true') {
        return false;
      }
    } catch {
      // ignore storage errors
    }

    let detected = false;

    // Vector 1: DOM Cosmetic Bait Element
    // We create a visible element styled off-screen using position: absolute (NEVER position: fixed)
    // NOTE: position: fixed elements always have offsetParent === null per W3C specification, which caused 100% false positives previously.
    try {
      const bait = document.createElement('div');
      bait.id = 'ad-banner-top';
      bait.className =
        'pub_300x250 pub_300x250m pub_728x90 text-ad textAd text_ad text_ads banner-ad adsbox adsbygoogle ad-placement advertisement ad_unit';
      
      bait.style.setProperty('position', 'absolute', 'important');
      bait.style.setProperty('left', '-9999px', 'important');
      bait.style.setProperty('top', '-9999px', 'important');
      bait.style.setProperty('width', '100px', 'important');
      bait.style.setProperty('height', '100px', 'important');
      bait.style.setProperty('display', 'block', 'important');
      bait.style.setProperty('pointer-events', 'none', 'important');
      bait.innerHTML = '&nbsp;';
      document.body.appendChild(bait);

      // Short delay to give extensions time to inject hiding cosmetic stylesheets
      await new Promise((r) => setTimeout(r, 80));

      const style = window.getComputedStyle(bait);
      // AdBlockers like uBlock Origin and AdBlock Plus inject CSS rules (e.g. ##.adsbox { display: none !important; })
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        bait.offsetHeight === 0 ||
        bait.clientHeight === 0
      ) {
        detected = true;
      }

      if (bait.parentNode) {
        document.body.removeChild(bait);
      }
    } catch {
      // If error creating element, do not falsely convict
      detected = false;
    }

    return detected;
  }, []);

  const performCheck = useCallback(async () => {
    if (isDismissed) {
      setIsAdBlockActive(false);
      setIsChecking(false);
      return;
    }

    setIsChecking(true);
    const blocked = await runDetection();
    setIsAdBlockActive(blocked);
    setIsChecking(false);

    // Manage body scroll
    if (blocked && !isDismissed) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
  }, [runDetection, isDismissed]);

  // Initial check on mount
  useEffect(() => {
    performCheck();

    // Re-verify on window focus (user switches back after toggling adblock extension)
    const handleFocus = () => {
      if (!isDismissed) {
        performCheck();
      }
    };

    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.body.style.overflow = '';
    };
  }, [performCheck, isDismissed]);

  // Handle manual confirmation / bypass for users without adblock or who turned it off
  const handleDismiss = () => {
    try {
      sessionStorage.setItem('forgedev_adblock_dismissed', 'true');
    } catch {
      // ignore
    }
    setIsDismissed(true);
    setIsAdBlockActive(false);
    document.body.style.overflow = '';
  };

  // Offline AI Query Handler (100% Client-Side, No External API, Instant)
  const handleAskOfflineAi = (query: string) => {
    setAiQuestion(query);

    const q = query.toLowerCase();
    let answer =
      'Para desbloquear o ForgeDevWorks, basta clicar no ícone do seu bloqueador no topo do navegador e desativá-lo temporariamente para este site. Se você já desativou ou não usa adblock, clique no botão cinza "Não estou usando AdBlock (Continuar)" logo abaixo.';

    if (q.includes('brave') || q.includes('leao') || q.includes('leão')) {
      answer = OFFLINE_ADBLOCK_AI_QA.brave;
    } else if (q.includes('ublock') || q.includes('origin')) {
      answer = OFFLINE_ADBLOCK_AI_QA.ublock;
    } else if (q.includes('adguard') || q.includes('plus')) {
      answer = OFFLINE_ADBLOCK_AI_QA.adguard;
    } else if (q.includes('whitelist') || q.includes('permitir') || q.includes('exceção')) {
      answer = OFFLINE_ADBLOCK_AI_QA.whitelist;
    } else if (
      q.includes('continua') ||
      q.includes('ainda') ||
      q.includes('persiste') ||
      q.includes('desativei') ||
      q.includes('não uso')
    ) {
      answer = OFFLINE_ADBLOCK_AI_QA.persistente;
    } else if (q.includes('por que') || q.includes('motivo') || q.includes('precisa')) {
      answer = OFFLINE_ADBLOCK_AI_QA.motivo;
    }

    setAiAnswer(answer);
  };

  // If no AdBlock is detected or user dismissed, render the app normally
  if (!isAdBlockActive || isDismissed) {
    return <>{children}</>;
  }

  // AdBlock Notice Modal
  return (
    <div
      id="forgedev-adblock-enforcer"
      className="fixed inset-0 z-[999999] flex items-center justify-center p-4 sm:p-6 bg-[#0a0a0a]/95 backdrop-blur-xl select-none overflow-y-auto"
      style={{ isolation: 'isolate' }}
    >
      <div className="relative w-full max-w-2xl rounded-3xl border-2 border-rose-500/40 bg-[#141414] p-6 sm:p-8 shadow-[0_0_80px_rgba(244,63,94,0.2)] text-neutral-100 space-y-6 my-auto animate-fade-in">
        {/* Top Warning Banner */}
        <div className="flex items-start sm:items-center justify-between gap-4 border-b border-[#262626] pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0 shadow-[0_0_20px_rgba(244,63,94,0.3)]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-rose-400 uppercase tracking-widest px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20">
                  Bloqueador Detectado
                </span>
                <span className="text-[10px] font-mono text-neutral-500 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-rose-400" /> Verificação de Acesso
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-1">
                Desative o AdBlock para Acessar o ForgeDevWorks
              </h1>
            </div>
          </div>
        </div>

        {/* Informative Explanation */}
        <div className="text-xs sm:text-sm text-neutral-300 leading-relaxed space-y-2">
          <p>
            O <strong className="text-white">ForgeDevWorks</strong> é uma suíte profissional de utilitários e manipulação de assets{' '}
            <span className="text-[#00e676] font-semibold">100% gratuita</span>, processando tudo localmente no seu navegador.
          </p>
          <p className="text-neutral-400 text-xs">
            Para manter nossos servidores ativos e novas ferramentas em constante evolução sem cobrar assinaturas, pedimos
            a desativação de bloqueadores de anúncios em nosso domínio. Não usamos pop-ups invasivos.
          </p>
        </div>

        {/* Browser Guides Tabs */}
        <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#00e676]" />
              Como desativar no seu navegador:
            </span>
          </div>

          {/* Guide Selector Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ADBLOCK_GUIDES.map((guide, idx) => (
              <button
                key={guide.name}
                onClick={() => setActiveGuideTab(idx)}
                className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  activeGuideTab === idx
                    ? 'bg-[#00e676]/15 text-[#00e676] border border-[#00e676]/40 shadow-[0_0_12px_rgba(0,230,118,0.2)]'
                    : 'bg-[#141414] text-neutral-400 hover:text-white border border-[#242424] hover:bg-[#1f1f1f]'
                }`}
              >
                <span>{guide.icon}</span>
                <span className="truncate">{guide.name}</span>
              </button>
            ))}
          </div>

          {/* Selected Guide Instructions */}
          <div className="p-3.5 rounded-xl bg-[#111111] border border-[#242424] text-xs text-neutral-300">
            <ol className="list-decimal pl-5 space-y-2 leading-relaxed">
              {ADBLOCK_GUIDES[activeGuideTab].steps.map((step, idx) => (
                <li key={idx}>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Offline AI Assistant Section (Zero External API Calls) */}
        <div className="bg-[#181818] border border-[#262626] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#00e676]/10 text-[#00e676] flex items-center justify-center border border-[#00e676]/30">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Assistente Local de Dúvidas
              </span>
            </div>
            <span className="text-[10px] font-mono text-[#00e676] bg-[#00e676]/10 px-2 py-0.5 rounded border border-[#00e676]/20">
              ⚡ Instantâneo & Offline
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => handleAskOfflineAi('Como desativar no Brave?')}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-[#111111] hover:bg-[#222222] text-neutral-300 hover:text-white border border-[#2a2a2a] transition-colors"
            >
              🦁 Desativar no Brave
            </button>
            <button
              onClick={() => handleAskOfflineAi('Como pausar no uBlock Origin?')}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-[#111111] hover:bg-[#222222] text-neutral-300 hover:text-white border border-[#2a2a2a] transition-colors"
            >
              🛡️ Pausar no uBlock
            </button>
            <button
              onClick={() => handleAskOfflineAi('Já desativei mas o aviso ainda continua')}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-[#111111] hover:bg-[#222222] text-neutral-300 hover:text-white border border-[#2a2a2a] transition-colors"
            >
              ❓ Já desativei ou não uso
            </button>
            <button
              onClick={() => handleAskOfflineAi('Por que preciso desativar o adblock?')}
              className="px-2.5 py-1 text-[11px] rounded-lg bg-[#111111] hover:bg-[#222222] text-neutral-300 hover:text-white border border-[#2a2a2a] transition-colors"
            >
              💡 Por que apoiar o site?
            </button>
          </div>

          {aiAnswer && (
            <div className="p-3.5 rounded-xl bg-[#111111] border border-[#00e676]/30 text-xs text-neutral-200 space-y-1">
              <div className="font-bold text-[#00e676] flex items-center gap-1.5 text-[11px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Resposta do Assistente:</span>
              </div>
              <p className="leading-relaxed text-neutral-300">{aiAnswer}</p>
            </div>
          )}
        </div>

        {/* Action Buttons: Primary Re-verify + Secondary Continue for Legitimate Users */}
        <div className="pt-2 space-y-2.5">
          <button
            onClick={performCheck}
            disabled={isChecking}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-6 text-xs sm:text-sm font-black uppercase tracking-wider text-black bg-[#00e676] hover:bg-[#00c853] rounded-2xl shadow-[0_0_25px_rgba(0,230,118,0.35)] transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {isChecking ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            <span>
              {isChecking ? 'Verificando...' : 'Já Desativei / Verificar Novamente'}
            </span>
          </button>

          <button
            onClick={handleDismiss}
            className="w-full flex items-center justify-center gap-2 py-3 px-6 text-xs font-bold text-neutral-300 hover:text-white bg-[#1a1a1a] hover:bg-[#242424] border border-[#333333] hover:border-[#00e676]/40 rounded-2xl transition-all active:scale-[0.98] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-[#00e676]" />
            <span>Não estou usando AdBlock (Continuar para as Ferramentas)</span>
            <ArrowRight className="h-3.5 w-3.5 opacity-60" />
          </button>

          <p className="text-center text-[11px] text-neutral-500 font-mono">
            Obrigado por apoiar o desenvolvimento de ferramentas open dev gratuitas no ForgeDevWorks.
          </p>
        </div>
      </div>
    </div>
  );
};
