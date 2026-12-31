import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  LockKeyhole,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

interface AdBlockGuardProps {
  children: React.ReactNode;
}

type GateState = 'checking' | 'blocked' | 'allowed';
type DetectionIssue = 'cosmetic' | 'network' | 'unavailable' | null;

interface DetectionResult {
  blocked: boolean;
  issue: DetectionIssue;
}

const AD_NETWORK_PROBE =
  'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';

const ADBLOCK_GUIDES = [
  {
    name: 'uBlock Origin',
    steps: [
      'Clique no ícone do uBlock Origin na barra de extensões.',
      'No painel que abrir, clique no botão grande de ligar/desligar para este site.',
      'Volte para esta página. A verificação será refeita automaticamente ou pelo botão abaixo.',
    ],
  },
  {
    name: 'Brave Shields',
    steps: [
      'Clique no ícone do leão ao lado do endereço do site.',
      'Desative o Brave Shields somente para este domínio.',
      'Volte para esta página e aguarde a nova verificação.',
    ],
  },
  {
    name: 'AdGuard / AdBlock',
    steps: [
      'Abra a extensão pelo ícone ao lado da barra de endereço.',
      'Escolha “Pausar neste site” ou “Não executar neste domínio”.',
      'Volte para esta página e clique em “Verificar acesso”.',
    ],
  },
  {
    name: 'Opera / Opera GX',
    steps: [
      'Clique no ícone de bloqueio de anúncios na barra de endereço.',
      'Desative o bloqueio de anúncios para este site.',
      'Volte para esta página e aguarde a verificação.',
    ],
  },
] as const;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

/**
 * Detecta filtros cosméticos comuns. Os elementos ficam fora da área visível,
 * mas mantêm dimensões reais para evitar falsos positivos por position: fixed.
 */
async function detectCosmeticBlocking(): Promise<boolean> {
  if (!document.body) return true;

  const probeDefinitions = [
    {
      id: 'ad-banner-top',
      className: 'adsbox ad-banner ad-placement pub_300x250 pub_300x250m',
    },
    {
      id: 'sponsor-ad-probe',
      className: 'text-ad textAd text_ads advertisement ad-unit sponsored-content',
    },
  ];

  const probes: HTMLDivElement[] = [];

  try {
    for (const definition of probeDefinitions) {
      const probe = document.createElement('div');
      probe.id = definition.id;
      probe.className = definition.className;
      probe.setAttribute('aria-hidden', 'true');
      probe.style.setProperty('position', 'absolute', 'important');
      probe.style.setProperty('left', '-10000px', 'important');
      probe.style.setProperty('top', '0', 'important');
      probe.style.setProperty('width', '300px', 'important');
      probe.style.setProperty('height', '250px', 'important');
      probe.style.setProperty('display', 'block', 'important');
      probe.style.setProperty('visibility', 'visible', 'important');
      probe.style.setProperty('opacity', '1', 'important');
      probe.style.setProperty('pointer-events', 'none', 'important');
      probe.textContent = ' ';
      document.body.appendChild(probe);
      probes.push(probe);
    }

    await wait(140);

    return probes.some((probe) => {
      if (!probe.isConnected) return true;

      const computed = window.getComputedStyle(probe);
      const bounds = probe.getBoundingClientRect();

      return (
        computed.display === 'none' ||
        computed.visibility === 'hidden' ||
        Number(computed.opacity) === 0 ||
        bounds.width < 10 ||
        bounds.height < 10
      );
    });
  } finally {
    probes.forEach((probe) => probe.remove());
  }
}

/**
 * Testa o carregamento de um recurso de anúncios conhecido por listas de
 * bloqueio. A requisição não inclui identificador do usuário nem referrer.
 * Falha/timeout é tratado como "não foi possível liberar", nunca como acesso.
 */
