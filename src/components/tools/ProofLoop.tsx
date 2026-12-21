import React, { useEffect, useMemo, useState } from 'react';
import { Github, GitBranch, Search, ShieldCheck, Play, Clock3, LockKeyhole, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatUsageReset, getToolUsage, type AiUsageSnapshot } from '../../utils/anonymousUsage';

type Repository = {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  private: boolean;
  default_branch: string;
  updated_at: string;
  html_url?: string;
};

const API_BASE = (import.meta.env.VITE_FORGEDEV_API_BASE || '').replace(/\/$/, '');
const CONNECTION_KEY = 'forgedev_proofloop_github_connection';

export const ProofLoop: React.FC = () => {
  const { user, loading, openAuthModal } = useAuth();
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [connectionToken, setConnectionToken] = useState('');
  const [notice, setNotice] = useState('Conecte o GitHub para selecionar um repositório. As análises só começam quando você clicar em “Iniciar análise”.');
  const [report, setReport] = useState<any>(null);
  const [usage, setUsage] = useState<AiUsageSnapshot | null>(null);
  const [usageUnavailable, setUsageUnavailable] = useState(false);

  const filteredRepositories = useMemo(() => repositories.filter((repo) =>
    repo.full_name.toLowerCase().includes(query.toLowerCase())
  ), [repositories, query]);

  const refreshUsage = async () => {
    if (!user) { setUsage(null); return null; }
    try {
      const idToken = await user.getIdToken();
      const result = await getToolUsage('proofloop', idToken);
      setUsage(result);
      setUsageUnavailable(false);
      return result;
    } catch {
      setUsageUnavailable(true);
      return null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user) { if (!cancelled) setUsage(null); return; }
      try {
        const idToken = await user.getIdToken();
        const result = await getToolUsage('proofloop', idToken);
        if (!cancelled) { setUsage(result); setUsageUnavailable(false); }
      } catch {
        if (!cancelled) setUsageUnavailable(true);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [user]);

  const apiHeaders = async () => {
    if (!user) throw new Error('Entre na ForgeDev para continuar.');
    const idToken = await user.getIdToken();
    return {
      Authorization: `Bearer ${idToken}`,
      'X-ProofLoop-Connection': connectionToken,
      'Content-Type': 'application/json',
    };
  };

  const loadRepositories = async (token = connectionToken) => {
    if (!user || !token) return;
    setBusy(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${API_BASE}/api/github/repositories`, {
        headers: { Authorization: `Bearer ${idToken}`, 'X-ProofLoop-Connection': token },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar seus repositórios.');
      setRepositories(data.repositories || []);
      setNotice((data.repositories || []).length
        ? 'GitHub conectado. Selecione um repositório para carregar suas branches.'
        : 'GitHub conectado, mas esta instalação ainda não tem repositórios autorizados. Edite a instalação do ProofLoop no GitHub e selecione os repositórios.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Falha ao carregar repositórios.');
      if (error instanceof Error && /Conecte novamente|sessão ForgeDev inválida/i.test(error.message)) {
        localStorage.removeItem(CONNECTION_KEY);
        setConnectionToken('');
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedConnection = params.get('proofloop_connection');
    if (returnedConnection) {
      localStorage.setItem(CONNECTION_KEY, returnedConnection);
      setConnectionToken(returnedConnection);
      params.delete('proofloop_connection');
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
      setNotice('Conexão GitHub concluída. Carregando os repositórios autorizados...');
    } else {
      setConnectionToken(localStorage.getItem(CONNECTION_KEY) || '');
    }
  }, []);

  useEffect(() => {
    if (user && connectionToken) void loadRepositories(connectionToken);
  // loadRepositories intentionally follows the signed connection token and current ForgeDev session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, connectionToken]);

  const connectGitHub = async () => {
    if (!user) {
      openAuthModal('signin', 'Entre na ForgeDev para conectar sua conta GitHub ao ProofLoop.');
      return;
    }
    setBusy(true);
    setNotice('Preparando a conexão segura com o GitHub...');
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(`${API_BASE}/api/github/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnUrl: window.location.href }),
      });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || 'Não foi possível iniciar a conexão com o GitHub.');
      window.location.assign(data.url);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Falha ao iniciar a conexão com o GitHub.');
      setBusy(false);
    }
  };

  const loadBranches = async (repo: Repository) => {
    setSelectedRepo(repo);
    setSelectedBranch('');
    setBranches([]);
    setBusy(true);
    try {
      const headers = await apiHeaders();
      const response = await fetch(`${API_BASE}/api/github/branches?repository=${encodeURIComponent(repo.full_name)}`, { headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar as branches.');
      const names = (data.branches || []).map((branch: { name: string }) => branch.name);
      setBranches(names);
      setSelectedBranch(names.includes(repo.default_branch) ? repo.default_branch : (names[0] || ''));
      setNotice(names.length ? `Branches de ${repo.full_name} carregadas. A análise continua sendo manual.` : 'Este repositório não possui branches disponíveis.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Falha ao carregar branches.');
    } finally {
      setBusy(false);
    }
  };

  const startAnalysis = async () => {
    if (!selectedRepo || !selectedBranch || !connectionToken) return;
    if (usage && usage.remaining <= 0) {
      setNotice('Você já utilizou sua análise semanal. A cota será renovada em ' + formatUsageReset(usage.resetAt) + '.');
      return;
    }
    setBusy(true);
    setReport(null);
    setNotice('Percorrendo o repositório, verificando referências e preparando um contexto compacto para o provedor de IA selecionado...');
    try {
      const headers = await apiHeaders();
      const response = await fetch(`${API_BASE}/api/proofloop/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ repository: selectedRepo.full_name, branch: selectedBranch }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a análise.');
      setReport(data.report);
      setNotice('Análise estática concluída pelo provedor de IA selecionado. Os testes de navegador com Playwright ainda serão adicionados.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Falha ao analisar o repositório.');
    } finally {
      setBusy(false);
      await refreshUsage();
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl space-y-8 py-8 text-neutral-100">
      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#00e676]/25 bg-[#00e676]/5 px-3 py-1 text-xs font-semibold text-[#00e676]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00e676]" /> FORGEDEV LAB
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">ProofLoop</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">Laboratório de QA para explorar aplicações, encontrar falhas e explicar como corrigi-las.</p>
            <div className="mt-3 rounded-xl border border-[#2a2a2a] bg-[#191919] px-4 py-3 text-xs text-neutral-300">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">Cota semanal de análises</span>
                <span className="font-bold text-[#00e676]">{usage ? usage.remaining + ' de 1 restante' : 'Consultando...'}</span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-500">{usage ? (usage.resetAt ? formatUsageReset(usage.resetAt) : 'A janela de 7 dias começa após a primeira análise.') : usageUnavailable ? 'Não foi possível consultar a cota.' : '1 análise a cada 7 dias.'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-neutral-400"><ShieldCheck className="h-4 w-4 text-[#00e676]" /> Somente leitura · análise manual</div>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          ['Testes funcionais', 'Links, botões, formulários e navegação'],
          ['Inspeção visual', 'Screenshots em desktop e mobile'],
          ['Diagnóstico', 'Erros de console, rede e causas prováveis'],
        ].map(([title, description]) => (
          <div key={title} className="rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5">
            <h2 className="font-bold">{title}</h2>
            <p className="mt-2 text-sm text-neutral-400">{description}</p>
          </div>
        ))}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#252525]"><Github className="h-6 w-6" /></div>
            <div><h2 className="font-bold">Seus repositórios</h2><p className="text-xs text-neutral-500">Importação dos repositórios autorizados na GitHub App</p></div>
          </div>
          <button onClick={connectionToken ? () => void loadRepositories() : connectGitHub} disabled={busy || loading} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3 text-sm font-bold text-black transition hover:bg-[#00c968] disabled:opacity-50">
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
            {connectionToken ? 'Atualizar repositórios' : 'Conectar GitHub'}
          </button>
          <div className="relative mt-5">
            <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-500" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar repositório..." className="w-full rounded-xl border border-[#333] bg-[#111] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#00e676]" />
          </div>
          {repositories.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#383838] p-6 text-center">
              <Github className="mx-auto h-8 w-8 text-neutral-600" />
              <p className="mt-3 text-sm font-semibold text-neutral-300">Nenhum repositório carregado</p>
              <p className="mt-1 text-xs leading-5 text-neutral-500">Conecte o GitHub e autorize os repositórios que deseja analisar.</p>
            </div>
          ) : (
            <div className="mt-4 max-h-[420px] min-w-0 space-y-2 overflow-x-hidden overflow-y-auto">
              {filteredRepositories.map((repo) => (
                <button key={repo.id} onClick={() => void loadBranches(repo)} disabled={busy} className={`flex min-w-0 w-full items-center gap-3 overflow-hidden rounded-xl border p-3 text-left transition hover:border-[#00e676]/50 ${selectedRepo?.id === repo.id ? 'border-[#00e676]/60 bg-[#00e676]/5' : 'border-[#333] bg-[#141414]'}`}>
                  <span className="min-w-0 flex-1 overflow-hidden"><span className="block truncate text-sm font-semibold">{repo.full_name}</span><span className="block truncate text-xs text-neutral-500">{repo.description || 'Sem descrição'}</span></span>
                  {repo.private ? <LockKeyhole className="ml-3 h-4 w-4 shrink-0 text-neutral-500" /> : <Github className="ml-3 h-4 w-4 shrink-0 text-neutral-500" />}
                </button>
              ))}
              {filteredRepositories.length === 0 && <p className="p-4 text-center text-sm text-neutral-500">Nenhum repositório corresponde à busca.</p>}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5 sm:p-6">
          <div className="flex items-center gap-3"><GitBranch className="h-5 w-5 text-[#00e676]" /><h2 className="font-bold">Configurar análise</h2></div>
          <p className="mt-2 text-sm text-neutral-400">Escolha o repositório e a branch. A análise estática começa somente após seu clique.</p>
          <label className="mt-5 block text-xs font-semibold text-neutral-400">REPOSITÓRIO</label>
          <div className="mt-2 rounded-lg border border-[#333] bg-[#111] px-3 py-3 text-sm text-neutral-300">{selectedRepo?.full_name || 'Selecione um repositório'}</div>
          <label className="mt-4 block text-xs font-semibold text-neutral-400">BRANCH</label>
          <select value={selectedBranch} onChange={(event) => setSelectedBranch(event.target.value)} disabled={!branches.length || busy} className="mt-2 w-full rounded-lg border border-[#333] bg-[#111] px-3 py-3 text-sm text-neutral-200 disabled:opacity-50">
            {branches.length ? branches.map((branch) => <option key={branch} value={branch}>{branch}</option>) : <option value="">Aguardando seleção do repositório</option>}
          </select>
          <button onClick={startAnalysis} disabled={!selectedRepo || !selectedBranch || busy} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#00e676]/40 bg-[#00e676]/10 px-4 py-3 text-sm font-bold text-[#00e676] hover:bg-[#00e676]/15 disabled:cursor-not-allowed disabled:opacity-40">
            <Play className="h-4 w-4" /> Iniciar análise
          </button>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-200/80">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5">
        <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-neutral-500" /><h2 className="font-bold">Relatório da análise</h2></div>
        {!report ? (
          <p className="mt-2 text-sm text-neutral-500">O relatório da análise atual aparecerá aqui após a execução.</p>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
              <span className="rounded-full border border-[#00e676]/30 bg-[#00e676]/5 px-2.5 py-1 text-[#00e676]">Análise estática · IA configurável</span>
              <span>{report.repository} · {report.branch}</span>
              <span>{report.scope?.filesAnalyzed || 0} arquivos lidos · {report.scope?.filesFound || 0} encontrados</span>
            </div>
            <p className="text-sm leading-6 text-neutral-200">{report.summary}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Projeto</p><p className="mt-1 text-sm font-semibold">{report.projectType}</p></div>
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Risco geral</p><p className="mt-1 text-sm font-semibold uppercase">{report.overallRisk}</p></div>
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Achados</p><p className="mt-1 text-sm font-semibold">{report.findings?.length || 0}</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Lidos pelo scanner</p><p className="mt-1 text-sm font-semibold">{report.scope?.filesAnalyzed || 0}</p></div>
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Trechos enviados à IA</p><p className="mt-1 text-sm font-semibold">{report.scope?.filesSentToAI || 0}</p></div>
              <div className="rounded-xl bg-[#111] p-3"><p className="text-xs text-neutral-500">Ignorados / não lidos</p><p className="mt-1 text-sm font-semibold">{report.scope?.filesSkipped || 0}</p></div>
            </div>
            {!!report.stack?.length && <p className="text-xs text-neutral-400">Stack: {report.stack.join(' · ')}</p>}
            {report.findings?.length ? (
              <div className="space-y-3">
                {report.findings.map((finding: any, index: number) => (
                  <article key={index} className="rounded-xl border border-[#333] bg-[#141414] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{finding.title}</h3>
                      <span className="rounded-full border border-[#444] px-2 py-1 text-[10px] uppercase text-neutral-300">{finding.severity}</span>
                    </div>
                    <p className="mt-2 text-xs text-neutral-500">{finding.category}{finding.file ? ` · ${finding.file}` : ''} · confiança {finding.confidence}</p>
                    {finding.evidence && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-neutral-300">{finding.evidence}</p>}
                    {finding.impact && <p className="mt-2 text-sm leading-6 text-neutral-400">Impacto: {finding.impact}</p>}
                    {finding.recommendation && <p className="mt-2 text-sm leading-6 text-[#b8f5d2]">Como corrigir: {finding.recommendation}</p>}
                  </article>
                ))}
              </div>
            ) : <p className="rounded-xl border border-[#333] p-4 text-sm text-neutral-400">Nenhum problema demonstrável foi identificado nos arquivos examinados.</p>}
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100/80">
              O scanner percorreu os arquivos de código compatíveis dentro dos limites informados; o provedor de IA recebeu uma seleção compacta que prioriza manifesto, configurações, estilos, componentes e lógica. A revisão considera design no código, código possivelmente não utilizado, funções/handlers e segurança. Isso não equivale a revisar semanticamente todos os arquivos nem observar a interface renderizada: sem execução, não confirma aparência visual, funcionamento real dos botões ou explorabilidade de vulnerabilidades. Testes dinâmicos e screenshots exigem um executor isolado (Playwright).
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
