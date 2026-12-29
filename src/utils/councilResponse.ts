export type CouncilSpeaker =
  | 'Promotor'
  | 'Perito'
  | 'Visionário'
  | 'Jurado Popular'
  | 'Testemunha Técnica'
  | 'Juiz-Presidente'
  | 'Salão do Júri';

export interface CouncilCard {
  speaker: CouncilSpeaker;
  content: string;
}

export interface ParsedCouncilResponse {
  caseSummary: string;
  cards: CouncilCard[];
  structured: boolean;
  deliberation?: string;
  verdict?: string;
  verdictDecision?: string;
  nextSteps?: string;
  openQuestions?: string;
}

const TESTIMONY_SPEAKERS = [
  'Promotor',
  'Perito',
  'Visionário',
  'Jurado Popular',
  'Testemunha Técnica',
] as const;

const SPEAKER_PATTERN = /^\s*(?:#{1,6}\s*)?(?:[-*]\s*)?\*{0,2}(Promotor|Perito|Visionário|Jurado Popular|Testemunha Técnica|Juiz-Presidente)\*{0,2}\s*:?\*{0,2}\s*(.*)$/i;
const SECTION_PATTERN = /^\s*(?:#{1,6}\s*)?\*{0,2}(Caso|Depoimentos|Deliberação|Veredito|Pontos em aberto)\*{0,2}\s*:?\s*(.*)$/i;

function canonicalSpeaker(value: string): CouncilSpeaker {
  return TESTIMONY_SPEAKERS.find((speaker) => speaker.toLocaleLowerCase('pt-BR') === value.toLocaleLowerCase('pt-BR'))
    || (value.toLocaleLowerCase('pt-BR') === 'juiz-presidente' ? 'Juiz-Presidente' : 'Salão do Júri');
}

function appendLine(current: string, line: string): string {
  return current ? current + '\n' + line : line;
}

function splitVerdictSteps(verdict: string): { decision: string; nextSteps: string } {
  const lines = verdict.split(/\r?\n/);
  const firstStep = lines.findIndex((line) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(line));
  if (firstStep < 0) return { decision: verdict, nextSteps: '' };
  return {
    decision: lines.slice(0, firstStep).join('\n').trim(),
    nextSteps: lines.slice(firstStep).join('\n').trim(),
  };
}

export function parseCouncilResponse(response: string): ParsedCouncilResponse {
  const content = response.trim();
  const testimony: Record<(typeof TESTIMONY_SPEAKERS)[number], string> = {
    'Promotor': '',
    'Perito': '',
    'Visionário': '',
    'Jurado Popular': '',
    'Testemunha Técnica': '',
  };
  const judgeSections: Record<'Deliberação' | 'Veredito' | 'Pontos em aberto', string> = {
    'Deliberação': '',
    'Veredito': '',
    'Pontos em aberto': '',
  };
  let caseSummary = '';
  let area: 'outside' | 'case' | 'testimony' | 'deliberation' | 'verdict' | 'open' = 'outside';
  let activeSpeaker: CouncilSpeaker | null = null;
  let judgeNotes = '';

  for (const line of content.split(/\r?\n/)) {
    const section = line.match(SECTION_PATTERN);
    if (section) {
      const title = section[1].toLocaleLowerCase('pt-BR');
      const remainder = section[2].trim();
      activeSpeaker = null;
      if (title === 'caso') {
        area = 'case';
        caseSummary = appendLine(caseSummary, remainder);
      } else if (title === 'depoimentos') {
        area = 'testimony';
      } else if (title === 'deliberação') {
        area = 'deliberation';
        judgeSections['Deliberação'] = appendLine(judgeSections['Deliberação'], remainder);
      } else if (title === 'veredito') {
        area = 'verdict';
        judgeSections['Veredito'] = appendLine(judgeSections['Veredito'], remainder);
      } else {
        area = 'open';
        judgeSections['Pontos em aberto'] = appendLine(judgeSections['Pontos em aberto'], remainder);
      }
      continue;
    }

    const speaker = line.match(SPEAKER_PATTERN);
    if (speaker && area === 'testimony') {
      activeSpeaker = canonicalSpeaker(speaker[1]);
      if (activeSpeaker === 'Juiz-Presidente') {
        judgeNotes = appendLine(judgeNotes, speaker[2].trim());
      } else if (activeSpeaker !== 'Salão do Júri') {
        testimony[activeSpeaker] = appendLine(testimony[activeSpeaker], speaker[2].trim());
      }
      continue;
    }

    if (area === 'case') {
      caseSummary = appendLine(caseSummary, line);
    } else if (area === 'testimony' && activeSpeaker) {
      if (activeSpeaker === 'Juiz-Presidente') {
        judgeNotes = appendLine(judgeNotes, line);
      } else if (activeSpeaker !== 'Salão do Júri') {
        testimony[activeSpeaker] = appendLine(testimony[activeSpeaker], line);
      }
    } else if (area === 'deliberation') {
      judgeSections['Deliberação'] = appendLine(judgeSections['Deliberação'], line);
    } else if (area === 'verdict') {
      judgeSections['Veredito'] = appendLine(judgeSections['Veredito'], line);
    } else if (area === 'open') {
      judgeSections['Pontos em aberto'] = appendLine(judgeSections['Pontos em aberto'], line);
    }
  }

  const allTestimoniesPresent = TESTIMONY_SPEAKERS.every((speaker) => testimony[speaker].trim().length > 0);
  if (!allTestimoniesPresent || !judgeSections['Veredito'].trim()) {
    return {
      caseSummary: '',
      cards: [{ speaker: 'Salão do Júri', content }],
      structured: false,
    };
  }

  const deliberation = [
    judgeNotes.trim(),
    judgeSections['Deliberação'].trim(),
  ].filter(Boolean).join('\n\n');
  const verdict = judgeSections['Veredito'].trim();
  const { decision: verdictDecision, nextSteps } = splitVerdictSteps(verdict);
  const openQuestions = judgeSections['Pontos em aberto'].trim();
  const judgeContent = [
    deliberation ? 'Deliberação\n' + deliberation : '',
    verdict ? 'Veredito\n' + verdict : '',
    openQuestions ? 'Pontos em aberto\n' + openQuestions : '',
  ].filter(Boolean).join('\n\n');

  return {
    caseSummary: caseSummary.trim(),
    structured: true,
    deliberation,
    verdict,
    verdictDecision,
    nextSteps,
    openQuestions,
    cards: [
      ...TESTIMONY_SPEAKERS.map((speaker) => ({ speaker, content: testimony[speaker].trim() })),
      { speaker: 'Juiz-Presidente', content: judgeContent },
    ],
  };
}

export function tokenizeCouncilText(content: string): string[] {
  return content.match(/\S+\s*/gu) || [];
}

export function getVisibleCouncilCards(
  cards: CouncilCard[],
  revealedCount: number,
  typedContent: string[],
  showAll: boolean
): CouncilCard[] {
  if (showAll) return cards;
  return cards.slice(0, revealedCount).map((card, index) => ({
    ...card,
    content: typedContent[index] || '',
  }));
}