function detectNetworkBlocking(): Promise<boolean> {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    let settled = false;

    const finish = (blocked: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      script.onload = null;
      script.onerror = null;
      script.remove();
      resolve(blocked);
    };

    const timeout = window.setTimeout(() => finish(true), 4500);

    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = `${AD_NETWORK_PROBE}?forgedev_check=${Date.now()}`;
    script.onload = () => finish(false);
    script.onerror = () => finish(true);

    try {
      document.head.appendChild(script);
    } catch {
      finish(true);
    }
  });
}

async function runAdBlockDetection(): Promise<DetectionResult> {
  try {
    if (!navigator.onLine) {
      return { blocked: true, issue: 'network' };
    }

    if (await detectCosmeticBlocking()) {
      return { blocked: true, issue: 'cosmetic' };
    }

    if (await detectNetworkBlocking()) {
      return { blocked: true, issue: 'network' };
    }

    return { blocked: false, issue: null };
  } catch {
    return { blocked: true, issue: 'unavailable' };
  }
}

const ADBLOCK_GUARD_ENABLED = false;

export const AdBlockGuard: React.FC<AdBlockGuardProps> = ({ children }) => {
  if (!ADBLOCK_GUARD_ENABLED) {
    return <>{children}</>;
  }

  return <ActiveAdBlockGuard>{children}</ActiveAdBlockGuard>;
};

