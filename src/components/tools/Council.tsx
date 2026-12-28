import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Gavel, Lightbulb, LoaderCircle, Microscope, Scale, Send, ShieldAlert, SkipForward, Users, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getVisibleCouncilCards,
  parseCouncilResponse,
  tokenizeCouncilText,
  type CouncilSpeaker,
} from '../../utils/councilResponse';

type ProjectType = 'software' | 'negocio' | 'tecnologia' | 'outro';

const SPEAKER_ICONS: Record<CouncilSpeaker, React.ReactNode> = {
  'Promotor': <ShieldAlert className="h-5 w-5" />,
  'Perito': <Microscope className="h-5 w-5" />,
  'Visionário': <Lightbulb className="h-5 w-5" />,
  'Jurado Popular': <Users className="h-5 w-5" />,
  'Testemunha Técnica': <Wrench className="h-5 w-5" />,
  'Juiz-Presidente': <Gavel className="h-5 w-5" />,
  'Salão do Júri': <Scale className="h-5 w-5" />,
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const Council: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<ProjectType | ''>('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [animating, setAnimating] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const [typedContent, setTypedContent] = useState<string[]>([]);
  const parsedAnswer = useMemo(() => answer ? parseCouncilResponse(answer) : null, [answer]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(query.matches);
    query.addEventListener('change', updatePreference);
    return () => query.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    if (!parsedAnswer) return;
    if (reducedMotion) {
      setShowAll(true);
      setAnimating(false);
      setRevealedCount(parsedAnswer.cards.length);
      setTypedContent(parsedAnswer.cards.map((card) => card.content));
      return;
    }

    setShowAll(false);
    setAnimating(true);
    setRevealedCount(0);
    setTypedContent([]);
    let cardIndex = 0;
    let wordIndex = 0;
    let timer: ReturnType<typeof setTimeout>;
    let words: string[] = [];

    const typeNextWord = () => {
      if (cardIndex >= parsedAnswer.cards.length) {
        setAnimating(false);
        return;
      }
      const card = parsedAnswer.cards[cardIndex];
      if (wordIndex === 0) {
        words = tokenizeCouncilText(card.content);
        setRevealedCount(cardIndex + 1);
      }
      if (wordIndex >= words.length) {
        cardIndex += 1;
        wordIndex = 0;
        if (cardIndex < parsedAnswer.cards.length) {
          timer = setTimeout(typeNextWord, 280);
        } else {
          setAnimating(false);
        }
        return;
      }
      wordIndex += 1;
      setTypedContent((current) => {
        const next = [...current];
        next[cardIndex] = words.slice(0, wordIndex).join('');
        return next;
      });
      timer = setTimeout(typeNextWord, 22);
    };

    typeNextWord();
    return () => clearTimeout(timer);
  }, [parsedAnswer, reducedMotion]);

  const visibleCards = parsedAnswer
    ? getVisibleCouncilCards(parsedAnswer.cards, revealedCount, typedContent, showAll || reducedMotion)
    : [];
  const typing = Boolean(parsedAnswer && animating && !showAll && !reducedMotion);
  const characterCount = Array.from(description).length;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      openAuthModal('signin', 'Entre na sua conta para usar o Salão do Júri.');
      return;
    }
    if (!description.trim()) {
      setError('Descreva seu projeto antes de chamar os jurados.');
      return;
    }

    setBusy(true);
    setAnswer('');
    setError('');
    setCopied(false);
    setShowAll(false);
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/council', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          descricao: description,
          tipo: projectType || null,
        }),
      });
      const data: unknown = await response.json();
      const payload = data && typeof data === 'object' ? data as Record<string, unknown> : {};
      if (!response.ok) {
        const message = typeof payload.error === 'string' ? payload.error : 'Não foi possível consultar o Salão do Júri.';
        const renewal = typeof payload.resetAtBrasilia === 'string' ? ` Renovação: ${payload.resetAtBrasilia}.` : '';
        throw new Error(message + renewal);
      }
      if (typeof payload.resposta !== 'string' || !payload.resposta.trim()) {
        throw new Error('O Salão do Júri retornou uma resposta vazia.');
      }
      setAnswer(payload.resposta);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Não foi possível consultar o Salão do Júri.');
    } finally {
      setBusy(false);
    }
  };

  const skipTyping = () => {
    if (!parsedAnswer) return;
    setShowAll(true);
    setAnimating(false);
    setRevealedCount(parsedAnswer.cards.length);
    setTypedContent(parsedAnswer.cards.map((card) => card.content));
  };

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Não foi possível copiar automaticamente. Selecione e copie a resposta completa.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 pb-12 text-neutral-100">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#00e676]">Avaliação de projetos</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Salão do Júri</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-400">
          Apresente seu projeto para cinco jurados com perspectivas diferentes e receba uma deliberação fundamentada.
        </p>
      </header>

      <form onSubmit={submit} className="rounded-2xl border border-[#2a2a2a] bg-[#171917] p-5 sm:p-7">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_230px]">
          <div>
            <label htmlFor="council-description" className="mb-2 block text-sm font-semibold text-white">Descreva seu projeto</label>
            <textarea
              id="council-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={1000}
              rows={7}
              placeholder="O que você está criando, para quem e qual problema pretende resolver?"
              className="w-full resize-y rounded-xl border border-[#343a36] bg-[#111311] p-4 text-sm leading-6 text-white outline-none placeholder:text-neutral-600 focus:border-[#00e676]/60"
            />
            <p className="mt-2 text-right text-xs text-neutral-500">{characterCount}/1.000</p>
          </div>
          <div>
            <label htmlFor="council-project-type" className="mb-2 block text-sm font-semibold text-white">Tipo de projeto</label>
            <select
              id="council-project-type"
              value={projectType}
              onChange={(event) => setProjectType(event.target.value as ProjectType | '')}
              className="w-full rounded-xl border border-[#343a36] bg-[#111311] px-3 py-3 text-sm text-white outline-none focus:border-[#00e676]/60"
            >
              <option value="">Não sei / prefiro não informar</option>
              <option value="software">Software ou produto digital</option>
              <option value="negocio">Ideia de negócio</option>
              <option value="tecnologia">Tecnologia em pesquisa</option>
              <option value="outro">Outro</option>
            </select>
            <p className="mt-3 text-xs leading-5 text-neutral-500">A identificação do tipo ajuda a contextualizar a análise. É opcional.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-neutral-500">O Salão faz uma avaliação por dia. Sua própria chave Groq não consome essa cota.</p>
          <button
            type="submit"
            disabled={busy || !description.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#00e676] px-4 py-2.5 text-sm font-bold text-[#07110b] transition hover:bg-[#19f58b] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {busy ? 'Chamando os jurados…' : 'Chamar o júri'}
          </button>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}</p>}
      </form>

      {answer && parsedAnswer && (
        <section aria-label="Resposta do Salão do Júri">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Pareceres</p>
              <h2 className="mt-1 text-xl font-semibold text-white">Os jurados se pronunciam</h2>
            </div>
            <div className="flex items-center gap-2">
              {typing && (
                <button type="button" onClick={skipTyping} className="inline-flex items-center gap-1.5 rounded-lg border border-[#343a36] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00e676]/50 hover:text-white">
                  <SkipForward className="h-3.5 w-3.5" /> Pular digitação
                </button>
              )}
              <button type="button" onClick={() => void copyAnswer()} className="inline-flex items-center gap-1.5 rounded-lg border border-[#343a36] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00e676]/50 hover:text-white">
                {copied ? <Check className="h-3.5 w-3.5 text-[#00e676]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar resposta completa'}
              </button>
            </div>
          </div>

          {parsedAnswer.caseSummary && (
            <div className="mb-5 border-l-2 border-[#00e676]/50 pl-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Caso</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-neutral-300">{parsedAnswer.caseSummary}</p>
            </div>
          )}

          <div className="space-y-4" aria-live="off">
            {visibleCards.map((card, index) => {
              const isCurrent = typing && index === revealedCount - 1;
              return (
                <article key={card.speaker} className="fade-card">
                  <div className="fade-card-content">
                    <header className="mb-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00e676]/20 bg-[#00e676]/[0.08] text-[#00e676]">
                          {SPEAKER_ICONS[card.speaker]}
                        </span>
                        <h3 className="text-base font-semibold text-white">{card.speaker}</h3>
                      </div>
                      {isCurrent && <span className="text-xs text-[#8fc8a8]">digitando…</span>}
                    </header>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-200">
                      {card.content}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="sr-only" aria-live="polite" aria-label="Resposta completa do Salão do Júri">
            {answer}
          </div>
        </section>
      )}
    </div>
  );
};
