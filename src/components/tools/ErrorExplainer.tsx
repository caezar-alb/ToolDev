import React, { useState, useMemo, useRef, useEffect } from 'react';
import { validateErrorInput } from '../../utils/errorInputValidation';
import {
  formatUsageReset,
  getToolUsage,
  type AiUsageSnapshot,
} from '../../utils/anonymousUsage';
import { useAuth } from '../../context/AuthContext';
import {
  Bug,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileCode,
  Terminal,
  HelpCircle,
  MessageSquare,
  Cpu,
} from 'lucide-react';

interface ErrorExplanation {
  category: string;
  runtime: string;
  errorName: string;
  summary: string;
  cause: string;
  whyItHappens: string;
  solutionSteps: string[];
  evidence?: string[];
  reportedContext?: string[];
  hypotheses?: string[];
  missingEvidence?: string[];
  confidence?: 'high' | 'medium' | 'low';
  needsClarification?: boolean;
  clarifyingQuestions?: string[];
  codeNote?: string;
  codeBefore: string;
  codeAfter: string;
  preventionTip: string;
  severity: 'high' | 'medium' | 'low';
}


const PRESET_ERRORS = [
  {
    label: "Cannot read properties of undefined (reading 'map')",
    category: "JavaScript / React",
    text: "TypeError: Cannot read properties of undefined (reading 'map')\n    at UserList (UserList.tsx:18:24)\n    at renderWithHooks (react-dom.development.js:14985:18)",
  },
  {
    label: "net::ERR_BLOCKED_BY_CLIENT (AdBlock / Extensão)",
    category: "Navegador / AdBlock",
    text: "GET https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js net::ERR_BLOCKED_BY_CLIENT\nFailed to load resource: net::ERR_BLOCKED_BY_CLIENT",
  },
  {
    label: "CORS policy: No 'Access-Control-Allow-Origin'",
    category: "Rede / API",
    text: "Access to fetch at 'https://api.meuservico.com/dados' from origin 'http://localhost:3000' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.",
  },
  {
    label: "Hydration failed because initial UI does not match",
    category: "React / Next.js",
    text: "Error: Hydration failed because the initial UI does not match what was rendered on the server.\nWarning: Expected server HTML to contain a matching <p> in <div>.",
  },
  {
    label: "listen EADDRINUSE: address already in use :::3000",
    category: "Node.js / Express",
    text: "Error: listen EADDRINUSE: address already in use :::3000\n    at Server.setupListenHandle [as _listen2] (node:net:1872:16)\n    at listenInCluster (node:net:1920:12)",
  },
  {
    label: "Too many re-renders. React limits the number",
    category: "React Hooks",
    text: "Error: Too many re-renders. React limits the number of renders to prevent an infinite loop.\n    at renderWithHooks (react-dom.development.js:16305:1)",
  },
  {
    label: "Module not found: Can't resolve '@/components/Button'",
    category: "TypeScript / Vite",
    text: "Error: Failed to resolve import \"@/components/Button\" from \"src/pages/Home.tsx\". Does the file exist?\nPlugin: vite:import-analysis",
  },
  {
    label: "Git: Your local changes would be overwritten by merge",
    category: "Git",
    text: "error: Your local changes to the following files would be overwritten by merge:\n\tsrc/App.tsx\nPlease commit your changes or stash them before you merge.",
  },
];

