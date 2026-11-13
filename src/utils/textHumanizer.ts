export type WritingStyle = "natural" | "academic" | "professional" | "conversational" | "concise";

export interface TextRewriteOptions {
  correctSpacing: boolean;
  removeRepeatedWords: boolean;
  simplifyExpressions: boolean;
  removeRedundancies: boolean;
}

export interface TextRewriteResult {
  text: string;
  changes: string[];
  changed: boolean;
}

const COMMON_REWRITES: Array<[string, string]> = [
  ["devido ao fato de que", "porque"],
  ["em virtude do fato de que", "porque"],
  ["com a finalidade de", "para"],
  ["com o intuito de", "para"],
  ["com o objetivo de", "para"],
  ["no que diz respeito a", "sobre"],
  ["no que tange a", "sobre"],
  ["fazer a utilização de", "usar"],
  ["fazer uso de", "usar"],
  ["realizar a análise de", "analisar"],
  ["efetuar a análise de", "analisar"],
  ["possui a capacidade de", "pode"],
  ["tem a capacidade de", "pode"],
  ["é de suma importância", "é muito importante"],
  ["é de extrema importância", "é muito importante"],
  ["desempenha um papel fundamental", "é importante para"],
  ["por conseguinte", "por isso"],
  ["outrossim", "além disso"],
  ["ademais", "além disso"],
  ["não obstante", "mesmo assim"],
  ["nos dias atuais", "hoje"],
  ["na atualidade", "hoje"],
  ["no presente momento", "agora"],
  ["em suma", "em resumo"],
  ["desse modo", "assim"],
  ["de forma geral", "em geral"],
  ["vale ressaltar que", "vale lembrar que"],
  ["é importante ressaltar que", "vale lembrar que"],
  ["é importante destacar que", "vale destacar que"],
  ["cabe destacar que", "vale destacar que"],
  ["venho por meio deste", "escrevo para"],
];

const REDUNDANCIES: Array<[string, string]> = [
  ["subir para cima", "subir"],
  ["descer para baixo", "descer"],
  ["repetir novamente", "repetir"],
  ["planejar antecipadamente", "planejar"],
  ["há anos atrás", "há anos"],
  ["na minha opinião pessoal", "na minha opinião"],
  ["consenso geral", "consenso"],
  ["elo de ligação", "elo"],
  ["encarar de frente", "encarar"],
  ["surpresa inesperada", "surpresa"],
  ["certeza absoluta", "certeza"],
];

function preserveCase(source: string, replacement: string): string {
  if (source === source.toLocaleUpperCase("pt-BR")) {
    return replacement.toLocaleUpperCase("pt-BR");
  }
  if (source[0] === source[0]?.toLocaleUpperCase("pt-BR")) {
    return replacement[0]?.toLocaleUpperCase("pt-BR") + replacement.slice(1);
  }
  return replacement;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replacePhrases(
  text: string,
  phrases: Array<[string, string]>
): { text: string; count: number } {
  let count = 0;
  let output = text;
  for (const [source, replacement] of phrases) {
    const pattern = new RegExp(
      "(^|[^\\\\p{L}\\\\p{N}_])(" + escapeRegExp(source) + ")(?=$|[^\\\\p{L}\\\\p{N}_])",
      "giu"
    );
    output = output.replace(pattern, (_match, prefix: string, match: string) => {
      count += 1;
      return prefix + preserveCase(match, replacement);
    });
  }
  return { text: output, count };
}

function normalizeSpacing(text: string): { text: string; changed: boolean } {
  if (!text.trim()) return { text, changed: false };
  const leading = text.match(/^\\s*/)?.[0] ?? "";
  const trailing = text.match(/\\s*$/)?.[0] ?? "";
  const coreEnd = Math.max(leading.length, text.length - trailing.length);
  const core = text.slice(leading.length, coreEnd);
  const normalizedCore = core
    .replace(/\\r\\n?/g, "\\n")
    .replace(/\\u00A0/g, " ")
    .split("\\n")
    .map((line) => line.replace(/[ \\t]+/g, " ").replace(/^[ \\t]+|[ \\t]+$/g, ""))
    .join("\\n")
    .replace(/[ \\t]+([,.;:!?])/g, "$1")
    .replace(/([,;!?])(?=[\\p{L}\\p{N}])/gu, "$1 ")
    .replace(/([!?]){3,}/g, "$1$1")
    .replace(/\\n{3,}/g, "\\n\\n");
  const output = leading + normalizedCore + trailing;
  return { text: output, changed: output !== text };
}

function removeAdjacentDuplicateWords(text: string): { text: string; count: number } {
  let count = 0;
  const output = text.replace(
    /(^|[^\\p{L}\\p{N}_])([\\p{L}]{2,})(\\s+\\2)+(?![\\p{L}\\p{N}_])/giu,
    (_match, prefix: string, word: string) => {
      count += 1;
      return prefix + word;
    }
  );
  return { text: output, count };
}

function conversationalize(text: string): { text: string; count: number } {
  const phrases: Array<[string, string]> = [
    ["para", "pra"],
    ["está", "tá"],
  ];
  return replacePhrases(text, phrases);
}

function formalize(text: string): { text: string; count: number } {
  const phrases: Array<[string, string]> = [
    ["pra", "para"],
    ["tá", "está"],
  ];
  return replacePhrases(text, phrases);
}

/**
 * Revisão determinística executada apenas no navegador.
 * O algoritmo melhora padrões recorrentes de escrita e formatação; não usa
 * serviços externos, não interpreta o contexto como um LLM e não garante
 * que toda frase possa ser parafraseada sem alterar seu sentido.
 */
export function rewriteTextLocally(
  input: string,
  style: WritingStyle = "natural",
  options: TextRewriteOptions = {
    correctSpacing: true,
    removeRepeatedWords: true,
    simplifyExpressions: true,
    removeRedundancies: true,
  }
): TextRewriteResult {
  const source = input;
  const changes: string[] = [];

  // Preserva blocos de código e trechos inline entre crases.
  const segments = input.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  const rewritten = segments.map((segment, index) => {
    if (index % 2 === 1) return segment;

    let text = segment;
    if (options.correctSpacing) {
      const normalized = normalizeSpacing(text);
      if (normalized.changed) changes.push("Espaços e pontuação ajustados");
      text = normalized.text;
    }

    if (options.removeRepeatedWords) {
      const deduplicated = removeAdjacentDuplicateWords(text);
      if (deduplicated.count > 0) changes.push("Palavras repetidas consecutivamente removidas");
      text = deduplicated.text;
    }

    if (options.simplifyExpressions && style !== "academic") {
      const simplified = replacePhrases(text, COMMON_REWRITES);
      if (simplified.count > 0) changes.push("Expressões excessivamente formais simplificadas");
      text = simplified.text;
    }

    if (options.removeRedundancies) {
      const concise = replacePhrases(text, REDUNDANCIES);
      if (concise.count > 0) changes.push("Redundâncias comuns removidas");
      text = concise.text;
    }

    if (style === "conversational") {
      const casual = conversationalize(text);
      if (casual.count > 0) changes.push("Tom ajustado para uma linguagem mais informal");
      text = casual.text;
    } else if (style === "academic" || style === "professional") {
      const formal = formalize(text);
      if (formal.count > 0) changes.push("Formas coloquiais ajustadas para um tom formal");
      text = formal.text;
    }

    return text;
  });

  const result = rewritten.join("");
  return {
    text: result,
    changes: [...new Set(changes)],
    changed: result !== source,
  };
}
