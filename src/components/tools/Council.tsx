import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Check, Copy, Download, Gavel, Lightbulb, LoaderCircle, Microscope, Scale, Send, ShieldAlert, SkipForward, Users, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getAppCheckHeaders } from '../../lib/firebase';
import {
  getVisibleCouncilCards,
  parseCouncilResponse,
  tokenizeCouncilText,
  type CouncilCard,
  type CouncilSpeaker,
} from '../../utils/councilResponse';
import { INVALID_PROJECT_INPUT_MESSAGE, isValidProjectInput } from '../../../shared/councilInput';
import { trackToolEvent } from '../../utils/analytics';

type ProjectType = 'software' | 'negocio' | 'tecnologia' | 'outro';

interface CouncilEvaluation {
  proposal: string;
  projectType: ProjectType | '';
  submittedAt: Date;
}

export interface CouncilExitProtection {
  active: boolean;
  downloadPdf: () => Promise<void>;
}

interface CouncilProps {
  onExitProtectionChange?: (protection: CouncilExitProtection | null) => void;
}

const SPEAKER_ICONS: Record<CouncilSpeaker, React.ReactNode> = {
  'Promotor': <ShieldAlert className="h-5 w-5" />,
  'Perito': <Microscope className="h-5 w-5" />,
  'Visionário': <Lightbulb className="h-5 w-5" />,
  'Jurado Popular': <Users className="h-5 w-5" />,
  'Testemunha Técnica': <Wrench className="h-5 w-5" />,
  'Juiz-Presidente': <Gavel className="h-5 w-5" />,
  'Salão do Júri': <Scale className="h-5 w-5" />,
};

const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  software: 'Software ou produto digital',
  negocio: 'Ideia de negócio',
  tecnologia: 'Tecnologia em pesquisa',
  outro: 'Outro',
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getPartialJudgeSection(content: string, title: string): string | null {
  const marker = title + '\n';
  const start = content.indexOf(marker);
  if (start < 0) return null;
  const contentStart = start + marker.length;
  const nextMarkers = ['Deliberação', 'Veredito', 'Pontos em aberto']
    .filter((candidate) => candidate !== title)
    .map((candidate) => content.indexOf('\n\n' + candidate + '\n', contentStart))
    .filter((index) => index >= 0);
  const end = nextMarkers.length ? Math.min(...nextMarkers) : content.length;
  return content.slice(contentStart, end).trim();
}

