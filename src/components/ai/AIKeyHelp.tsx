import React from 'react';
import { ArrowUpRight, CheckCircle2, CircleHelp, ExternalLink, KeyRound, ShieldCheck } from 'lucide-react';

const PROVIDER_LOGOS: Record<string, string> = { openai: 'https://cdn.simpleicons.org/openai/FFFFFF', grok: 'https://cdn.simpleicons.org/x/FFFFFF', groq: 'https://cdn.simpleicons.org/groq/FFFFFF', gemini: 'https://cdn.simpleicons.org/googlegemini/8E75B2', claude: 'https://cdn.simpleicons.org/anthropic/CC785C' };

const guides = [
  {
    id: 'openai', name: 'OpenAI · ChatGPT', color: 'text-white',
    url: 'https://platform.openai.com/api-keys', label: 'Abrir painel de API da OpenAI',
    steps: ['Entre na plataforma da OpenAI com sua conta.', 'Abra a área de API Keys (chaves de API).', 'Se necessário, selecione ou crie um projeto para organizar o uso.', 'Clique em criar uma nova chave secreta e dê um nome que identifique a TemperDevWorks.', 'Copie a chave imediatamente e cole no campo da TemperDevWorks. A chave completa pode não ser exibida novamente.'],
    note: 'A API é cobrada separadamente da assinatura ChatGPT Plus. Confira a forma de pagamento, o orçamento e os limites do projeto antes de usar.'
  },
  {
    id: 'grok', name: 'xAI · Grok', color: 'text-white',
    url: 'https://console.x.ai/', label: 'Abrir console da xAI',
    steps: ['Acesse o console da xAI e entre ou crie sua conta.', 'Configure os créditos ou a forma de pagamento exigida para chamadas à API.', 'Abra a seção API Keys.', 'Crie uma nova chave e copie o valor gerado.', 'Volte à TemperDevWorks, selecione Grok e cole a chave no campo indicado.'],
    note: 'A conta do Grok no aplicativo/site e o acesso à API são serviços diferentes. O uso da API é tarifado conforme o consumo.'
  },
  {
    id: 'groq', name: 'Groq', color: 'text-white',
    url: 'https://console.groq.com/keys', label: 'Abrir chaves da Groq API',
    steps: ['Entre no console da Groq.', 'Crie uma chave de API na seção API Keys.', 'Copie a chave gerada e guarde-a em local seguro.', 'Volte à TemperDevWorks, selecione Groq e cole a chave no campo indicado.'],
    note: 'O acesso à API e seus limites dependem da conta Groq. Confira o uso e as condições vigentes no console.'
  },
  {
    id: 'gemini', name: 'Google · Gemini', color: 'text-sky-300',
    url: 'https://aistudio.google.com/app/apikey', label: 'Abrir chaves do Google AI Studio',
    steps: ['Entre no Google AI Studio com sua conta Google.', 'Abra a página de API keys (chaves de API).', 'Se for solicitado, selecione um projeto do Google Cloud ou crie um novo.', 'Clique em criar chave de API e escolha o projeto correspondente.', 'Copie a chave e cole na TemperDevWorks com o provedor Gemini selecionado.'],
    note: 'O AI Studio pode disponibilizar cotas gratuitas dependendo do modelo, região e condições vigentes. Modelos e limites podem ter cobrança; confira o painel de uso.'
  },
  {
    id: 'claude', name: 'Anthropic · Claude', color: 'text-orange-300',
    url: 'https://platform.claude.com/settings/keys', label: 'Abrir chaves da Claude API',
    steps: ['Entre no Claude Console da Anthropic.', 'Abra a página API Keys nas configurações.', 'Clique em Create key (criar chave).', 'Dê um nome para identificar a chave, escolha a validade e a conta/workspace vinculado.', 'Copie a chave exibida e cole na TemperDevWorks com Claude selecionado.'],
    note: 'A API do Claude é separada do plano de assinatura do aplicativo Claude. A chave é exibida integralmente apenas no momento da criação.'
  }
];

export const AIKeyHelp: React.FC = () => (
  <div className="mx-auto w-full max-w-5xl space-y-7 pb-14 text-neutral-100">
    <header className="space-y-3">
      <div className="inline-flex items-center gap-2 rounded-full border border-[#00703a]/20 bg-[#00703a]/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#00703a]"><CircleHelp className="h-3.5 w-3.5" /> Central de ajuda</div>
      <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">Como obter sua chave de API</h1>
      <p className="max-w-3xl text-sm leading-6 text-neutral-400">Siga o tutorial do provedor que deseja conectar. Depois, volte à página inicial, clique em “Conectar chave de API” e cole a chave no formulário.</p>
    </header>

    <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-4 sm:p-5">
      <div className="flex items-start gap-3"><KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" /><div><h2 className="text-sm font-bold text-white">Antes de começar: API não é a mesma coisa que assinatura</h2><p className="mt-1 text-xs leading-5 text-neutral-400">Assinar ChatGPT Plus, Grok ou Claude não significa que você tem créditos de API. Cada provedor possui painel, regras, cotas e possível cobrança próprios. Confira os preços e limites antes de ativar o uso.</p></div></div>
    </div>

    <div className="grid gap-4 md:grid-cols-2">
      {guides.map((guide, index) => (
        <section key={guide.id} className="rounded-2xl border border-line-default bg-surface-raised p-5 sm:p-6">
          <div className="flex items-center gap-3"><div className={'flex h-11 w-11 items-center justify-center rounded-xl border border-line-default bg-surface-card text-2xl ' + guide.color}><img src={PROVIDER_LOGOS[guide.id]} alt={guide.name + " logo"} className="h-6 w-6 object-contain" loading="lazy" /></div><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#00703a]">Provedor 0{index + 1}</p><h2 className="text-base font-black text-white">{guide.name}</h2></div></div>
          <ol className="mt-5 space-y-3">{guide.steps.map((step, i) => <li key={i} className="flex gap-3 text-xs leading-5 text-neutral-300"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-overlay text-[10px] font-bold text-[#00703a]">{i + 1}</span><span>{step}</span></li>)}</ol>
          <p className="mt-4 rounded-xl border border-line-default bg-surface-card p-3 text-[11px] leading-5 text-neutral-400">{guide.note}</p>
          <a href={guide.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#00703a] transition hover:text-white">{guide.label}<ExternalLink className="h-3.5 w-3.5" /></a>
        </section>
      ))}
    </div>

    <section className="rounded-2xl border border-line-default bg-surface-raised p-5 sm:p-6">
      <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-[#00703a]" /><h2 className="text-base font-black text-white">Cuidados com sua chave</h2></div>
      <ul className="mt-4 grid gap-3 text-xs leading-5 text-neutral-400 sm:grid-cols-2">
        <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" /> Nunca compartilhe sua chave em mensagens, prints, repositórios ou códigos públicos.</li>
        <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" /> Se suspeitar que ela vazou, revogue-a no painel do provedor e gere outra.</li>
        <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" /> A TemperDevWorks não precisa mostrar a chave novamente depois de conectada.</li>
        <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" /> Defina limites de gastos e acompanhe o consumo diretamente no provedor.</li>
      </ul>
      <button type="button" onClick={() => { window.location.href = '/'; }} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#00703a] px-4 py-3 text-xs font-black text-white transition hover:bg-[#00703a]">Voltar à TemperDevWorks<ArrowUpRight className="h-4 w-4" /></button>
    </section>
  </div>
);
