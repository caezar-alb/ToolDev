/**
 * ForgeDevWorks SEO & Routing System
 * Manages clean URLs, SEO keywords, canonical paths, OpenGraph, and Schema.org structured data.
 */

export interface ToolRouteConfig {
  id: string;
  canonicalPath: string;
  aliases: string[];
  title: string;
  description: string;
  keywords: string[];
  category: 'WebApplication' | 'DesignApplication' | 'DeveloperApplication' | 'UtilityApplication' | 'ProductivityApplication';
}

export const TOOL_ROUTES: Record<string, ToolRouteConfig> = {
  dashboard: {
    id: 'dashboard',
    canonicalPath: '/',
    aliases: ['/home', '/dashboard', '/inicio'],
    title: 'ForgeDevWorks — Ferramentas Gratuitas para Desenvolvedores e Criadores',
    description: 'Gerador de interfaces com IA, análise de repositórios e quadro Kanban para desenvolvedores.',
    keywords: [
      'ferramentas para desenvolvedores',
      'gerador de ui',
      'proofloop',
      'kanban',
      'forgedevworks',
      'utilitários dev',
      'ferramentas online grátis',
    ],
    category: 'DeveloperApplication',
  },
  'ui-builder': {
    id: 'ui-builder',
    canonicalPath: '/gerador-de-ui',
    aliases: [
      '/ui-builder',
      '/ui-to-code',
      '/gerador-frontend',
      '/image-to-code',
      '/design-to-code',
    ],
    title: 'Gerador de UI e Frontend a partir de Imagem com IA – ForgeDevWorks',
    description: 'Envie uma imagem de referência para gerar HTML, CSS e JavaScript com IA. Requer conta e possui limite de solicitações.',
    keywords: [
      'gerador de ui',
      'ui to code',
      'screenshot to code',
      'image to html',
      'gerador de frontend',
      'ia para gerar código',
      'design to html css',
    ],
    category: 'DeveloperApplication',
  },
  council: {
    id: 'council',
    canonicalPath: '/salao-do-juri',
    aliases: ['/council'],
    title: 'Salão do Júri — Avalie seu Projeto com Perspectivas Diferentes | ForgeDevWorks',
    description: 'Apresente um software, negócio ou tecnologia para o Salão do Júri e receba depoimentos, deliberação e um veredito fundamentado.',
    keywords: ['salão do júri', 'avaliação de projetos', 'análise de ideias', 'veredito de projeto', 'conselho de jurados'],
    category: 'WebApplication',
  },
  qr: {
    id: 'qr',
    canonicalPath: '/gerador-qr-code',
    aliases: ['/qr-code', '/qr', '/gerador-de-qrcode', '/qrcode'],
    title: 'Gerador de QR Code Customizado Grátis – ForgeDevWorks',
    description: 'Crie QR Codes personalizados para links, redes Wi-Fi e textos, com download em SVG ou PNG.',
    keywords: [
      'gerador qr code',
      'criar qrcode',
      'qr code wifi',
      'gerador de qrcode gratis',
      'qrcode personalizado',
    ],
    category: 'UtilityApplication',
  },
  converter: {
    id: 'converter',
    canonicalPath: '/conversor-de-imagens',
    aliases: [
      '/conversor',
      '/converter',
      '/comprimir-imagem',
      '/conversor-webp',
      '/converter-imagem',
    ],
    title: 'Conversor e Otimizador de Imagens WebP, PNG, JPG – ForgeDevWorks',
    description: 'Converta imagens no navegador para WebP, PNG, JPEG, AVIF quando compatível, ICO e BMP. SVG é aceito como entrada rasterizada.',
    keywords: [
      'conversor de imagens',
      'converter png para webp',
      'converter jpg para png',
      'comprimir imagem online',
      'conversor webp gratis',
    ],
    category: 'DesignApplication',
  },
  'background-remover': {
    id: 'background-remover',
    canonicalPath: '/removedor-de-fundo',
    aliases: ['/remover-fundo', '/background-remover'],
    title: 'Removedor de Fundo com IA Local Grátis – ForgeDevWorks',
    description: 'Remova o fundo de imagens localmente no navegador e exporte PNG transparente.',
    keywords: ['removedor de fundo', 'tirar fundo de imagem', 'png transparente', 'remoção de fundo com ia'],
    category: 'DesignApplication',
  },
  kanban: {
    id: 'kanban',
    canonicalPath: '/quadro-kanban',
    aliases: ['/kanban', '/tarefas', '/tarefas-dev', '/quadro-tarefas'],
    title: 'Quadro Kanban e Gestão de Tarefas para Desenvolvedores – ForgeDevWorks',
    description: 'Quadro Kanban em nuvem para organizar tarefas, acompanhar o progresso e colaborar com equipes por link de convite.',
    keywords: [
      'quadro kanban',
      'kanban online gratis',
      'gestao de tarefas dev',
      'quadro scrum',
      'todo list desenvolvedor',
      'kanban compartilhado',
      'quadro de equipe',
    ],
    category: 'ProductivityApplication',
  },
  proofloop: {
    id: 'proofloop',
    canonicalPath: '/proofloop',
    aliases: ['/laboratorio-qa', '/qa-autonomo'],
    title: 'ProofLoop — Laboratório de QA para Aplicações Web | ForgeDevWorks',
    description: 'Analise manualmente repositórios GitHub, explore aplicações web e encontre problemas funcionais, visuais e técnicos.',
    keywords: ['proofloop', 'qa automatizado', 'testes de aplicação web', 'testes playwright', 'análise github', 'detecção de bugs'],
    category: 'DeveloperApplication',
  },
  'ai-help': {
    id: 'ai-help',
    canonicalPath: '/ajuda-chave-api-ia',
    aliases: ['/como-obter-chave-api', '/ajuda-ia-api'],
    title: 'Como obter sua chave de API de IA — ForgeDevWorks',
    description: 'Tutoriais para criar chaves de API da OpenAI, xAI Grok, Google Gemini e Anthropic Claude e conectá-las à ForgeDevWorks.',
    keywords: ['chave api openai', 'chave api grok', 'chave api gemini', 'chave api claude', 'conectar ia'],
    category: 'WebApplication',
  },
  privacy: {
    id: 'privacy',
    canonicalPath: '/privacidade',
    aliases: ['/politica-de-privacidade', '/termos'],
    title: 'Privacidade e Termos de Uso – ForgeDevWorks',
    description: 'Saiba quais informações o ForgeDevWorks trata, como funcionam as ferramentas locais e de IA e como exercer seus direitos.',
    keywords: ['política de privacidade', 'termos de uso', 'LGPD', 'forgedevworks'],
    category: 'WebApplication',
  },
  utilities: {
    id: 'utilities',
    canonicalPath: '/utilitarios-dev',
    aliases: [
      '/utilitarios',
      '/utilities',
      '/formatador-json',
      '/base64',
    ],
    title: 'Utilitários para Desenvolvedores: JSON, Base64 e QR Code – ForgeDevWorks',
    description: 'Ferramentas rápidas para o dia a dia: formatador JSON, codificador e decodificador Base64 e gerador de QR Code.',
    keywords: [
      'utilitarios dev',
      'formatador json',
      'base64 encode decode',
    ],
    category: 'DeveloperApplication',
  },
};