export const Council: React.FC<CouncilProps> = ({ onExitProtectionChange }) => {
  const { user, openAuthModal } = useAuth();
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState<ProjectType | ''>('');
  const [evaluation, setEvaluation] = useState<CouncilEvaluation | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [animating, setAnimating] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfSpeakerBusy, setPdfSpeakerBusy] = useState<CouncilSpeaker | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [activeCardIndex, setActiveCardIndex] = useState<number | null>(null);
  const [typedContent, setTypedContent] = useState<string[]>([]);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const parsedAnswer = useMemo(() => answer ? parseCouncilResponse(answer) : null, [answer]);
  const conversationRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const programmaticScrollRef = useRef(false);
  const exportPdfRef = useRef<() => Promise<void>>(async () => undefined);

  const exportPdf = useCallback(async () => {
    if (!evaluation || !answer || !parsedAnswer) {
      throw new Error('A avaliação precisa terminar antes de ser exportada.');
    }

    const { downloadCouncilPdf } = await import('../../utils/councilPdf');
    const testimonies = parsedAnswer.structured
      ? parsedAnswer.cards.filter((card) => card.speaker !== 'Juiz-Presidente')
      : parsedAnswer.cards;
    downloadCouncilPdf({
      proposal: evaluation.proposal,
      projectType: evaluation.projectType || null,
      evaluatedAt: evaluation.submittedAt,
      caseSummary: parsedAnswer.caseSummary,
      testimonies,
      deliberation: parsedAnswer.deliberation || '',
      verdict: parsedAnswer.verdict || '',
      verdictDecision: parsedAnswer.verdictDecision || '',
      nextSteps: parsedAnswer.nextSteps || '',
      openQuestions: parsedAnswer.openQuestions || '',
    });
  }, [answer, evaluation, parsedAnswer]);
  exportPdfRef.current = exportPdf;

  useEffect(() => {
    if (!onExitProtectionChange) return;
    onExitProtectionChange(evaluation
      ? { active: true, downloadPdf: () => exportPdfRef.current() }
      : null);
    return () => onExitProtectionChange(null);
  }, [evaluation, onExitProtectionChange]);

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
      setActiveCardIndex(null);
      setRevealedCount(parsedAnswer.cards.length);
      setTypedContent(parsedAnswer.cards.map((card) => card.content));
      return;
    }

    setShowAll(false);
    setAnimating(true);
    setActiveCardIndex(null);
    setRevealedCount(0);
    setTypedContent([]);
    let cardIndex = 0;
    let wordIndex = 0;
    let timer: ReturnType<typeof setTimeout>;
    let words: string[] = [];

    const finishTyping = () => {
      setAnimating(false);
      setActiveCardIndex(null);
      setShowAll(true);
      setRevealedCount(parsedAnswer.cards.length);
      setTypedContent(parsedAnswer.cards.map((card) => card.content));
    };

    const typeNextWord = () => {
      if (cardIndex >= parsedAnswer.cards.length) {
        finishTyping();
        return;
      }
      const card = parsedAnswer.cards[cardIndex];
      if (wordIndex === 0) {
        words = tokenizeCouncilText(card.content);
        setActiveCardIndex(cardIndex);
        setRevealedCount(cardIndex + 1);
      }
      if (wordIndex >= words.length) {
        setActiveCardIndex(null);
        cardIndex += 1;
        wordIndex = 0;
        if (cardIndex < parsedAnswer.cards.length) {
          timer = setTimeout(typeNextWord, 280);
        } else {
          finishTyping();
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

  useEffect(() => {
    if (!evaluation || !followLatestRef.current || !conversationRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      if (!followLatestRef.current || !conversationRef.current) return;
      programmaticScrollRef.current = true;
      const bottom = conversationRef.current.getBoundingClientRect().bottom + window.scrollY;
      window.scrollTo({ top: Math.max(0, bottom - window.innerHeight + 64), behavior: 'auto' });
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          programmaticScrollRef.current = false;
        });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [evaluation, answer, revealedCount, typedContent]);

  useEffect(() => {
    let previousScrollY = window.scrollY;
    const updateScrollState = () => {
      const conversation = conversationRef.current;
      if (!conversation) {
        setShowScrollButton(false);
        return;
      }
      const bottom = conversation.getBoundingClientRect().bottom + window.scrollY;
      const distanceFromEnd = bottom - (window.scrollY + window.innerHeight);
      const nearEnd = distanceFromEnd <= 80;
      setShowScrollButton(Boolean(evaluation) && !nearEnd);
      if (nearEnd) followLatestRef.current = true;
      else if (!programmaticScrollRef.current && window.scrollY < previousScrollY) followLatestRef.current = false;
      previousScrollY = window.scrollY;
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, [evaluation]);

  const visibleCards = parsedAnswer
    ? getVisibleCouncilCards(parsedAnswer.cards, revealedCount, typedContent, showAll || reducedMotion)
    : [];
  const typing = Boolean(parsedAnswer && animating && !showAll && !reducedMotion);
  const judgeCard = parsedAnswer?.cards.find((card) => card.speaker === 'Juiz-Presidente');
  const visibleJudgeCard = visibleCards.find((card) => card.speaker === 'Juiz-Presidente');
  const fullyRevealed = showAll || reducedMotion;
  const judgeSections = parsedAnswer?.structured && visibleJudgeCard
    ? [
      { title: 'Deliberação do Juiz-Presidente', marker: 'Deliberação', content: parsedAnswer.deliberation || 'Não informada na resposta.' },
      { title: 'Veredito', marker: 'Veredito', content: parsedAnswer.verdict || 'Não informado na resposta.' },
      { title: 'Pontos em aberto', marker: 'Pontos em aberto', content: parsedAnswer.openQuestions || 'Nenhum ponto em aberto foi informado.' },
    ].map((section) => {
      const currentContent = fullyRevealed
        ? section.content
        : getPartialJudgeSection(visibleJudgeCard.content, section.marker);
      return currentContent === null && !fullyRevealed ? null : {
        ...section,
        content: fullyRevealed ? section.content : currentContent || '',
        streaming: typing && activeCardIndex === parsedAnswer?.cards.findIndex((card) => card.speaker === 'Juiz-Presidente') &&
          !fullyRevealed &&
          !visibleJudgeCard.content.includes('\n\n' + (section.marker === 'Deliberação' ? 'Veredito' : section.marker === 'Veredito' ? 'Pontos em aberto' : '\u0000') + '\n'),
      };
    }).filter((section): section is NonNullable<typeof section> => section !== null)
    : [];
  const characterCount = Array.from(description).length;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidProjectInput(description)) {
      setError(INVALID_PROJECT_INPUT_MESSAGE);
      return;
    }
    if (!user) {
      openAuthModal('signin', 'Entre na sua conta para usar o Salão do Júri.');
      return;
    }

    const proposal = description.trim();
    const selectedProjectType = projectType;
    const submittedAt = new Date();
    setEvaluation({ proposal, projectType: selectedProjectType, submittedAt });
    trackToolEvent('tool_use', 'council', 'Salão do Júri', 'evaluate_project');
    setBusy(true);
    setAnswer('');
    setError('');
    setCopied(false);
    setShowAll(false);
    followLatestRef.current = true;
    setDescription('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/council', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          ...(await getAppCheckHeaders()),
        },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({
          descricao: proposal,
          tipo: selectedProjectType || null,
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
      trackToolEvent('tool_success', 'council', 'Salão do Júri', 'evaluate_project');
    } catch (requestError) {
      trackToolEvent('tool_error', 'council', 'Salão do Júri', 'evaluate_project');
      setError(requestError instanceof Error ? requestError.message : 'Não foi possível consultar o Salão do Júri.');
    } finally {
      setBusy(false);
    }
  };

  const skipTyping = () => {
    if (!parsedAnswer) return;
    setShowAll(true);
    setAnimating(false);
    setActiveCardIndex(null);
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

  const handleDownloadPdf = async () => {
    if (pdfBusy || pdfSpeakerBusy) return;
    setPdfBusy(true);
    try {
      await exportPdf();
      setError('');
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Não foi possível gerar o PDF da avaliação.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownloadSpeakerPdf = async (card: CouncilCard) => {
    if (!evaluation || !parsedAnswer || pdfBusy || pdfSpeakerBusy) return;
    setPdfSpeakerBusy(card.speaker);
    try {
      const { downloadCouncilPdf } = await import('../../utils/councilPdf');
      downloadCouncilPdf({
        proposal: evaluation.proposal,
        projectType: evaluation.projectType || null,
        evaluatedAt: evaluation.submittedAt,
        caseSummary: parsedAnswer.caseSummary,
        testimonies: [],
        deliberation: '',
        verdict: '',
        openQuestions: '',
        agent: card,
      });
      setError('');
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Não foi possível gerar o PDF desta fala.');
    } finally {
      setPdfSpeakerBusy(null);
    }
  };

  const scrollToLatest = () => {
    followLatestRef.current = true;
    const conversation = conversationRef.current;
    if (!conversation) return;
    programmaticScrollRef.current = true;
    const bottom = conversation.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo({
      top: Math.max(0, bottom - window.innerHeight + 64),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        programmaticScrollRef.current = false;
      });
    });
  };

  const composer = (
    <form onSubmit={submit} className="rounded-2xl border border-line-subtle bg-surface-card p-5 sm:p-7">
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_230px]">
        <div>
          <label htmlFor="council-description" className="mb-2 block text-sm font-semibold text-white">Descreva seu projeto</label>
          <textarea
            id="council-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              if (error === INVALID_PROJECT_INPUT_MESSAGE) setError('');
            }}
            maxLength={1000}
            rows={7}
            disabled={busy}
            placeholder="O que você está criando, para quem e qual problema pretende resolver?"
            className="w-full resize-y rounded-xl border border-line-default bg-surface-card p-4 text-sm leading-6 text-white outline-none placeholder:text-neutral-600 focus:border-[#00703a]/60 disabled:opacity-70"
          />
          <p className="mt-2 text-right text-xs text-neutral-500">{characterCount}/1.000</p>
        </div>
        <div>
          <label htmlFor="council-project-type" className="mb-2 block text-sm font-semibold text-white">Tipo de projeto</label>
          <select
            id="council-project-type"
            value={projectType}
            onChange={(event) => setProjectType(event.target.value as ProjectType | '')}
            disabled={busy}
            className="w-full rounded-xl border border-line-default bg-surface-card px-3 py-3 text-sm text-white outline-none focus:border-[#00703a]/60 disabled:opacity-70"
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
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#00703a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#00703a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181818] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {busy ? 'Chamando os jurados…' : 'Chamar o júri'}
        </button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}</p>}
    </form>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 pb-12 text-neutral-100">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#00703a]">Avaliação de projetos</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Salão do Júri</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-400">
          Apresente seu projeto para cinco jurados com perspectivas diferentes e receba uma deliberação fundamentada.
        </p>
      </header>

      {!evaluation && composer}

      {evaluation && (
        <section aria-label="Conversa do Salão do Júri">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Avaliação</p>
              <h2 className="mt-1 text-xl font-semibold text-white">Os jurados se pronunciam</h2>
            </div>
            {typing && (
              <button type="button" onClick={skipTyping} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-default px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a]">
                <SkipForward className="h-3.5 w-3.5" /> Pular digitação
              </button>
            )}
          </div>

          <div className="relative">
            <div
              ref={conversationRef}
              className="space-y-5 pb-20"
            >
              <div className="space-y-5">
                <div className="flex justify-end" aria-label="Proposta enviada pelo usuário">
                  <article className="max-w-3xl rounded-2xl border border-[#00703a]/70 bg-[#00703a]/20 px-5 py-4 sm:px-6">
                    <div className="mb-2 flex items-center justify-between gap-4 text-xs">
                      <span className="font-semibold text-[#00703a]">Sua proposta</span>
                      {evaluation.projectType && <span className="text-neutral-400">{PROJECT_TYPE_LABELS[evaluation.projectType]}</span>}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-100">{evaluation.proposal}</p>
                  </article>
                </div>

                {error && !busy && (
                  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-900/70 bg-red-950/30 px-5 py-4 text-sm text-red-200">
                    <span>{error}</span>
                    {!answer && (
                      <button
                        type="button"
                        onClick={() => {
                          setDescription(evaluation.proposal);
                          setEvaluation(null);
                          setError('');
                        }}
                        className="rounded-lg border border-red-200/30 px-3 py-2 text-xs font-semibold text-red-100 hover:bg-red-900/30"
                      >
                        Editar proposta
                      </button>
                    )}
                  </div>
                )}

                {busy && !answer && (
                  <div className="flex items-center gap-3 rounded-2xl border border-line-subtle bg-surface-card p-5 text-sm text-neutral-300" role="status">
                    <LoaderCircle className="h-4 w-4 animate-spin text-[#00703a]" />
                    O júri está analisando sua proposta…
                  </div>
                )}

                {answer && parsedAnswer && (
                  <div className="space-y-5" aria-live="off">
                    <article className="council-card">
                      <div className="council-card-content">
                        <header className="mb-3 flex items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00703a]/25 bg-[#00703a]/[0.08] text-[#00703a]">
                            {SPEAKER_ICONS['Salão do Júri']}
                          </span>
                          <h3 className="text-base font-semibold text-white">Apresentação do caso</h3>
                        </header>
                        <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-200">
                          {parsedAnswer.structured ? parsedAnswer.caseSummary || 'Não informado na resposta.' : 'A resposta do júri não veio organizada em seções reconhecíveis.'}
                        </p>
                      </div>
                    </article>

                    {parsedAnswer.structured ? (
                      <>
                        {visibleCards.filter((card) => card.speaker !== 'Juiz-Presidente').map((card) => {
                          const cardIndex = parsedAnswer.cards.findIndex((entry) => entry.speaker === card.speaker);
                          const isCurrent = typing && cardIndex === activeCardIndex;
                          return (
                            <article key={card.speaker} className="council-card" data-streaming={isCurrent || undefined}>
                              <div className="council-card-content">
                                <header className="mb-4 flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-3">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00703a]/25 bg-[#00703a]/[0.08] text-[#00703a]">
                                      {SPEAKER_ICONS[card.speaker]}
                                    </span>
                                    <h3 className="text-base font-semibold text-white">{card.speaker}</h3>
                                  </div>
                                  {isCurrent && <span className="text-xs text-[#00703a]">digitando…</span>}
                                </header>
                                <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-200">{card.content}</p>
                                {!typing && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadSpeakerPdf(card)}
                                    disabled={pdfBusy || pdfSpeakerBusy !== null}
                                    className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-line-default px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white disabled:cursor-wait disabled:opacity-60"
                                  >
                                    {pdfSpeakerBusy === card.speaker ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                    Baixar fala em PDF
                                  </button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                        {judgeSections.map((section) => (
                          <article key={section.title} className="council-card" data-streaming={section.streaming || undefined}>
                            <div className="council-card-content">
                              <header className="mb-4 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00703a]/25 bg-[#00703a]/[0.08] text-[#00703a]">
                                    {SPEAKER_ICONS['Juiz-Presidente']}
                                  </span>
                                  <h3 className="text-base font-semibold text-white">{section.title}</h3>
                                </div>
                                {section.marker === 'Deliberação' && !typing && judgeCard && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadSpeakerPdf(judgeCard)}
                                    disabled={pdfBusy || pdfSpeakerBusy !== null}
                                    className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-line-default px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white disabled:cursor-wait disabled:opacity-60"
                                  >
                                    {pdfSpeakerBusy === judgeCard.speaker ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                    Baixar fala em PDF
                                  </button>
                                )}
                              </header>
                              <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-200">{section.content}</p>
                            </div>
                          </article>
                        ))}
                      </>
                    ) : visibleCards.map((card) => (
                      <article key={card.speaker} className="council-card" data-streaming={(typing && activeCardIndex === 0) || undefined}>
                        <div className="council-card-content">
                          <header className="mb-4 flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00703a]/25 bg-[#00703a]/[0.08] text-[#00703a]">
                              {SPEAKER_ICONS[card.speaker]}
                            </span>
                            <h3 className="text-base font-semibold text-white">{card.speaker}</h3>
                          </header>
                          <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-200">{card.content}</p>
                          {!typing && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadSpeakerPdf(card)}
                              disabled={pdfBusy || pdfSpeakerBusy !== null}
                              className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-line-default px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white disabled:cursor-wait disabled:opacity-60"
                            >
                              {pdfSpeakerBusy === card.speaker ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                              Baixar fala em PDF
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {answer && parsedAnswer && !typing && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <button type="button" onClick={() => void copyAnswer()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-default px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-[#00703a]/50 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a]">
                      {copied ? <Check className="h-3.5 w-3.5 text-[#00703a]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado' : 'Copiar resposta completa'}
                    </button>
                    <span className="download-button-wrap">
                      <button type="button" onClick={() => void handleDownloadPdf()} disabled={pdfBusy || pdfSpeakerBusy !== null} aria-busy={pdfBusy} className="download-button inline-flex min-h-10 items-center gap-2 rounded-[14px] px-4 py-2 text-xs font-bold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#181818] hover:bg-[#00703a] disabled:cursor-wait disabled:opacity-70">
                        {pdfBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar avaliação em PDF
                      </button>
                    </span>
                  </div>
                )}

                <div className="sr-only" aria-live="polite" aria-label="Resposta completa do Salão do Júri">
                  {answer}
                </div>
              </div>
            </div>
            {showScrollButton && (
              <button
                type="button"
                onClick={scrollToLatest}
                aria-label="Ir para o final da conversa"
                title="Ir para o final da conversa"
                className="scroll-to-latest fixed bottom-6 left-1/2 z-40 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full border border-white/15 bg-surface-raised text-neutral-100 shadow-lg shadow-black/40 transition hover:bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00703a]"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      )}
      {evaluation && composer}
    </div>
  );
};
