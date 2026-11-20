import React, { useMemo, useState } from 'react';
import { Github, GitBranch, Search, ShieldCheck, Play, Clock3, LockKeyhole, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

type Repository = {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  private: boolean;
  default_branch: string;
  updated_at: string;
};

export const ProofLoop: React.FC = () => {
  const { user, loading, openAuthModal } = useAuth();
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('Conecte o GitHub para selecionar um repositório. As análises só começam quando você clicar em “Iniciar análise”.');

  const filteredRepositories = useMemo(() => repositories.filter((repo) =>
    repo.full_name.toLowerCase().includes(query.toLowerCase())
  ), [repositories, query]);

  const connectGitHub = async () => {
    if (!user) {
      openAuthModal('signin', 'Entre na ForgeDev para conectar sua conta GitHub ao ProofLoop.');
      return;
    }
    setBusy(true);
    setNotice('A integração GitHub App ainda precisa ser configurada no ambiente ForgeDev.');
    setBusy(false);
  };

  const loadBranches = async (repo: Repository) => {
    setSelectedRepo(repo);
    setSelectedBranch(repo.default_branch);
    setBranches([repo.default_branch]);
    setNotice('A listagem de branches será habilitada após configurar a GitHub App e o endpoint seguro no backend.');
  };

  const startAnalysis = () => {
    setNotice('A execução ainda não está habilitada. O motor isolado Docker/Playwright será conectado após configurar a infraestrutura de workers.');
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
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">Laboratório de QA autônomo para explorar aplicações, encontrar falhas e explicar como corrigi-las.</p>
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

      <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <div className="rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#252525]"><Github className="h-6 w-6" /></div>
            <div><h2 className="font-bold">Seus repositórios</h2><p className="text-xs text-neutral-500">Importação diretamente do GitHub</p></div>
          </div>
          <button onClick={connectGitHub} disabled={busy || loading} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00e676] px-4 py-3 text-sm font-bold text-black transition hover:bg-[#00c968] disabled:opacity-50">
            <Github className="h-4 w-4" /> Conectar GitHub
          </button>
          <div className="relative mt-5">
            <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-500" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar repositório..." className="w-full rounded-xl border border-[#333] bg-[#111] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#00e676]" />
          </div>
          <div className="mt-4 rounded-xl border border-dashed border-[#383838] p-6 text-center">
            <Github className="mx-auto h-8 w-8 text-neutral-600" />
            <p className="mt-3 text-sm font-semibold text-neutral-300">Nenhum repositório carregado</p>
            <p className="mt-1 text-xs leading-5 text-neutral-500">Após configurar a GitHub App, seus repositórios autorizados aparecerão aqui.</p>
          </div>
          {repositories.length > 0 && <div className="mt-4 space-y-2">{filteredRepositories.map((repo) => (
            <button key={repo.id} onClick={() => void loadBranches(repo)} className="flex w-full items-center justify-between rounded-xl border border-[#333] bg-[#141414] p-3 text-left hover:border-[#00e676]/50">
              <span><span className="block text-sm font-semibold">{repo.full_name}</span><span className="text-xs text-neutral-500">{repo.description || 'Sem descrição'}</span></span>
              {repo.private ? <LockKeyhole className="h-4 w-4 text-neutral-500" /> : <Github className="h-4 w-4 text-neutral-500" />}
            </button>
          ))}</div>}
        </div>

        <div className="rounded-2xl border border-[#2a2a2a] bg-[#191919] p-5 sm:p-6">
          <div className="flex items-center gap-3"><GitBranch className="h-5 w-5 text-[#00e676]" /><h2 className="font-bold">Configurar análise</h2></div>
          <p className="mt-2 text-sm text-neutral-400">Escolha o repositório e a branch. Nenhum teste será executado automaticamente.</p>
          <label className="mt-5 block text-xs font-semibold text-neutral-400">REPOSITÓRIO</label>
          <div className="mt-2 rounded-lg border border-[#333] bg-[#111] px-3 py-3 text-sm text-neutral-500">{selectedRepo?.full_name || 'Selecione um repositório'}</div>
          <label className="mt-4 block text-xs font-semibold text-neutral-400">BRANCH</label>
          <select value={selectedBranch} onChange={(event) => setSelectedBranch(event.target.value)} disabled={!branches.length} className="mt-2 w-full rounded-lg border border-[#333] bg-[#111] px-3 py-3 text-sm text-neutral-200 disabled:opacity-50">
            {branches.length ? branches.map((branch) => <option key={branch} value={branch}>{branch}</option>) : <option value="">Aguardando conexão</option>}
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
        <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-neutral-500" /><h2 className="font-bold">Histórico de análises</h2></div>
        <p className="mt-2 text-sm text-neutral-500">Suas execuções manuais e respectivos relatórios aparecerão aqui.</p>
      </div>
    </section>
  );
};
