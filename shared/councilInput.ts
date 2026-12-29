const CONTEXT_SIGNALS = [
  /\b(?:projeto|ideia|produto|mvp|aplicativo|app|site|sistema|plataforma)\b/i,
  /\b(?:publico-alvo|usuarios?|clientes?|mercado|monetizacao|receita|negocio)\b/i,
  /\b(?:problema|solucao|resolve|soluciona|reduz|evita|necessidade|dor)\b/i,
  /\b(?:arquitetura|codigo|repositorio|stack|banco de dados|api|backend|frontend|funcionalidade|escopo|deploy|integracao)\b/i,
  /\b(?:validacao|prototipo|requisitos|fluxo|experiencia|construcao|desenvolvimento)\b/i,
];

const GENERIC_PROMPT = /\b(?:me ajude com (?:o )?dever(?:es)? de casa|receita(?:s)?|piada(?:s)?|traduza|traduzir|quem ganhou|resuma|resumir|explique(?:-me)?|tudo bem|bom dia|boa tarde|boa noite)\b/i;
const ISOLATED_GREETING = /^\s*(?:oi|ola|olá|e ai|e aí|bom dia|boa tarde|boa noite|tudo bem)[!?.\s]*$/i;
const PROJECT_CODE = /```[\s\S]{8,}```|\b(?:function|class|import|export|select|create table|interface)\b|=>|<\/?[a-z][^>]*>/i;
const REPOSITORY_URL = /\bhttps?:\/\/(?:www\.)?(?:github\.com|gitlab\.com|bitbucket\.org)\/[\w.-]+\/[\w.-]+/i;

export function isValidProjectInput(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 40 || trimmed.split(/\s+/u).filter(Boolean).length < 6) return false;
  if (ISOLATED_GREETING.test(trimmed)) return false;

  const normalized = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const contextScore = CONTEXT_SIGNALS.reduce((score, pattern) => score + (pattern.test(normalized) ? 2 : 0), 0);
  const hasProjectContext = contextScore >= 4 || PROJECT_CODE.test(normalized) || REPOSITORY_URL.test(normalized);
  if (GENERIC_PROMPT.test(normalized) && !hasProjectContext) return false;

  return hasProjectContext;
}

export const INVALID_PROJECT_INPUT_MESSAGE =
  'O Council avalia exclusivamente projetos, ideias de produtos, sistemas ou códigos. Descreva o objetivo, o problema que resolve ou a estrutura do seu projeto para iniciar a deliberação.';