export const ErrorExplainer: React.FC = () => {
  const { user, openAuthModal, getUserQuota, consumeUserQuota } = useAuth();
  const [errorInput, setErrorInput] = useState('');
  const [contextInput, setContextInput] = useState('');
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<ErrorExplanation | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const analysisControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (user) {
      getUserQuota('error-explainer')
        .then((result) => {
          setUsage(result);
          setUsageUnavailable(false);
        })
        .catch(() => {
          getToolUsage('error-explainer')
            .then((res) => {
              setUsage(res);
              setUsageUnavailable(false);
            })
            .catch(() => setUsageUnavailable(true));
        });
    } else {
      getToolUsage('error-explainer')
        .then((result) => {
          setUsage(result);
          setUsageUnavailable(false);
        })
        .catch(() => setUsageUnavailable(true));
    }
  }, [user, getUserQuota]);

  const refreshUsage = async () => {
    try {
      if (user) {
        const quota = await getUserQuota('error-explainer');
        setUsage(quota);
        setUsageUnavailable(false);
        return quota;
      }
      const result = await getToolUsage('error-explainer');
      setUsage(result);
      setUsageUnavailable(false);
      return result;
    } catch {
      setUsageUnavailable(true);
      return null;
    }
  };

  // A análise só é iniciada quando o usuário solicita explicitamente.
  const invalidateAnalysis = () => {
    analysisControllerRef.current?.abort();
    analysisControllerRef.current = null;
    setHasAnalyzed(false);
    setAiAnalysis(null);
    setAnalysisError(null);
    setIsAnalyzing(false);
  };

  const handleAnalyze = async () => {
    if (!user) {
      openAuthModal(
        'signin',
        'Para analisar erros e gerar soluções estruturadas com IA, é obrigatório entrar com sua conta.'
      );
      return;
    }

    const currentError = errorInput.trim();
    const currentContext = contextInput.trim();
    const validation = validateErrorInput(currentError);

    if (isAnalyzing) return;
    if (!validation.valid) {
      setAnalysisError(validation.message || 'Cole uma mensagem de erro técnico válida.');
      return;
    }

    if (user) {
      try {
        const userQuota = await getUserQuota('error-explainer');
        if (userQuota.remaining <= 0) {
          setAnalysisError(
            'Você já utilizou suas 7 solicitações desta ferramenta no Firestore. ' +
              formatUsageReset(userQuota.resetAt)
          );
          setUsage(userQuota);
          return;
        }
      } catch (quotaErr) {
        console.warn('Could not pre-verify Firestore quota:', quotaErr);
      }
    } else if (usage && usage.remaining <= 0) {
      setAnalysisError(
        'Você já utilizou suas 7 solicitações desta ferramenta. ' +
          formatUsageReset(usage.resetAt)
      );
      return;
    }

    analysisControllerRef.current?.abort();
    const controller = new AbortController();
    analysisControllerRef.current = controller;

    setHasAnalyzed(true);
    setAiAnalysis(null);
    setAnalysisError(null);
    setIsAnalyzing(true);

    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'explain',
          error: currentError,
          context: currentContext || undefined,
        }),
        signal: controller.signal,
      });

      const data = (await response.json()) as {
        analysis?: ErrorExplanation;
        error?: string;
        usage?: AiUsageSnapshot;
      };

      if (!response.ok || !data.analysis) {
        throw new Error(data.error || 'Não foi possível analisar o erro agora.');
      }

      if (user) {
        try {
          const consumeResult = await consumeUserQuota('error-explainer');
          setUsage(consumeResult.quota);
        } catch (consumeErr) {
          console.warn('Could not record Firestore usage:', consumeErr);
        }
      } else if (data.usage) {
        setUsage(data.usage);
      }

      if (!controller.signal.aborted) setAiAnalysis(data.analysis);
    } catch (error) {
      if (!controller.signal.aborted) {
        setAnalysisError(
          error instanceof Error ? error.message : 'Falha ao consultar a IA.'
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsAnalyzing(false);
        analysisControllerRef.current = null;
      }
      await refreshUsage();
    }
  };

  useEffect(() => {
    return () => analysisControllerRef.current?.abort();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(id);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handlePaste = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        invalidateAnalysis();
        setErrorInput(clipText);
      }
    } catch {
      // Fallback
    }
  };

  const handleSelectPreset = (text: string) => {
    invalidateAnalysis();
    setErrorInput(text);
  };

  // Structured Error Analysis Engine (100% Local / Zero API)
  const localAnalysis: ErrorExplanation | null = useMemo(() => {
    if (!validateErrorInput(errorInput).valid) return null;

    const raw = errorInput.toLowerCase();

    // 0. net::ERR_BLOCKED_BY_CLIENT / AdBlock
    if (raw.includes('err_blocked_by_client') || raw.includes('adblock') || raw.includes('adsbygoogle')) {
      return {
        category: 'Navegador / Bloqueador de Anúncios (AdBlock)',
        runtime: 'Browser Network Engine',
        errorName: 'net::ERR_BLOCKED_BY_CLIENT: Requisição Interceptada por Extensão',
        summary: 'Uma extensão instalada no navegador (como uBlock Origin, AdGuard ou Brave Shields) bloqueou o carregamento do recurso antes da rede.',
        cause: 'O navegador possui listas de filtros que comparam URLs e cancelam requisições com termos como ads, analytics, tracker ou nomes de scripts conhecidos.',
        whyItHappens: 'Os bloqueadores de anúncios interceptam chamadas webRequest do navegador e retornam ERR_BLOCKED_BY_CLIENT em vez de enviar pacotes à internet.',
        solutionSteps: [
          'Se for no seu navegador de testes: pause a extensão de bloqueio ou coloque o localhost na Whitelist.',
          'Se for no seu código: não nomeie arquivos internos com palavras como ads, tracker ou pixel.',
          'Use endpoints proxy locais no backend (/api/events) para evitar filtros de terceiros.',
        ],
        codeBefore: `// ❌ Requisição direta a script frequentemente bloqueado:\nfetch('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');`,
        codeAfter: `// ✅ Tratar graciosamente caso extensões bloqueiem o recurso:\ntry {\n  const req = await fetch('/api/recurso-interno');\n} catch (err) {\n  console.warn('Recurso cancelado pelo cliente (AdBlock):', err);\n}`,
        preventionTip: 'Sempre forneça fallbacks em sua aplicação caso scripts externos de analytics ou fontes sejam bloqueados.',
        severity: 'high',
      };
    }

    // 1. TypeError: Cannot read properties of undefined / null
    if (
      raw.includes('cannot read properties of undefined') ||
      raw.includes('cannot read property') ||
      raw.includes('is not defined') ||
      raw.includes('reading \'map\'') ||
      raw.includes('reading \'filter\'') ||
      raw.includes('reading \'length\'')
    ) {
      const matchProp = errorInput.match(/reading ['"]?([a-zA-Z0-9_$]+)['"]?/i);
      const propName = matchProp ? matchProp[1] : 'propriedade';

      return {
        category: 'JavaScript / TypeScript Runtime',
        runtime: 'Navegador / V8 Engine',
        errorName: `TypeError: Tentativa de acessar '.${propName}' em valor undefined`,
        summary: `Você tentou acessar a propriedade ou chamar o método '.${propName}' em uma variável, objeto ou array que ainda não foi carregado ou está vazio (undefined/null).`,
        cause: `Geralmente ocorre em chamadas de API assíncronas (como fetch/useEffect) onde o estado do componente renderiza antes da resposta chegar, ou quando o objeto recebido não contém a chave esperada.`,
        whyItHappens: `O JavaScript executa a primeira renderização do componente de forma síncrona. Se o estado inicial for 'undefined' em vez de um array vazio '[]' ou objeto '{}', a chamada a '.${propName}' quebra a aplicação imediatamente.`,
        solutionSteps: [
          `Use Optional Chaining (?.) ao acessar a propriedade (ex: dados?.${propName}).`,
          `Defina um valor inicial seguro no useState (ex: useState([]) em vez de useState()).`,
          `Adicione uma cláusula de guarda (loading state) antes de renderizar a lista.`,
          `Garanta um valor padrão com o operador de coalescência nula (dados ?? []).`,
        ],
        codeBefore: `// ❌ Incorreto: quebra se 'produtos' ainda for undefined\nconst [produtos, setProdutos] = useState();\n\nreturn (\n  <ul>\n    {produtos.map(p => <li key={p.id}>{p.nome}</li>)}\n  </ul>\n);`,
        codeAfter: `// ✅ Corrigido: valor inicial seguro e optional chaining\nconst [produtos, setProdutos] = useState([]);\n\nreturn (\n  <ul>\n    {produtos?.map(p => (\n      <li key={p.id}>{p?.nome ?? 'Sem nome'}</li>\n    ))}\n  </ul>\n);`,
        preventionTip: `Sempre tipifique suas interfaces no TypeScript e utilize 'item?.propriedade' para proteger contra dados aninhados assíncronos.`,
        severity: 'high',
      };
    }

    // 2. Too many re-renders
    if (raw.includes('too many re-renders') || raw.includes('infinite loop')) {
      return {
        category: 'React Hooks & State',
        runtime: 'React Reconciler',
        errorName: 'Too many re-renders: Loop Infinito de Renderização no React',
        summary: 'O componente entrou em um ciclo sem fim de atualizações de estado e o React interrompeu a execução para proteger a CPU do computador.',
        cause: 'Um setState foi chamado diretamente durante a fase de renderização do componente ou dentro do corpo de um evento sem função anônima.',
        whyItHappens: 'Toda alteração de estado dispara nova renderização. Se a função é executada imediatamente (ex: onClick={setX(1)}), ela chama o setState novamente a cada frame.',
        solutionSteps: [
          'Troque chamadas imediatas em listeners por callbacks: onClick={() => setContador(1)}.',
          'Se estiver usando useEffect, revise a lista de dependências para não atualizar um estado que esteja na própria lista.',
          'Nunca execute setState no topo do corpo da função do componente.',
        ],
        codeBefore: `// ❌ Incorreto: Dispara setState imediatamente na renderização\nfunction Botao() {\n  const [ativo, setAtivo] = useState(false);\n  return <button onClick={setAtivo(!ativo)}>Clique</button>;\n}`,
        codeAfter: `// ✅ Corrigido: Envolva em uma arrow function para disparar apenas no evento\nfunction Botao() {\n  const [ativo, setAtivo] = useState(false);\n  return <button onClick={() => setAtivo(prev => !prev)}>Clique</button>;\n}`,
        preventionTip: 'Sempre passe funções anônimas () => ... para handlers de eventos no React.',
        severity: 'high',
      };
    }

    // 3. CORS Policy Error
    if (raw.includes('cors') || raw.includes('access-control-allow-origin') || raw.includes('cross-origin')) {
      return {
        category: 'Segurança Web / HTTP',
        runtime: 'Browser Security Sandbox (CORS)',
        errorName: 'CORS Policy: Requisição Bloqueada pelo Navegador',
        summary: 'O navegador bloqueou a requisição porque o servidor de destino não enviou o cabeçalho HTTP Access-Control-Allow-Origin autorizando sua origem.',
        cause: 'Seu frontend (ex: http://localhost:3000) está rodando em uma porta ou domínio diferente do backend (ex: api.com ou porta 8080). Por segurança, o navegador impede leitura da resposta.',
        whyItHappens: 'CORS é uma política de segurança nativa do navegador (Same-Origin Policy) para evitar que páginas maliciosas leiam dados privados de APIs de outros domínios sem autorização.',
        solutionSteps: [
          'No Backend: Instale o middleware de cors (ex: npm install cors no Express) e habilite app.use(cors()).',
          'No Desenvolvimento: Configure um proxy no seu vite.config.ts para redirecionar /api para o backend.',
          'Nunca desative a segurança do navegador como solução final.',
        ],
        codeBefore: `// ❌ Backend Express sem liberar a origem do frontend\nconst express = require('express');\nconst app = express();\n\napp.get('/api/dados', (req, res) => {\n  res.json({ status: 'ok' });\n});`,
        codeAfter: `// ✅ Backend Express com CORS habilitado corretamente\nconst express = require('express');\nconst cors = require('cors');\nconst app = express();\n\napp.use(cors({\n  origin: ['http://localhost:3000', 'https://meuapp.com'],\n  credentials: true\n}));`,
        preventionTip: 'No Vite, use a opção server.proxy no vite.config.ts para que todas as chamadas /api sejam enviadas para o mesmo host.',
        severity: 'high',
      };
    }

    // 4. React Hydration Error
    if (raw.includes('hydration failed') || raw.includes('did not match') || raw.includes('server html')) {
      return {
        category: 'React / Next.js / SSR',
        runtime: 'React Hydration Reconciler',
        errorName: 'React Hydration Mismatch: HTML do Servidor Diferente do Cliente',
        summary: 'O HTML gerado no lado do servidor (SSR) difere do primeiro HTML renderizado no cliente (browser), quebrando a montagem da árvore do React.',
        cause: 'Uso de APIs exclusivas do navegador (como window, localStorage, new Date(), Math.random()) durante a renderização inicial no servidor.',
        whyItHappens: 'No SSR, o servidor gera uma estrutura HTML estática. Quando o bundle JS chega ao browser, o React compara o DOM com o estado inicial. Se houver discrepância de texto ou tags, a hidratação falha.',
        solutionSteps: [
          'Mova acessos a window, localStorage e navigator para dentro de um useEffect(() => { ... }, []).',
          'Use um estado boolean isMounted = false que só vira true dentro do useEffect.',
          'Verifique se tags HTML estão aninhadas corretamente (nunca coloque <div> dentro de <p>).',
        ],
        codeBefore: `// ❌ Incorreto: localStorage e window não existem no servidor\nexport default function Header() {\n  const tema = localStorage.getItem('theme'); // Quebra no SSR\n  return <div>{window.innerWidth > 768 ? 'Desktop' : 'Mobile'}</div>;\n}`,
        codeAfter: `// ✅ Corrigido: Executa código específico do browser no useEffect\nexport default function Header() {\n  const [isMounted, setIsMounted] = useState(false);\n  const [tema, setTema] = useState('dark');\n\n  useEffect(() => {\n    setIsMounted(true);\n    setTema(localStorage.getItem('theme') || 'dark');\n  }, []);\n\n  if (!isMounted) return null;\n  return <div>Tema: {tema}</div>;\n}`,
        preventionTip: 'Evite renderizar valores que variam entre servidor e cliente na árvore principal sem esperar a montagem no cliente.',
        severity: 'medium',
      };
    }

    // 5. EADDRINUSE (Port already in use)
    if (raw.includes('eaddrinuse') || raw.includes('address already in use')) {
      const matchPort = errorInput.match(/[:](\d{2,5})/);
      const port = matchPort ? matchPort[1] : '3000';

      return {
        category: 'Node.js / Sistema Operacional',
        runtime: 'Networking / TCP Socket',
        errorName: `Porta ${port} já em uso (EADDRINUSE)`,
        summary: `O servidor Node.js/Vite não conseguiu iniciar porque a porta de rede ${port} já está ocupada por outro processo em execução.`,
        cause: `Outra instância da aplicação (ou outro servidor como Docker ou processo em background) já está escutando na porta ${port}.`,
        whyItHappens: 'Os sistemas operacionais não permitem que dois processos distintos bindem simultaneamente na mesma porta TCP do mesmo IP.',
        solutionSteps: [
          `No terminal Linux/macOS: execute 'lsof -i :${port}' para ver o PID do processo.`,
          `Finalize o processo com 'kill -9 <PID>' ou 'npx kill-port ${port}'.`,
          `No Windows (PowerShell): execute 'npx kill-port ${port}'.`,
          `Ou inicie a aplicação em outra porta (ex: PORT=3001 npm run dev).`,
        ],
        codeBefore: `# ❌ Erro ao tentar rodar dev na porta ocupada\n$ npm run dev\nError: listen EADDRINUSE: address already in use :::${port}`,
        codeAfter: `# ✅ Corrigido: Encontrar e encerrar o processo anterior\n$ npx kill-port ${port}\n# Em seguida, inicie novamente:\n$ npm run dev`,
        preventionTip: 'Sempre encerre seus servidores com Ctrl+C no terminal em vez de fechar a janela abruptamente.',
        severity: 'medium',
      };
    }

    // 6. Module Not Found
    if (raw.includes('cannot find module') || raw.includes('module not found') || raw.includes('failed to resolve import')) {
      return {
        category: 'Build & Bundler (Vite / Node / Webpack)',
        runtime: 'Module Resolution Engine',
        errorName: 'Módulo ou Arquivo Não Encontrado (Module Not Found)',
        summary: 'O empacotador (Vite/Webpack) ou o Node.js tentou importar um arquivo ou pacote npm, mas não encontrou o caminho no disco.',
        cause: 'Caminho relativo incorreto, extensão omitida, pacote npm não instalado no package.json, ou alias de caminho (@/) mal configurado.',
        whyItHappens: 'O bundler analisa a árvore de importações estaticamente. Se a resolução do caminho relativo ou da pasta node_modules resultar em arquivo inexistente, o build é abortado.',
        solutionSteps: [
          'Se for um pacote npm: execute npm install <nome-do-pacote>.',
          'Se for um arquivo local: confira se o arquivo existe e confere maiúsculas e minúsculas.',
          'Se estiver usando alias @/: confira se paths estão configurados no tsconfig.json e no vite.config.ts.',
        ],
        codeBefore: `// ❌ Incorreto: Caminho errado ou alias não configurado\nimport { Button } from '@/components/Button';`,
        codeAfter: `// ✅ Corrigido: Usar caminho relativo direto ou configurar alias\nimport { Button } from '../components/Button.tsx';`,
        preventionTip: 'Mantenha extensões explícitas (.tsx/.ts) nos imports internos para evitar ambiguidades.',
        severity: 'high',
      };
    }

    // 7. Git Conflict / Overwrite
    if (raw.includes('would be overwritten by merge') || raw.includes('conflict') || raw.includes('merge conflict')) {
      return {
        category: 'Versionamento de Código / Git',
        runtime: 'Git Version Control',
        errorName: 'Conflito de Arquivos Não Commitados no Git',
        summary: 'O Git se recusa a mesclar alterações remotas porque você modificou arquivos localmente que seriam sobrescritos.',
        cause: 'Existem edições locais no seu diretório de trabalho nos mesmos arquivos que foram alterados na branch remota que você está tentando puxar.',
        whyItHappens: 'O Git é projetado para nunca perder trabalho silenciosamente. Se ele aplicasse o pull diretamente, alterações não salvas seriam apagadas.',
        solutionSteps: [
          'Opção 1 (Guardar temporariamente): execute git stash, depois git pull e por fim git stash pop.',
          'Opção 2 (Salvar em commit): execute git add . e git commit -m "WIP", depois git pull --rebase.',
        ],
        codeBefore: `# ❌ Tentando puxar com alterações soltas no diretório\n$ git pull origin main\nerror: Your local changes would be overwritten by merge`,
        codeAfter: `# ✅ Corrigido: Guarde no stash, faça o pull e recupere suas alterações\n$ git stash\n$ git pull origin main\n$ git stash pop`,
        preventionTip: 'Crie o hábito de trabalhar em branches separadas (git checkout -b feature/...) em vez de commitar direto na main.',
        severity: 'medium',
      };
    }

    // Generic Fallback Diagnostic
    const lines = errorInput.split('\n').filter((l) => l.trim().length > 0);
    const firstLine = lines[0] || 'Erro Desconhecido';
    const fileMatch = errorInput.match(/([a-zA-Z0-9_\-./\\]+\.[a-zA-Z0-9]+):(\d+):?(\d+)?/);
    const identifiedFile = fileMatch ? `${fileMatch[1]} (Linha ${fileMatch[2]})` : 'Arquivo não identificado no stack trace';

    return {
      category: 'Diagnóstico Geral de Terminal & Stack Trace',
      runtime: 'Interpretador / Compilador',
      errorName: firstLine.slice(0, 80),
      summary: `Foi detectada uma falha de execução reportada em: ${identifiedFile}.`,
      cause: `O runtime encontrou uma instrução que violou as regras de sintaxe, tipos ou execução. O stack trace indica o ponto exato da interrupção.`,
      whyItHappens: `Quando uma exceção não é tratada por um bloco try/catch ou o compilador encontra incompatibilidade estática, o fluxo de execução é pausado e os frames de chamada são impressos.`,
      solutionSteps: [
        `Abra o arquivo ${identifiedFile} na linha indicada e verifique a variável ou método executado imediatamente antes do erro.`,
        `Adicione console.log(...) ou um breakpoint logo acima da linha com problema para inspecionar os valores em tempo real.`,
        `Envolva a operação em um bloco try { ... } catch (err) { console.error(err) } para evitar a quebra global da aplicação.`,
        `Verifique se todas as dependências estão instaladas com 'npm install' e o build do TypeScript compila com 'npx tsc --noEmit'.`,
      ],
      codeBefore: `// ❌ Linha onde ocorreu a interrupção:\n// Verifique o arquivo: ${identifiedFile}\noperacaoCritica(); // Disparou: ${firstLine.slice(0, 60)}`,
      codeAfter: `// ✅ Protegendo a execução com tratamento de exceções:\ntry {\n  const resultado = operacaoCritica();\n  console.log('Sucesso:', resultado);\n} catch (error) {\n  console.error('Falha tratada com sucesso:', error);\n}`,
      preventionTip: 'Use linters estritos (ESLint + TypeScript strict mode) para capturar erros em tempo de desenvolvimento.',
      severity: 'medium',
    };
  }, [errorInput]);

  const analysis = aiAnalysis ?? (isAnalyzing ? null : localAnalysis);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 animate-fade-in text-neutral-100">
      {/* Header with Title and Mode Switcher */}
      <div className="border-b border-[#242424] pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#00e676]/10 border border-[#00e676]/30 text-[#00e676] flex items-center justify-center shadow-[0_0_20px_rgba(0,230,118,0.3)]">
              <Bug className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
                  Explicador de Erros & IA Dev
                </h1>
                <span className="text-[10px] font-mono font-bold text-[#00e676] bg-[#00e676]/10 px-2 py-0.5 rounded border border-[#00e676]/30">
                  IA Groq • API protegida
                </span>
              </div>
              <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                Cole uma mensagem de erro técnico. Textos comuns e perguntas não são enviados à IA.
              </p>
            </div>
          </div>
        </div>

      </div>

      {/* TAB 1: STRUCTURED ERROR EXPLAINER */}
      <div className="space-y-6">
          {/* Preset Error Pills */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-400 uppercase tracking-wider">
              <div className="flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-[#00e676]" />
                <span>Exemplos comuns para testar:</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePaste}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-[#1e1e1e] hover:bg-[#282828] border border-[#2e2e2e] transition-all"
                >
                  <Copy className="w-3 h-3 text-[#00e676]" />
                  <span>Colar</span>
                </button>
                {errorInput && (
                  <button
                    onClick={() => {
                      invalidateAnalysis();
                      setErrorInput('');
                      setContextInput('');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-neutral-400 hover:text-white bg-[#181818] hover:bg-[#222222] border border-[#2e2e2e] transition-all"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESET_ERRORS.map((preset, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSelectPreset(preset.text)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-300 bg-[#161616] hover:bg-[#222222] border border-[#262626] hover:border-[#00e676]/40 transition-all text-left flex items-center gap-1.5"
                >
                  <span className="text-[10px] text-[#00e676] font-mono">[{preset.category}]</span>
                  <span className="truncate max-w-[220px] sm:max-w-[300px]">{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Input Textarea Card */}
          <div className="bg-[#181818] border border-[#262626] rounded-2xl p-5 shadow-xl relative">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
                <FileCode className="w-4 h-4 text-[#00e676]" />
                <span>Cole o Erro, Stack Trace ou Log do Terminal:</span>
              </label>
              <span className="text-[11px] font-mono text-neutral-500">
                {errorInput.length} caracteres • {errorInput.split('\n').length} linhas
              </span>
            </div>

            <textarea
              value={errorInput}
              onChange={(e) => {
                invalidateAnalysis();
                setErrorInput(e.target.value);
              }}
              placeholder="Cole aqui a mensagem de erro do terminal, console ou stack trace...&#10;&#10;Exemplo:&#10;TypeError: Cannot read properties of undefined (reading 'map')&#10;    at UserList.tsx:24:18"
              rows={5}
              className="w-full bg-[#111111] border border-[#2e2e2e] focus:border-[#00e676] rounded-xl p-4 text-white font-mono text-xs sm:text-sm placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-[#00e676]/20 transition-all resize-y"
            />
            {errorInput.trim() && !validateErrorInput(errorInput).valid && (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed text-amber-200">
                <span className="font-bold">Entrada não reconhecida como erro.</span>{' '}
                {validateErrorInput(errorInput).message}
              </div>
            )}

            <div className="mt-4">
              <div className="flex items-center justify-between gap-3 mb-2">
                <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#00e676]" />
                  <span>Contexto adicional <span className="text-neutral-500 normal-case">(opcional)</span></span>
                </label>
                <span className="text-[11px] font-mono text-neutral-500">
                  {contextInput.length}/12.000
                </span>
              </div>
              <textarea
                value={contextInput}
                onChange={(e) => {
                  invalidateAnalysis();
                  setContextInput(e.target.value);
                }}
                maxLength={12000}
                placeholder="Conte um pouco mais sobre o problema: linguagem/framework, arquivo e trecho de código, o que você estava tentando fazer e em que momento o erro aparece..."
                rows={3}
                className="w-full bg-[#111111] border border-[#2e2e2e] focus:border-[#00e676] rounded-xl p-4 text-white text-xs sm:text-sm placeholder-neutral-600 focus:outline-none focus:ring-2 focus:ring-[#00e676]/20 transition-all resize-y"
              />
              <p className="mt-1.5 text-[11px] text-neutral-500">
                Esse campo ajuda a IA a entender seu projeto. Você pode deixar em branco.
              </p>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-[#242424]">
              <div className="flex items-center gap-2 text-xs text-neutral-400">
                <Cpu className="w-4 h-4 text-[#00e676] shrink-0" />
                <span>A análise só começa quando você clicar no botão. Contexto adicional é opcional.</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    void handleAnalyze();
                  }}
                  disabled={!validateErrorInput(errorInput).valid || isAnalyzing || !usage || usage.remaining === 0}
                  className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-[#00e676] hover:bg-[#00c853] text-black shadow-lg shadow-[#00e676]/25 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Analisar com IA</span>
                </button>
              </div>
            </div>
            <div className="mt-4 border-t border-[#242424] pt-3">
              <div className="flex items-center justify-between gap-3 text-[10px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-neutral-300">
                    {usage ? usage.remaining + ' de 7 análises restantes' : '7 análises por período de 24 horas'}
                  </span>
                  {user && (
                    <span className="text-[8px] font-bold text-[#00e676] bg-[#00e676]/10 border border-[#00e676]/20 px-1.5 py-0.5 rounded tracking-wider uppercase font-mono">
                      Firestore
                    </span>
                  )}
                </div>
                <span className="text-neutral-500">
                  {usage ? formatUsageReset(usage.resetAt) : 'Limite renovável'}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#292f2b]">
                <div
                  className="h-full rounded-full bg-[#00e676] transition-all"
                  style={{ width: (usage ? (usage.used / usage.limit) * 100 : 0) + '%' }}
                />
              </div>
              {usageUnavailable && (
                <p className="mt-2 text-[10px] text-amber-300/80">
                  Não foi possível consultar sua franquia. Recarregue a ferramenta para iniciar a identificação segura deste navegador.
                </p>
              )}
            </div>
          </div>

          {isAnalyzing && (
            <div className="rounded-xl border border-[#00e676]/30 bg-[#00e676]/5 px-4 py-3 text-sm text-[#00e676] flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-spin" />
              A IA está analisando o erro e preparando a explicação...
            </div>
          )}

          {analysisError && !aiAnalysis && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
              A análise online falhou: {analysisError}. Exibindo o diagnóstico local como alternativa.
            </div>
          )}

          {/* Analysis Result Section */}
          {hasAnalyzed && analysis && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
              {/* Main Diagnosis Banner */}
              <div className="bg-[#181818] border border-[#2e2e2e] rounded-2xl p-6 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-80 h-80 bg-[#00e676]/[0.03] rounded-full blur-3xl pointer-events-none" />

                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#00e676]/10 text-[#00e676] border border-[#00e676]/30">
                    {analysis.category}
                  </span>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-[#222222] text-neutral-300 border border-[#2e2e2e]">
                    {analysis.runtime}
                  </span>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/30">
                    Severidade: {analysis.severity === 'high' ? 'Alta' : analysis.severity === 'low' ? 'Baixa' : 'Média'}
                  </span>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#222222] text-neutral-300 border border-[#2e2e2e]">
                    Confiança: {analysis.confidence === 'high' ? 'Alta' : analysis.confidence === 'medium' ? 'Média' : 'Baixa'}
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  {analysis.errorName}
                </h2>

                <p className="mt-3 text-sm sm:text-base text-neutral-200 leading-relaxed font-medium">
                  {analysis.summary}
                </p>
                {analysis.needsClarification && (
                  <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                    <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider mb-2">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Precisamos confirmar uma informação</span>
                    </div>
                    <ul className="space-y-2">
                      {(analysis.clarifyingQuestions ?? []).map((question, idx) => (
                        <li key={idx} className="text-sm text-neutral-200 leading-relaxed">{question}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[11px] text-neutral-400">
                      Até essa informação ser confirmada, a IA não vai escolher um valor nem sugerir uma alteração que dependa dele.
                    </p>
                  </div>
                )}
              </div>

              {/* Deep Explanation Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Causa Raiz */}
                <div className="bg-[#181818] border border-[#262626] rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{analysis.needsClarification ? 'O que sabemos até agora' : 'Causa mais provável'}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      {analysis.cause}
                    </p>
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#242424]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-400 uppercase tracking-wider mb-1">
                      <HelpCircle className="w-3.5 h-3.5 text-[#00e676]" />
                      <span>Por que o erro acontece</span>
                    </div>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {analysis.whyItHappens}
                    </p>
                  </div>
                </div>

                {/* Passo a Passo de Resolução */}
                <div className="bg-[#181818] border border-[#262626] rounded-2xl p-6">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#00e676] uppercase tracking-wider mb-4">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Passo a Passo Para Corrigir</span>
                  </div>

                  <ul className="space-y-3">
                    {analysis.solutionSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-neutral-200">
                        <span className="w-5 h-5 rounded-full bg-[#00e676]/15 border border-[#00e676]/40 text-[#00e676] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}.
                        </span>
                        <span className="leading-relaxed">{' '}{step.replace(/^(?:\s*\d+[.)-]\s*)+/, '')}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 pt-4 border-t border-[#242424] flex flex-wrap items-start gap-2 text-xs text-neutral-400">
                    <span className="font-semibold text-white shrink-0">Dica preventiva:</span>
                    <span className="min-w-0 flex-1 leading-relaxed">{analysis.preventionTip}</span>
                  </div>
                </div>
              </div>

              {/* Evidências, contexto e incertezas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#181818] border border-[#262626] rounded-2xl p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">O que a mensagem comprova</h3>
                  {(analysis.evidence?.length ?? 0) > 0 ? (
                    <ul className="space-y-2">
                      {(analysis.evidence ?? []).map((item, idx) => <li key={idx} className="text-xs sm:text-sm text-neutral-300 leading-relaxed flex gap-2"><span className="text-emerald-400">•</span><span>{item.replace(/^\s*(?:[•●▪◦]\s*)+/, '').trim()}</span></li>)}
                    </ul>
                  ) : <p className="text-xs text-neutral-500">Nenhuma evidência objetiva foi separada pela IA.</p>}
                </div>
                <div className="bg-[#181818] border border-[#262626] rounded-2xl p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300 mb-3">Informações relatadas no contexto</h3>
                  {(analysis.reportedContext?.length ?? 0) > 0 ? (
                    <ul className="space-y-2">
                      {(analysis.reportedContext ?? []).map((item, idx) => <li key={idx} className="text-xs sm:text-sm text-neutral-300 leading-relaxed flex gap-2"><span className="text-neutral-400">•</span><span>{item.replace(/^\s*(?:[•●▪◦]\s*)+/, '').trim()}</span></li>)}
                    </ul>
                  ) : <p className="text-xs text-neutral-500">Nenhum contexto adicional foi identificado.</p>}
                </div>
                <div className="bg-[#181818] border border-amber-500/20 rounded-2xl p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-3">Hipóteses não confirmadas</h3>
                  {(analysis.hypotheses?.length ?? 0) > 0 ? (
                    <ul className="space-y-2">
                      {(analysis.hypotheses ?? []).map((item, idx) => <li key={idx} className="text-xs sm:text-sm text-neutral-300 leading-relaxed flex gap-2"><span className="text-amber-400">•</span><span>{item.replace(/^\s*(?:[•●▪◦]\s*)+/, '').trim()}</span></li>)}
                    </ul>
                  ) : <p className="text-xs text-neutral-500">Nenhuma hipótese adicional foi indicada.</p>}
                </div>
                <div className="bg-[#181818] border border-[#262626] rounded-2xl p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300 mb-3">O que falta para confirmar</h3>
                  {(analysis.missingEvidence?.length ?? 0) > 0 ? (
                    <ul className="space-y-2">
                      {(analysis.missingEvidence ?? []).map((item, idx) => <li key={idx} className="text-xs sm:text-sm text-neutral-300 leading-relaxed flex gap-2"><span className="text-neutral-500">•</span><span>{item.replace(/^\s*(?:[•●▪◦]\s*)+/, '').trim()}</span></li>)}
                    </ul>
                  ) : <p className="text-xs text-neutral-500">A IA não indicou informações adicionais necessárias.</p>}
                </div>
              </div>

              {/* Code Diff: Antes vs Depois */}
              <div className="bg-[#181818] border border-[#262626] rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
                    <Code2 className="w-4 h-4 text-[#00e676]" />
                    <span>Trecho original e sugestão de código</span>
                  </div>
                  {analysis.codeAfter.trim() && (
                    <button
                      onClick={() => handleCopy(analysis.codeAfter, 'code')}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-[#00e676] bg-[#00e676]/10 hover:bg-[#00e676]/20 border border-[#00e676]/30 transition-all"
                    >
                      {copiedType === 'code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'code' ? 'Copiado!' : 'Copiar Sugestão'}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs">
                  {/* Código Incorreto */}
                  <div className="bg-[#111111] border border-[#2e2e2e] rounded-xl p-4">
                    <div className="text-neutral-300 font-bold mb-2 pb-2 border-b border-[#2e2e2e] text-[11px] uppercase">
                      <span>Trecho original recebido — entrada</span>
                    </div>
                    {analysis.codeBefore.trim() ? (
                      <pre className="text-neutral-300 overflow-x-auto whitespace-pre leading-relaxed">
                        {analysis.codeBefore}
                      </pre>
                    ) : (
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        Você não enviou código-fonte, apenas a mensagem de erro e o contexto. Portanto, não existe um trecho original para comparar.
                      </p>
                    )}
                  </div>

                  {/* Código Corrigido */}
                  <div className="bg-[#111111] border border-[#00e676]/30 rounded-xl p-4">
                    <div className="text-[#00e676] font-bold mb-2 pb-2 border-b border-[#00e676]/20 text-[11px] uppercase">
                      <span>✅ Sugestão de código — revise antes de aplicar</span>
                    </div>
                    {analysis.codeAfter.trim() ? (
                      <>
                        <pre className="text-emerald-300 overflow-x-auto whitespace-pre leading-relaxed">
                          {analysis.codeAfter}
                        </pre>
                        <p className="mt-3 text-[11px] text-neutral-500">
                          Exemplo gerado pela IA. Ele não foi executado nem validado no seu projeto.
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-amber-200 leading-relaxed">
                        {analysis.codeNote || 'Não há informações suficientes para sugerir uma alteração segura. Envie o trecho de código e os detalhes solicitados acima para receber uma correção específica.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>


    </div>
  );
};
