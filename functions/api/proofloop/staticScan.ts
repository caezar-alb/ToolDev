type SourceFile = { path: string; content: string };
type Finding = { title: string; severity: string; category: string; file: string; evidence: string; impact: string; recommendation: string; confidence: string };

const SOURCE_EXTENSIONS = /\.(tsx?|jsx?|mjs|cjs|js|json|html|css|scss|md|mdx|ya?ml|vue|svelte|astro|py|go|rs|java|php|rb|sql|sh|toml|ini|xml|properties)$/i;
const IGNORE = /(^|\/)(node_modules|\.git|dist|build|coverage|\.next|\.vercel|vendor|\.turbo)(\/|$)|(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|composer\.lock|Cargo\.lock|Gemfile\.lock|poetry\.lock|uv\.lock)$/i;
const MAX_FILES = 500;
const MAX_FILE_BYTES = 120_000;
const MAX_TOTAL_BYTES = 3_000_000;
const NODE_BUILTINS = new Set(["assert", "buffer", "child_process", "crypto", "events", "fs", "http", "https", "os", "path", "process", "stream", "timers", "url", "util", "zlib"]);

export type StaticScanResult = {
  filesFound: number;
  filesRead: number;
  bytesRead: number;
  skippedFiles: number;
  inventory: string[];
  files: SourceFile[];
  findings: Finding[];
  packageSummary: string;
  graphSummary: string;
  visualSummary: string;
};

function normalizePath(path: string): string {
  const stack: string[] = [];
  for (const segment of path.split(/[\\/]+/)) {
    if (!segment || segment === ".") continue;
    if (segment === "..") { stack.pop(); continue; }
    stack.push(segment);
  }
  return stack.join("/");
}
function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/.*$/gm, "$1 ")
    .replace(/<!--([\s\S]*?)-->/g, " ");
}