const ActiveAdBlockGuard: React.FC<AdBlockGuardProps> = ({ children }) => {
  // O estado começa fechado. Nenhuma ferramenta é montada antes da checagem.
  const [gateState, setGateState] = useState<GateState>('checking');
  const [isChecking, setIsChecking] = useState(true);
  const [issue, setIssue] = useState<DetectionIssue>(null);
  const [activeGuideTab, setActiveGuideTab] = useState(0);

  const gateStateRef = useRef<GateState>('checking');
  const checkSequenceRef = useRef(0);
  const lastCheckAtRef = useRef(0);
  const hasPassedInitialCheckRef = useRef(false);

  const updateGateState = useCallback((nextState: GateState) => {
    // Atualiza a ref imediatamente para que o observador do DOM não confunda
    // a remoção normal do aviso com uma tentativa de apagá-lo manualmente.
    gateStateRef.current = nextState;
    setGateState(nextState);
  }, []);

  const performCheck = useCallback(async () => {
    const sequence = ++checkSequenceRef.current;
    lastCheckAtRef.current = Date.now();
    setIsChecking(true);

    try {
      const result = await runAdBlockDetection();
      if (sequence !== checkSequenceRef.current) return;

      setIssue(result.issue);

      if (result.blocked) {
        hasPassedInitialCheckRef.current = false;
        updateGateState('blocked');
      } else {
        hasPassedInitialCheckRef.current = true;
        updateGateState('allowed');
      }
    } catch {
      if (sequence !== checkSequenceRef.current) return;
      hasPassedInitialCheckRef.current = false;
      setIssue('unavailable');
      updateGateState('blocked');
    } finally {
      if (sequence === checkSequenceRef.current) {
        setIsChecking(false);
      }
    }
  }, [updateGateState]);

  useEffect(() => {
    void performCheck();
  }, [performCheck]);

  // Revalida quando a pessoa retorna à aba e periodicamente durante o uso.
  useEffect(() => {
    const checkOnReturn = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheckAtRef.current < 12000) return;
      void performCheck();
    };

    window.addEventListener('focus', checkOnReturn);
    document.addEventListener('visibilitychange', checkOnReturn);

    const interval = window.setInterval(() => {
      void performCheck();
    }, 60000);

    return () => {
      window.removeEventListener('focus', checkOnReturn);
      document.removeEventListener('visibilitychange', checkOnReturn);
      window.clearInterval(interval);
    };
  }, [performCheck]);

  // Enquanto o acesso não foi validado, apagar o aviso causa uma nova carga.
  // As ferramentas não ficam escondidas atrás dele: elas ainda nem foram montadas.
  useEffect(() => {
    if (gateState === 'allowed' || !document.body) return;

    const observer = new MutationObserver(() => {
      if (
        gateStateRef.current !== 'allowed' &&
        !document.getElementById('forgedev-adblock-enforcer')
      ) {
        window.location.reload();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [gateState]);

  useEffect(() => {
    document.body.style.overflow = gateState === 'allowed' ? '' : 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [gateState]);

  if (gateState === 'allowed') {
    return <>{children}</>;
  }

  if (gateState === 'checking') {
    return (
      <div
        id="forgedev-adblock-enforcer"
        className="fixed inset-0 z-[999999] flex items-center justify-center bg-surface-low px-5"
        role="status"
        aria-live="polite"
      >
        <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-white/10 bg-surface-card px-7 py-9 text-center shadow-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#00703a]/20 bg-[#00703a]/10 text-[#00703a]">
            <RefreshCw className="h-5 w-5 animate-spin" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-white">
              Verificando acesso
            </p>
            <p className="text-xs leading-relaxed text-neutral-400">
              Estamos verificando se o navegador permite carregar os recursos de anúncios.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const selectedGuide = ADBLOCK_GUIDES[activeGuideTab];

  const issueMessage =
    issue === 'cosmetic'
      ? 'O navegador ainda está ocultando elementos identificados como anúncios.'
      : issue === 'network'
        ? 'O recurso de verificação foi bloqueado ou não pôde ser carregado. Confira sua conexão e as proteções de anúncios do navegador.'
        : 'Não foi possível confirmar o acesso. A liberação permanece bloqueada até uma verificação concluída.';

  return (
    <div
      id="forgedev-adblock-enforcer"
      className="fixed inset-0 z-[999999] flex items-center justify-center overflow-y-auto bg-surface-low px-4 py-6 sm:px-6"
      style={{ isolation: 'isolate' }}
    >
      <section
        className="my-auto w-full max-w-xl rounded-2xl border border-white/10 bg-surface-card p-5 text-neutral-100 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adblock-title"
        aria-describedby="adblock-description"
      >
        <div className="flex items-start gap-4 border-b border-white/10 pb-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/10 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300">
              <LockKeyhole className="h-3.5 w-3.5" />
              Acesso condicionado
            </div>
            <h1
              id="adblock-title"
              className="text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              Desative o bloqueador de anúncios
            </h1>
            <p
              id="adblock-description"
              className="mt-2 text-sm leading-relaxed text-neutral-400"
            >
              O TemperDevWorks é gratuito. Para continuar, o navegador precisa permitir o carregamento dos recursos de anúncios neste domínio.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-4 py-3">
          <p className="text-xs leading-relaxed text-neutral-300">
            {issueMessage}
          </p>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#00703a]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-200">
              Como liberar neste navegador
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ADBLOCK_GUIDES.map((guide, index) => (
              <button
                key={guide.name}
                type="button"
                onClick={() => setActiveGuideTab(index)}
                aria-pressed={activeGuideTab === index}
                className={`rounded-lg border px-2.5 py-2.5 text-xs font-medium transition-colors ${
                  activeGuideTab === index
                    ? 'border-[#00703a]/40 bg-[#00703a]/10 text-[#00703a]'
                    : 'border-white/10 bg-surface-card text-neutral-400 hover:border-white/20 hover:text-neutral-200'
                }`}
              >
                {guide.name}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-surface-card px-4 py-4">
            <ol className="list-decimal space-y-2.5 pl-4 text-xs leading-relaxed text-neutral-300 marker:font-semibold marker:text-[#00703a]">
              {selectedGuide.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={() => void performCheck()}
            disabled={isChecking}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#00703a] px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#00703a] disabled:cursor-wait disabled:opacity-60"
          >
            {isChecking ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {isChecking ? 'Verificando...' : 'Verificar acesso'}
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-neutral-500">
            Não existe liberação manual. O acesso só é liberado quando a verificação confirma que os recursos podem ser carregados.
          </p>
        </div>
      </section>
    </div>
  );
};
