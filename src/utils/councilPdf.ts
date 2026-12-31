import { jsPDF } from 'jspdf';
import type { CouncilCard } from './councilResponse';

export interface CouncilPdfData {
  proposal: string;
  projectType: string | null;
  evaluatedAt: Date;
  caseSummary: string;
  testimonies: CouncilCard[];
  deliberation: string;
  verdict: string;
  verdictDecision?: string;
  nextSteps?: string;
  openQuestions: string;
  agent?: CouncilCard;
}

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const LEFT = 20;
const RIGHT = 20;
const TOP = 24;
const FOOTER = 18;
const LINE_HEIGHT = 5;
const BRAND_GREEN = [8, 87, 45] as const;

const PROJECT_TYPES: Record<string, string> = {
  software: 'Software ou produto digital',
  negocio: 'Ideia de negócio',
  tecnologia: 'Tecnologia em pesquisa',
  outro: 'Outro',
};

function formatEvaluationDate(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date);
}

export function createCouncilPdf(data: CouncilPdfData): jsPDF {
  const document = new jsPDF({ unit: 'mm', format: 'a4' });
  const contentWidth = PAGE_WIDTH - LEFT - RIGHT;
  const bottom = PAGE_HEIGHT - FOOTER;
  let y = TOP;

  const addPageHeader = () => {
    document.setTextColor(...BRAND_GREEN);
    document.setFont('helvetica', 'bold');
    document.setFontSize(9);
    document.text('TemperDevWorks', LEFT, 12);
    document.setTextColor(95, 105, 99);
    document.setFont('helvetica', 'normal');
    document.text('SALÃO DO JÚRI', PAGE_WIDTH - RIGHT, 12, { align: 'right' });
    document.setDrawColor(...BRAND_GREEN);
    document.setLineWidth(0.5);
    document.line(LEFT, 16, PAGE_WIDTH - RIGHT, 16);
  };

  const addPage = () => {
    document.addPage();
    addPageHeader();
    y = TOP;
  };

  const ensureSpace = (height: number) => {
    if (y + height > bottom) addPage();
  };

  const addSection = (title: string, text: string) => {
    const paragraphs = (text.trim() || 'Não informado na avaliação.').split(/\r?\n/);
    const titleHeight = 8;
    document.setFont('helvetica', 'normal');
    document.setFontSize(10);
    const wrappedParagraphs = paragraphs.map((paragraph) =>
      document.splitTextToSize(paragraph || ' ', contentWidth) as string[]
    );
    const sectionHeight = titleHeight + wrappedParagraphs.reduce(
      (height, lines) => height + lines.length * LINE_HEIGHT + 2,
      0
    );
    ensureSpace(sectionHeight <= bottom - TOP ? sectionHeight : titleHeight + LINE_HEIGHT * 2);

    document.setFont('helvetica', 'bold');
    document.setFontSize(12);
    document.setTextColor(...BRAND_GREEN);
    document.setFillColor(...BRAND_GREEN);
    document.circle(LEFT + 1.5, y - 1.1, 1.3, 'F');
    document.text(title, LEFT + 6, y);
    y += titleHeight;

    document.setFont('helvetica', 'normal');
    document.setFontSize(10);
    document.setTextColor(38, 43, 40);

    const addContinuationHeading = () => {
      document.setFont('helvetica', 'bold');
      document.setFontSize(9);
      document.setTextColor(95, 105, 99);
      document.text(title + ' (continuação)', LEFT, y);
      y += 7;
      document.setFont('helvetica', 'normal');
      document.setFontSize(10);
      document.setTextColor(38, 43, 40);
    };

    for (const lines of wrappedParagraphs) {
      let offset = 0;
      while (offset < lines.length) {
        const availableLines = Math.max(1, Math.floor((bottom - y) / LINE_HEIGHT));
        if (availableLines < 2 && offset === 0) {
          addPage();
          addContinuationHeading();
          continue;
        }
        if (
          offset === 0 &&
          lines.length > availableLines &&
          lines.length <= Math.floor((bottom - TOP - 7) / LINE_HEIGHT)
        ) {
          addPage();
          addContinuationHeading();
          continue;
        }

        const chunk = lines.slice(offset, offset + availableLines);
        document.text(chunk, LEFT, y, { lineHeightFactor: 1.25 });
        y += chunk.length * LINE_HEIGHT;
        offset += chunk.length;
        if (offset < lines.length) {
          addPage();
          addContinuationHeading();
        }
      }
      y += 2;
    }

    y += 5;
  };

  addPageHeader();
  document.setFont('helvetica', 'bold');
  document.setFontSize(22);
  document.setTextColor(25, 32, 27);
  document.text('Salão do Júri', LEFT, y + 8);
  y += 16;
  document.setFont('helvetica', 'normal');
  document.setFontSize(10);
  document.setTextColor(90, 99, 93);
  document.text('Avaliação de projeto · ' + formatEvaluationDate(data.evaluatedAt), LEFT, y);
  y += 12;

  addSection('Identificação do caso', [
    'Tipo do projeto: ' + (data.projectType ? PROJECT_TYPES[data.projectType] || data.projectType : 'Não informado'),
    '',
    'Proposta original',
    data.proposal,
    '',
    'Apresentação do caso',
    data.caseSummary || 'Não foi apresentada uma síntese separada do caso.',
  ].join('\n'));

  if (data.agent) {
    addSection(data.agent.speaker, data.agent.content);
  } else {
    for (const testimony of data.testimonies) {
      addSection(testimony.speaker, testimony.content);
    }

    addSection('Deliberação do Juiz-Presidente', data.deliberation);
    if (data.verdictDecision?.trim() && data.nextSteps?.trim()) {
      addSection('Veredito · decisão final', data.verdictDecision);
      addSection('Próximos passos recomendados', data.nextSteps);
    } else {
      addSection('Veredito e próximos passos recomendados', data.verdict);
    }
    addSection('Pontos em aberto', data.openQuestions);
  }

  const pageCount = document.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page);
    document.setFont('helvetica', 'normal');
    document.setFontSize(8);
    document.setTextColor(115, 122, 117);
    document.text('TemperDevWorks · Salão do Júri', LEFT, PAGE_HEIGHT - 9);
    document.text(`Página ${page} de ${pageCount}`, PAGE_WIDTH - RIGHT, PAGE_HEIGHT - 9, { align: 'right' });
  }

  return document;
}

export function downloadCouncilPdf(data: CouncilPdfData): void {
  const document = createCouncilPdf(data);
  const date = data.evaluatedAt.toISOString().slice(0, 10);
  const speaker = data.agent
    ? '-' + data.agent.speaker.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    : '';
  document.save(`forgedev-salao-do-juri${speaker}-${date}.pdf`);
}
