import {
  getVisibleCouncilCards,
  parseCouncilResponse,
  tokenizeCouncilText,
} from "../src/utils/councilResponse";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function testStructuredResponseCreatesSixJurorCards() {
  const response = `Caso
Um aplicativo de tarefas para equipes.

Depoimentos
**Promotor:** Pode haver abandono se a equipe não mudar seu fluxo, porque a adoção exige hábito.
**Perito:** Fato: existe uma proposta. Hipótese: equipes precisam de mais coordenação.
**Visionário:** Pode crescer para incluir retrospectivas se houver uso recorrente.
**Jurado Popular:** A pessoa quer saber como começar sem migrar todo o trabalho.
**Testemunha Técnica:** Um protótipo cabe em etapas, mas sincronização e permissões exigem cuidado.

Deliberação
A adoção e a validação do problema pesaram mais que a expansão.

Veredito
Avançar com ajustes: testar o fluxo com uma equipe pequena.

Pontos em aberto
Ainda não foi informado quem fará a manutenção.`;
  const parsed = parseCouncilResponse(response);
  assert(parsed.structured, "A complete response should be recognized as structured");
  assert(parsed.caseSummary.includes("aplicativo de tarefas"), "The case summary should be separated");
  assert(parsed.cards.length === 6, "The five jurors and judge should produce six cards");
  assert(parsed.cards[0].speaker === "Promotor", "Cards should begin with the Promotor");
  assert(parsed.cards[4].speaker === "Testemunha Técnica", "Cards should preserve the requested juror order");
  assert(parsed.cards[5].speaker === "Juiz-Presidente", "The verdict should be grouped under Juiz-Presidente");
  assert(parsed.cards[5].content.includes("Deliberação"), "The judge card should include deliberation");
  assert(parsed.cards[5].content.includes("Pontos em aberto"), "The judge card should include open questions");
  assert(parsed.deliberation === "A adoção e a validação do problema pesaram mais que a expansão.", "Deliberation should be available separately");
  assert(parsed.verdict === "Avançar com ajustes: testar o fluxo com uma equipe pequena.", "Verdict should be available separately");
  assert(parsed.verdictDecision === parsed.verdict && parsed.nextSteps === "", "A single-line verdict should remain intact when no steps are separately listed");
  assert(parsed.openQuestions === "Ainda não foi informado quem fará a manutenção.", "Open questions should be available separately");
}

function testVerdictKeepsDecisionAndRecommendedStepsSeparate() {
  const parsed = parseCouncilResponse(`Caso
Teste.

Depoimentos
Promotor: Risco.
Perito: Evidência.
Visionário: Oportunidade.
Jurado Popular: Perspectiva.
Testemunha Técnica: Viabilidade.

Deliberação
A viabilidade pesa mais.

Veredito
Avançar com ajustes.
- Entrevistar cinco usuários.
- Medir a adoção.

Pontos em aberto
Quem manterá o produto?`);
  assert(parsed.structured, "A complete response with a bulleted verdict should remain structured");
  assert(parsed.verdict === "Avançar com ajustes.\n- Entrevistar cinco usuários.\n- Medir a adoção.", "The original verdict should remain complete");
  assert(parsed.verdictDecision === "Avançar com ajustes.", "The decision should be split before the recommended steps");
  assert(parsed.nextSteps === "- Entrevistar cinco usuários.\n- Medir a adoção.", "Recommended steps should remain grouped");
}

function testUnseparableResponseFallsBackToOneCouncilCard() {
  const response = "Resposta sem as seis seções esperadas.";
  const parsed = parseCouncilResponse(response);
  assert(!parsed.structured, "An incomplete response should use the safe fallback");
  assert(parsed.cards.length === 1, "The fallback should display a single card");
  assert(parsed.cards[0].speaker === "Salão do Júri", "The fallback card should use the requested title");
  assert(parsed.cards[0].content === response, "The fallback should preserve the complete response");
}

function testSkipAnimationReturnsCompleteCardsImmediately() {
  const cards = [
    { speaker: "Promotor" as const, content: "Primeira fala completa." },
    { speaker: "Perito" as const, content: "Segunda fala completa." },
  ];
  const partiallyTyped = getVisibleCouncilCards(cards, 1, ["Primeira"], true);
  assert(partiallyTyped.length === 2, "Skipping must make all cards visible immediately");
  assert(partiallyTyped[0].content === cards[0].content, "Skipping must reveal the current card in full");
  assert(partiallyTyped[1].content === cards[1].content, "Skipping must reveal later cards in full");
}

function testTypingTokensPreserveWhitespace() {
  const text = "Uma fala, com linhas.\nE outra.";
  assert(tokenizeCouncilText(text).join("") === text, "Typing tokens should preserve spaces and line breaks");
}

testStructuredResponseCreatesSixJurorCards();
testVerdictKeepsDecisionAndRecommendedStepsSeparate();
testUnseparableResponseFallsBackToOneCouncilCard();
testSkipAnimationReturnsCompleteCardsImmediately();
testTypingTokensPreserveWhitespace();
console.log("Council response tests passed");