function resolveImport(from: string, specifier: string, paths: Set<string>): boolean {
  if (!specifier.startsWith(".")) return true;
  const base = normalizePath(from.split("/").slice(0, -1).concat(specifier.split("/")).join("/"));
  const clean = normalizePath(base.replace(/\/[^/]+\/\.\.\//g, "/"));
  const candidates = [clean, clean + ".ts", clean + ".tsx", clean + ".js", clean + ".jsx", clean + ".mjs", clean + ".json", clean + ".css", clean + ".scss",
    clean + "/index.ts", clean + "/index.tsx", clean + "/index.js", clean + "/index.jsx"];
  return candidates.some((candidate) => paths.has(candidate));
}

export function runStaticScan(allPaths: string[], files: SourceFile[], bytesRead: number, skippedFiles: number): StaticScanResult {
  const codeFiles = files.filter((file) => /\.(tsx?|jsx?|mjs|cjs)$/i.test(file.path));
  const findings: Finding[] = [];
  const add = (finding: Finding) => {
    if (!findings.some((item) => item.title === finding.title && item.file === finding.file && item.evidence === finding.evidence)) findings.push(finding);
  };
  const packageFile = files.find((file) => file.path === "package.json");
  let packageSummary = "package.json não foi lido";
  const declared = new Set<string>();
  if (packageFile) {
    try {
      const pkg = JSON.parse(packageFile.content);
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}), ...(pkg.optionalDependencies || {}) };
      Object.keys(deps).forEach((name) => declared.add(name));
      packageSummary = JSON.stringify({ name: pkg.name, scripts: pkg.scripts || {}, dependencies: Object.keys(deps), engines: pkg.engines || {} }).slice(0, 9000);
      for (const [script, command] of Object.entries(pkg.scripts || {})) {
        if (typeof command === "string" && /(^|&&\s*)NODE_ENV=\w+/.test(command)) {
          add({ title: "Script pode ser incompatível com Windows", severity: "medium", category: "configuration", file: "package.json", evidence: `scripts.${script}: ${command.slice(0, 220)}`, impact: "A atribuição de variável no formato Unix pode falhar no CMD padrão do Windows.", recommendation: "Use cross-env ou scripts multiplataforma.", confidence: "high" });
        }
      }
    } catch {
      add({ title: "package.json contém JSON inválido", severity: "high", category: "build", file: "package.json", evidence: "O manifesto não pôde ser interpretado como JSON.", impact: "Gerenciadores de pacote podem falhar ao ler dependências e scripts.", recommendation: "Corrija a sintaxe JSON e valide o manifesto.", confidence: "high" });
    }
  }

  const pathSet = new Set(allPaths.map(normalizePath));
  const allText = new Map<string, string>();
  let importCount = 0;
  let unresolvedCount = 0;
  let externalMissingCount = 0;

  for (const file of files) {
    const code = stripComments(file.content);
    allText.set(file.path, code);
    const importPattern = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(|import\s*\()\s*["']([^"']+)["']/g;
    for (const match of code.matchAll(importPattern)) {
      const specifier = match[1];
      importCount++;
      if (specifier.startsWith(".") && !resolveImport(file.path, specifier, pathSet)) {
        unresolvedCount++;
        add({ title: "Import local não encontrado no repositório", severity: "high", category: "dependency", file: file.path, evidence: `Referência: ${specifier}`, impact: "O bundler ou runtime pode falhar ao resolver este módulo.", recommendation: "Corrija o caminho ou restaure o arquivo ausente; confira também aliases configurados.", confidence: "high" });
      } else if (!specifier.startsWith(".") && !specifier.startsWith("@/") && !specifier.startsWith("~/") && !specifier.startsWith("#")) {
        const root = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
        if (packageFile && !declared.has(root) && !["react", "react-dom"].includes(root) && !root.startsWith("node:") && !NODE_BUILTINS.has(root)) {
          externalMissingCount++;
          add({ title: "Import externo não declarado diretamente", severity: "low", category: "dependency", file: file.path, evidence: `Pacote importado: ${root}`, impact: "A instalação pode depender de dependência transitiva ou hoisting acidental.", recommendation: "Verifique se o pacote deve constar em dependencies/devDependencies; considere workspaces e aliases antes de alterar.", confidence: "medium" });
        }
      }
    }
  }

  const allCode = codeFiles.map((file) => allText.get(file.path) || "").join("\n");
  const declaredSymbols = new Map<string, string>();
  for (const file of codeFiles) {
    const code = allText.get(file.path) || "";
    for (const match of code.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) {
      if (!declaredSymbols.has(match[1])) declaredSymbols.set(match[1], file.path);
    }
  }
  let potentiallyUnused = 0;
  for (const [symbol, file] of declaredSymbols) {
    const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const occurrences = (allCode.match(new RegExp(`\\b${escaped}\\b`, "g")) || []).length;
    if (occurrences <= 1 && !/^index\./i.test(file.split("/").pop() || "")) {
      potentiallyUnused++;
      if (potentiallyUnused <= 25) add({ title: "Export aparentemente sem referências internas", severity: "info", category: "dead-code", file, evidence: `Export "${symbol}" aparece apenas na declaração entre os arquivos lidos.`, impact: "Pode ser código não utilizado, mas consumidores externos, rotas dinâmicas ou imports fora do escopo podem utilizá-lo.", recommendation: "Confirme referências globais, exports públicos e carregamento dinâmico antes de remover.", confidence: "low" });
    }
  }

  for (const file of files.filter((item) => /\.(tsx|jsx|html)$/i.test(item.path))) {
    const code = allText.get(file.path) || "";
    for (const match of code.matchAll(/<button\b([^>]*)>/gi)) {
      const attrs = match[1];
      if (!/\bonClick\s*=|\btype\s*=\s*["']submit["']|\bhref\s*=|\bdisabled\b/i.test(attrs)) {
        add({ title: "Botão requer verificação de ação", severity: "info", category: "functionality", file: file.path, evidence: match[0].slice(0, 180), impact: "O botão pode não executar uma ação se não houver handler ou mecanismo associado.", recommendation: "Verifique handlers herdados, delegação de eventos e comportamento do componente antes de classificar como inoperante.", confidence: "low" });
      }
    }
  }


  // Sinais de segurança: são triagem estática, não prova automática de explorabilidade.
  for (const file of files) {
    const code = allText.get(file.path) || "";
    const securityChecks: Array<{ pattern: RegExp; title: string; severity: string; evidence: (m: RegExpMatchArray) => string; impact: string; recommendation: string }> = [
      { pattern: /\beval\s*\(/g, title: "Uso de eval requer revisão de segurança", severity: "medium", evidence: m => m[0], impact: "Executar strings como código pode abrir caminho para injeção se a entrada for controlável por usuário.", recommendation: "Remova eval quando possível; se indispensável, demonstre que a origem é confiável e validada." },
      { pattern: /dangerouslySetInnerHTML\s*=|\.innerHTML\s*=/g, title: "Inserção de HTML exige validação contra XSS", severity: "medium", evidence: m => m[0], impact: "HTML não confiável inserido diretamente pode permitir execução de scripts no navegador.", recommendation: "Prefira renderização segura; sanitize conteúdo não confiável com biblioteca apropriada e valide a origem." },
      { pattern: /(?:api[_-]?key|client[_-]?secret|private[_-]?key|access[_-]?token)\s*[:=]\s*["'][A-Za-z0-9_\-\/+]{16,}["']/gi, title: "Possível segredo embutido no código", severity: "high", evidence: m => m[0].slice(0, 100), impact: "Credenciais versionadas podem ser extraídas por quem tem acesso ao repositório.", recommendation: "Revogue credenciais expostas e mova segredos para variáveis de ambiente/secret manager." }
    ];
    for (const check of securityChecks) {
      check.pattern.lastIndex = 0;
      const match = check.pattern.exec(code);
      if (match) add({ title: check.title, severity: check.severity, category: "security", file: file.path, evidence: check.evidence(match), impact: check.impact, recommendation: check.recommendation, confidence: "low" });
    }
  }

  // Resumo da camada visual disponível para orientar revisão de CSS e componentes.
  const styleFiles = files.filter(file => /\.(css|scss|html)$/i.test(file.path));
  const uiFiles = files.filter(file => /\.(tsx|jsx|vue|svelte|astro|html)$/i.test(file.path));
  const visualSummary = `Arquivos de estilo/HTML lidos: ${styleFiles.length}; componentes/templates de interface lidos: ${uiFiles.length}; caminhos de estilo: ${styleFiles.map(file => file.path).slice(0, 40).join(", ") || "nenhum"}`;

  const graphSummary = [
    `Arquivos de código lidos: ${codeFiles.length}`,
    `Imports encontrados: ${importCount}`,
    `Imports locais não resolvidos: ${unresolvedCount}`,
    `Imports externos possivelmente não declarados: ${externalMissingCount}`,
    `Exports com possível ausência de referências internas: ${potentiallyUnused}`
  ].join("; ");

  return {
    filesFound: allPaths.length,
    filesRead: files.length,
    bytesRead,
    skippedFiles,
    inventory: allPaths.slice(0, 500),
    files,
    findings: findings.slice(0, 80),
    packageSummary,
    graphSummary,
    visualSummary
  };
}

export const SCAN_LIMITS = { MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, IGNORE, SOURCE_EXTENSIONS };
