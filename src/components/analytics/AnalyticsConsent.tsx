import React, { useEffect, useState } from 'react';
import { getAnalyticsConsent, updateAnalyticsConsent } from '../../utils/analytics';

export const AnalyticsConsent: React.FC = () => {
  const [consent, setConsent] = useState<'granted' | 'denied' | null>(() => getAnalyticsConsent());
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  useEffect(() => {
    const openPreferences = () => setPreferencesOpen(true);
    window.addEventListener('temper:open-analytics-preferences', openPreferences);
    return () => window.removeEventListener('temper:open-analytics-preferences', openPreferences);
  }, []);

  const choose = (granted: boolean) => {
    updateAnalyticsConsent(granted);
    setConsent(granted ? 'granted' : 'denied');
    setPreferencesOpen(false);
    window.dispatchEvent(new CustomEvent('temper:analytics-consent-changed', {
      detail: { granted },
    }));
  };

  if (consent === null) {
    return (
      <aside
        aria-label="Preferências de privacidade"
        className="fixed inset-x-3 bottom-3 z-[200] mx-auto max-w-2xl rounded-xl border border-white/15 bg-[#171717] p-4 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5"
      >
        <p className="text-sm font-semibold text-white">Sua privacidade importa</p>
        <p className="mt-1 text-xs leading-5 text-neutral-300">
          Podemos usar o Google Analytics para entender quais páginas e ferramentas são mais utilizadas.
          Não enviamos imagens, prompts, senhas ou o conteúdo que você digita. Você pode aceitar ou recusar.
        </p>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => choose(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-white/5">
            Recusar
          </button>
          <button type="button" onClick={() => choose(true)} className="rounded-lg bg-[#00703a] px-3 py-2 text-xs font-bold text-white hover:bg-[#008b48]">
            Aceitar analytics
          </button>
        </div>
        <p className="mt-2 text-[10px] text-neutral-500">
          A escolha pode ser alterada em “Preferências de cookies”, no rodapé.
        </p>
      </aside>
    );
  }

  return (
    <>
      {preferencesOpen && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/75 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="analytics-preferences-title" className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171717] p-6 shadow-2xl">
            <h2 id="analytics-preferences-title" className="text-lg font-bold text-white">Preferências de cookies e analytics</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-300">
              O Google Analytics ajuda a entender o uso do site, como ferramentas abertas e operações concluídas.
              A coleta só acontece quando você aceita. Recusar não limita o acesso às ferramentas.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => choose(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-white/5">
                Recusar analytics
              </button>
              <button type="button" onClick={() => choose(true)} className="rounded-lg bg-[#00703a] px-3 py-2 text-xs font-bold text-white hover:bg-[#008b48]">
                Aceitar analytics
              </button>
              <button type="button" onClick={() => setPreferencesOpen(false)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-white/5">
                Fechar
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
};