/**
 * Resolves a URL pathname to the matching tool route.
 */
export function getRouteByPath(pathname: string): ToolRouteConfig {
  // Normalize path (lowercase, trim trailing slashes, default to root)
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';

  // Direct match on canonical path
  for (const route of Object.values(TOOL_ROUTES)) {
    if (route.canonicalPath === normalized) {
      return route;
    }
  }

  // Match against aliases
  for (const route of Object.values(TOOL_ROUTES)) {
    if (route.aliases.includes(normalized)) {
      return route;
    }
  }

  // Fallback to dashboard
  return TOOL_ROUTES.dashboard;
}

/**
 * Returns a route configuration by tool identifier.
 */
export function getRouteById(toolId: string): ToolRouteConfig {
  return TOOL_ROUTES[toolId] || TOOL_ROUTES.dashboard;
}

/**
 * Dynamically updates document title, meta description, keywords, OpenGraph tags,
 * canonical link, and Schema.org structured data (JSON-LD) for SEO.
 */
export function updatePageSeo(route: ToolRouteConfig): void {
  if (typeof document === 'undefined') return;

  // 1. Update Title
  document.title = route.title;

  const currentOrigin = 'https://temperdevworks.com';
  const canonicalUrl = `${currentOrigin}${route.canonicalPath}`;

  // Helper to set or create meta tag
  const setMeta = (nameAttr: 'name' | 'property', attrValue: string, content: string) => {
    let el = document.querySelector(`meta[${nameAttr}="${attrValue}"]`) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(nameAttr, attrValue);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  // 2. Standard Meta Tags
  setMeta('name', 'description', route.description);
  setMeta('name', 'keywords', route.keywords.join(', '));
  setMeta('name', 'robots', 'index, follow');

  // 3. OpenGraph Social Tags
  setMeta('property', 'og:title', route.title);
  setMeta('property', 'og:description', route.description);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('property', 'og:site_name', 'ForgeDevWorks');
  setMeta('property', 'og:locale', 'pt_BR');

  // 4. Twitter Card Tags
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', route.title);
  setMeta('name', 'twitter:description', route.description);

  // 5. Canonical Link
  let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonicalUrl);

  // 6. Schema.org JSON-LD Structured Data
  let scriptEl = document.getElementById('forgedev-structured-data') as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'forgedev-structured-data';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: route.title.split('–')[0].trim(),
    alternateName: 'ForgeDevWorks',
    url: canonicalUrl,
    description: route.description,
    applicationCategory: route.category,
    operatingSystem: 'All',
    inLanguage: 'pt-BR',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'BRL',
    },
    creator: {
      '@type': 'Organization',
      name: 'ForgeDevWorks',
      url: currentOrigin,
    },
  };

  scriptEl.textContent = JSON.stringify(structuredData, null, 2);
}
