import { createCouncilPdf } from '../src/utils/councilPdf';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function testPdfContainsConversationAndPaginatesLongTestimony() {
  let fetchCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('PDF generation must not make network or AI requests');
  };

  try {
    const longTestimony = ('Full Promotor argument preserved from beginning to end. ').repeat(180);
    const document = createCouncilPdf({
      proposal: 'Proposal: organize tasks for small teams.',
      projectType: 'software',
      evaluatedAt: new Date('2026-12-28T15:00:00.000Z'),
      caseSummary: 'A tool for small teams.',
      testimonies: [
        { speaker: 'Promotor', content: longTestimony },
        { speaker: 'Perito', content: 'Evidence and technical risks.' },
        { speaker: 'Visionário', content: 'A path to future growth.' },
        { speaker: 'Jurado Popular', content: 'A user perspective.' },
        { speaker: 'Testemunha Técnica', content: 'Implementation constraints.' },
      ],
      deliberation: 'The jury considered adoption and feasibility.',
      verdict: 'Advance with a small pilot.\n- Interview five users.',
      verdictDecision: 'Advance with a small pilot.',
      nextSteps: '- Interview five users.',
      openQuestions: 'Who will maintain the product?',
    });

    const pdf = document.output();
    assert(typeof pdf === 'string' && pdf.startsWith('%PDF-'), 'PDF generation should produce a valid PDF document');
    assert(document.getNumberOfPages() >= 2, 'Long testimony should continue on a new page');
    assert(pdf.includes('Proposal: organize tasks'), 'The original proposal should be embedded in the PDF');
    assert(pdf.includes('Full Promotor argument preserved'), 'The complete testimony text should be embedded in the PDF');
    for (const speaker of ['Promotor', 'Perito', 'Vision', 'Jurado Popular', 'Testemunha Técnica', 'Juiz-Presidente']) {
      assert(pdf.includes(speaker), `The PDF should include the ${speaker} section`);
    }
    assert(pdf.includes('Advance with a small pilot.'), 'The complete verdict should be embedded in the PDF');
    assert(pdf.includes('Próximos passos recomendados'), 'Recommended next steps should have a dedicated PDF section');
    assert(pdf.includes('Interview five users.'), 'Recommended steps should be embedded in the PDF');
    assert(pdf.includes('Pontos em aberto'), 'The document should include the open-questions section');
    assert(fetchCalls === 0, 'Generating a PDF must not call any network or AI API');
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function testPdfSanitizesUnsupportedTypographyWithoutLosingPortugueseText() {
  const document = createCouncilPdf({
    proposal: 'Ação — revisão “rápida” 🚀',
    projectType: 'software',
    evaluatedAt: new Date('2026-12-28T15:00:00.000Z'),
    caseSummary: 'Solução para equipes.',
    testimonies: [],
    deliberation: '',
    verdict: '',
    openQuestions: '',
    agent: { speaker: 'Perito', content: 'Ação — revisão “rápida” 🚀' },
  });
  const pdf = document.output();
  assert(pdf.includes('Ação'), 'The PDF should preserve supported Portuguese characters');
  assert(pdf.includes('revisão'), 'The PDF should preserve accented text after normalization');
  assert(!pdf.includes('🚀'), 'Unsupported emoji should not be written into a core-font PDF');
  assert(!pdf.includes('—'), 'Unsupported typographic punctuation should be normalized for the PDF font');
}

function testAgentPdfContainsOnlyTheSelectedAgentMessage() {
  const document = createCouncilPdf({
    proposal: 'A proposal for small teams.',
    projectType: 'software',
    evaluatedAt: new Date('2026-12-28T15:00:00.000Z'),
    caseSummary: 'A tool for small teams.',
    testimonies: [],
    deliberation: '',
    verdict: '',
    openQuestions: '',
    agent: { speaker: 'Perito', content: 'The technical evidence supports a small pilot.' },
  });
  const pdf = document.output();
  assert(pdf.includes('Perito'), 'An individual agent PDF should identify its speaker');
  assert(pdf.includes('technical evidence supports a small pilot'), 'An individual agent PDF should include that speaker’s message');
  assert(!pdf.includes('Promotor'), 'An individual agent PDF should not include another speaker');
  assert(!pdf.includes('Veredito e próximos passos'), 'An individual agent PDF should not include unrelated judge sections');
}

await testPdfContainsConversationAndPaginatesLongTestimony();
testPdfSanitizesUnsupportedTypographyWithoutLosingPortugueseText();
testAgentPdfContainsOnlyTheSelectedAgentMessage();
console.log('Council PDF tests passed');
