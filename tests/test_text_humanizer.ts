import { rewriteTextLocally } from "../src/utils/textHumanizer";

const allOptions = {
  correctSpacing: true,
  removeRepeatedWords: true,
  simplifyExpressions: true,
  removeRedundancies: true,
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const formal = "Nos dias atuais, é importante destacar que a tecnologia possui a capacidade de ajudar.";
const natural = rewriteTextLocally(formal, "natural", allOptions);
assert(natural.text.includes("Hoje"), "Should simplify 'nos dias atuais' with initial capitalization");
assert(natural.text.includes("vale destacar que") || natural.text.includes("Vale destacar que"), "Should simplify a formal expression");
assert(natural.text.includes("pode ajudar"), "Should simplify 'possui a capacidade de'");
assert(natural.changed, "A rewrite should report a change");
assert(natural.changes.length > 0, "A rewrite should list changes");

const repeated = rewriteTextLocally("Este texto texto tem tem palavras palavras repetidas.", "natural", allOptions);
assert(!/\btexto\s+texto\b/i.test(repeated.text), "Should remove adjacent duplicate words");
assert(!/\btem\s+tem\b/i.test(repeated.text), "Should remove consecutive repeated words");

const spacing = rewriteTextLocally("Olá   mundo   !\n\n\nComo vai?", "natural", allOptions);
assert(spacing.text === "Olá mundo!\n\nComo vai?", "Should normalize spacing and extra blank lines");

const protectedCode = rewriteTextLocally("A frase é importante. ```const value = 'texto texto';``` Fim.", "natural", allOptions);
assert(protectedCode.text.includes("const value = 'texto texto';"), "Should preserve fenced code exactly");

const academic = rewriteTextLocally("O texto tá pronto pra revisão.", "academic", allOptions);
assert(academic.text.includes("está pronto para revisão"), "Academic style should formalize colloquial contractions");

const conversational = rewriteTextLocally("O texto está pronto para revisão.", "conversational", allOptions);
assert(conversational.text.includes("tá pronto pra revisão"), "Conversational style should apply colloquial contractions");

const redundancy = rewriteTextLocally("É necessário subir para cima e repetir novamente.", "concise", allOptions);
assert(redundancy.text.includes("subir e repetir"), "Should remove common redundancies");

const unchanged = rewriteTextLocally("Uma frase simples e clara.", "natural", allOptions);
assert(unchanged.text === "Uma frase simples e clara.", "Should keep text unchanged when there are no matching patterns");
assert(!unchanged.changed, "Unchanged text should be reported");

console.log("Local text rewriter tests passed");
