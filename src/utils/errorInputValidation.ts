export interface ErrorInputValidation {
  valid: boolean;
  message?: string;
}

const ERROR_SIGNATURES: RegExp[] = [
  // Exceptions e nomes comuns de erro em linguagens e runtimes.
  /\b(?:type|reference|syntax|range|eval|uri|network|abort|aggregate|assertion|import|module|key|value|name|attribute|runtime|memory|index|zeroDivision|timeout|connection|permission|fileNotFound|os|http|database|integrity|operational|programming)error\b/i,
  /\b[A-Z][A-Za-z0-9_$]*(?:Error|Exception|Fault)\b/,
  // Códigos de erro de sistemas, Node.js, navegador e ferramentas.
  /\b(?:ERR_[A-Z0-9_]+|EADDRINUSE|ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|ENOENT|EACCES|EPERM|ECONNABORTED)\b/i,
  /\b(?:npm\s+ERR!|error\s+TS\d+|TS\d{4,}|Module not found|Cannot find module|Failed to compile|Compilation failed|Build failed|vite:.*error)/i,
  // Stack traces e exceções não tratadas.
  /\b(?:traceback\s*\(most recent call last\)|stack trace|uncaught(?:\s+\w+)?|unhandled\s+(?:promise|exception|rejection)|caused by:)\b/i,
  /^\s*at\s+.+:\d+(?::\d+)?\s*$/im,
  /^\s*File ".+", line \d+/im,
  // Erros conhecidos que nem sempre usam a palavra "Error".
  /\b(?:hydration failed|too many re-renders|react limits the number|cannot read propert(?:y|ies)|no such file or directory|assertion failed|compile error|compilation error|syntax error)\b/i,
  // Mensagens explícitas de falha, em português e inglês.
  /\b(?:error|erro|exception|exceção|falha|failure)\s*[:#-]\s*\S/i,
  /\b(?:failed to|falha ao|falhou ao|não foi possível|nao foi possivel|não conseguiu|nao conseguiu|unable to|could not|não encontrado|nao encontrado|não foi encontrado|nao foi encontrado|module not found|file not found|package not found|command not found|resource not found|is not defined|is undefined|timed out|time out|timeout (?:error|expired|exceeded|reached)|access denied|permission denied|connection refused|connection reset|unexpected token|unexpected end|out of memory|segmentation fault|blocked by cors|bloqueado pelo cors|conexão recusada|conexao recusada|permissão negada|permissao negada|internal server error|service unavailable|bad gateway)\b/i,
  /\b(?:http|status(?:\s+code)?)\s*(?:error\s*)?[45]\d{2}\b/i,
  /\b[45]\d{2}\s+(?:bad request|unauthorized|forbidden|not found|internal server error|bad gateway|service unavailable|gateway timeout)\b/i,
  /\b(?:GET|POST|PUT|PATCH|DELETE|OPTIONS)\s+\S+\s+[45]\d{2}\b/i,
];

const INVALID_MESSAGE =
  "Isso não parece ser uma mensagem de erro técnica. Cole o erro exato exibido no terminal, console ou navegador (por exemplo: TypeError, Error, ERR_CONNECTION_REFUSED, Failed to compile ou um stack trace). Nenhum conteúdo foi enviado à IA.";

export function validateErrorInput(value: string): ErrorInputValidation {
  const input = value.trim();

  if (input.length < 8) {
    return {
      valid: false,
      message: "Cole uma mensagem de erro com pelo menos 8 caracteres. Nenhum conteúdo foi enviado à IA.",
    };
  }

  const isErrorMessage = ERROR_SIGNATURES.some((pattern) => pattern.test(input));

  if (!isErrorMessage) {
    return { valid: false, message: INVALID_MESSAGE };
  }

  return { valid: true };
}
