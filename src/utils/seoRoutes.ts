export const SITE_ORIGIN = 'https://temperdevworks.com';
export const SITE_BRAND = 'TemperDevWorks';
export const SOCIAL_IMAGE = `${SITE_ORIGIN}/temper-og.png`;

export interface ToolRouteConfig {
  id: string;
  canonicalPath: string;
  aliases: string[];
  title: string;
  description: string;
  keywords: string[];
  indexable: boolean;
  schemaType: 'WebSite' | 'WebPage' | 'WebApplication';
  category?: 'DesignApplication' | 'DeveloperApplication' | 'ProductivityApplication' | 'UtilityApplication';
}

export const TOOL_ROUTES: Record<string, ToolRouteConfig> = {
  dashboard: {
    id: 'dashboard',
    canonicalPath: '/',
    aliases: ['/home', '/dashboard', '/inicio'],
    title: 'TemperDevWorks — Ferramentas para Desenvolvimento',
    description: 'Ferramentas online para desenvolvimento, criação de interfaces, imagens, QR Codes e organização de tarefas.',
    keywords: ['ferramentas para desenvolvedores', 'gerador de interfaces', 'utilitários de desenvolvimento', 'ferramentas online'],
    indexable: true,
    schemaType: 'WebSite',
  },
  'ui-builder': {
    id: 'ui-builder',
    canonicalPath: '/gerador-de-ui',
    aliases: ['/ui-builder', '/ui-to-code', '/gerador-frontend', '/image-to-code', '/design-to-code'],
    title: 'Gerador de Interfaces a partir de Imagem | TemperDevWorks',
    description: 'Transforme uma imagem de referência em código frontend para adaptar ao seu projeto. A geração com IA requer uma conta.',
    keywords: ['gerador de interfaces', 'interface para código', 'imagem para HTML', 'gerador de frontend', 'IA para código'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'DeveloperApplication',
  },
  council: {
    id: 'council',
    canonicalPath: '/salao-do-juri',
    aliases: ['/council'],
    title: 'Salão do Júri — Avaliação de Projetos | TemperDevWorks',
    description: 'Apresente um software, negócio ou tecnologia para receber perspectivas diferentes, uma deliberação e um veredito fundamentado.',
    keywords: ['salão do júri', 'avaliação de projetos', 'análise de ideias', 'veredito de projeto'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'DeveloperApplication',
  },
  qr: {
    id: 'qr',
    canonicalPath: '/gerador-qr-code',
    aliases: ['/qr-code', '/qr', '/gerador-de-qrcode', '/qrcode'],
    title: 'Gerador de QR Code para Links, Wi-Fi e Textos | TemperDevWorks',
    description: 'Crie QR Codes para links, redes Wi-Fi e textos, com download em SVG ou PNG.',
    keywords: ['gerador de QR Code', 'criar QR Code', 'QR Code para Wi-Fi', 'QR Code personalizado'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'UtilityApplication',
  },
  converter: {
    id: 'converter',
    canonicalPath: '/conversor-de-imagens',
    aliases: ['/conversor', '/converter', '/comprimir-imagem', '/conversor-webp', '/converter-imagem'],
    title: 'Conversor de Imagens WebP, PNG, JPG e outros formatos | TemperDevWorks',
    description: 'Converta imagens no navegador para WebP, PNG, JPEG, AVIF quando compatível, ICO e BMP. SVG é aceito como entrada rasterizada.',
    keywords: ['conversor de imagens', 'converter PNG para WebP', 'converter JPG para PNG', 'conversor de formatos de imagem'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'DesignApplication',
  },
  'background-remover': {
    id: 'background-remover',
    canonicalPath: '/removedor-de-fundo',
    aliases: ['/remover-fundo', '/background-remover'],
    title: 'Removedor de Fundo de Imagens no Navegador | TemperDevWorks',
    description: 'Remova o fundo de imagens no navegador e exporte o resultado em PNG transparente.',
    keywords: ['removedor de fundo', 'remover fundo de imagem', 'PNG transparente'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'DesignApplication',
  },
  kanban: {
    id: 'kanban',
    canonicalPath: '/quadro-kanban',
    aliases: ['/kanban', '/tarefas', '/tarefas-dev', '/quadro-tarefas'],
    title: 'Quadro Kanban e Gestão de Tarefas | TemperDevWorks',
    description: 'Acesse quadros e tarefas no navegador. É necessário entrar em uma conta para salvar e compartilhar quadros.',
    keywords: ['quadro Kanban', 'gestão de tarefas', 'organização de tarefas'],
    indexable: false,
    schemaType: 'WebApplication',
    category: 'ProductivityApplication',
  },
  'ai-help': {
    id: 'ai-help',
    canonicalPath: '/ajuda-chave-api-ia',
    aliases: ['/como-obter-chave-api', '/ajuda-ia-api'],
    title: 'Ajuda para Conectar uma Chave de API de IA | TemperDevWorks',
    description: 'Tutoriais para criar chaves de API de provedores compatíveis e conectá-las à TemperDevWorks.',
    keywords: ['chave de API de IA', 'conectar chave de API', 'ajuda para provedores de IA'],
    indexable: true,
    schemaType: 'WebPage',
  },
  privacy: {
    id: 'privacy',
    canonicalPath: '/privacidade',
    aliases: ['/politica-de-privacidade', '/termos'],
    title: 'Política de Privacidade e Termos de Uso | TemperDevWorks',
    description: 'Informações sobre os dados tratados pela TemperDevWorks, o funcionamento das ferramentas e como exercer seus direitos.',
    keywords: ['política de privacidade', 'termos de uso', 'proteção de dados'],
    indexable: true,
    schemaType: 'WebPage',
  },
  utilities: {
    id: 'utilities',
    canonicalPath: '/utilitarios-dev',
    aliases: ['/utilitarios', '/utilities', '/formatador-json', '/base64'],
    title: 'Utilitários para Desenvolvedores: JSON e Base64 | TemperDevWorks',
    description: 'Use ferramentas rápidas para desenvolvimento, incluindo formatação JSON e codificação e decodificação Base64.',
    keywords: ['utilitários para desenvolvedores', 'formatador JSON', 'Base64'],
    indexable: true,
    schemaType: 'WebApplication',
    category: 'DeveloperApplication',
  },
};

export interface PageSeoMetadata {
  title: string;
  description: string;
  keywords: string;
  robots: string;
  canonicalUrl: string;
  socialImage: string;
  structuredData: Record<string, unknown>;
}

export function getPageSeoMetadata(route: ToolRouteConfig): PageSeoMetadata {
  const canonicalUrl = `${SITE_ORIGIN}${route.canonicalPath}`;
  const publisher = {
    '@type': 'Organization',
    name: SITE_BRAND,
    url: `${SITE_ORIGIN}/`,
  };
  const website = {
    '@type': 'WebSite',
    name: SITE_BRAND,
    url: `${SITE_ORIGIN}/`,
    inLanguage: 'pt-BR',
    publisher,
  };
  const structuredData = route.schemaType === 'WebSite'
    ? { '@context': 'https://schema.org', ...website, description: route.description }
    : route.schemaType === 'WebApplication'
      ? {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: route.title,
          url: canonicalUrl,
          description: route.description,
          applicationCategory: route.category,
          inLanguage: 'pt-BR',
          isPartOf: website,
          publisher,
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: route.title,
          url: canonicalUrl,
          description: route.description,
          inLanguage: 'pt-BR',
          isPartOf: website,
          publisher,
          ...(route.id === 'privacy'
            ? { mainEntity: { '@type': 'DigitalDocument', name: route.title, url: canonicalUrl } }
            : {}),
        };

  return {
    title: route.title,
    description: route.description,
    keywords: route.keywords.join(', '),
    robots: route.indexable ? 'index, follow' : 'noindex, follow',
    canonicalUrl,
    socialImage: SOCIAL_IMAGE,
    structuredData,
  };
}

export function getRouteByPath(pathname: string): ToolRouteConfig | null {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';

  for (const route of Object.values(TOOL_ROUTES)) {
    if (route.canonicalPath === normalized || route.aliases.includes(normalized)) {
      return route;
    }
  }

  return null;
}

export function getRouteById(toolId: string): ToolRouteConfig {
  return TOOL_ROUTES[toolId] || TOOL_ROUTES.dashboard;
}

export function getStaticHtmlOutputPath(routePath: string): string {
  const segments = routePath.trim().split('/').filter(Boolean);
  if (segments.length === 0) return 'index.html';
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error('Invalid route path for static HTML output.');
  }
  return `${segments.join('/')}.html`;
}

export function createSitemapXml(): string {
  const urls = Object.values(TOOL_ROUTES)
    .filter((route) => route.indexable)
    .map((route) => `  <url><loc>${SITE_ORIGIN}${route.canonicalPath}</loc></url>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function createRobotsTxt(): string {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`;
}

export function createRedirectRules(): string {
  const rules = new Set<string>();
  for (const route of Object.values(TOOL_ROUTES)) {
    if (route.canonicalPath !== '/') {
      rules.add(`${route.canonicalPath}/ ${route.canonicalPath} 301`);
    }
    for (const alias of route.aliases) {
      rules.add(`${alias} ${route.canonicalPath} 301`);
      rules.add(`${alias}/ ${route.canonicalPath} 301`);
    }
  }
  return `${[...rules].join('\n')}\n`;
}

function setMeta(nameAttr: 'name' | 'property', attrValue: string, content: string): void {
  let element = document.querySelector<HTMLMetaElement>(`meta[${nameAttr}="${attrValue}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(nameAttr, attrValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setStructuredData(data: Record<string, unknown>): void {
  let element = document.getElementById('temper-structured-data') as HTMLScriptElement | null;
  if (!element) {
    element = document.createElement('script');
    element.id = 'temper-structured-data';
    element.type = 'application/ld+json';
    document.head.appendChild(element);
  }
  element.textContent = JSON.stringify(data, null, 2);
}

export function updatePageSeo(route: ToolRouteConfig): void {
  if (typeof document === 'undefined') return;

  const metadata = getPageSeoMetadata(route);
  document.title = metadata.title;
  setMeta('name', 'description', metadata.description);
  setMeta('name', 'keywords', metadata.keywords);
  setMeta('name', 'robots', metadata.robots);
  setMeta('property', 'og:title', metadata.title);
  setMeta('property', 'og:description', metadata.description);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:url', metadata.canonicalUrl);
  setMeta('property', 'og:site_name', SITE_BRAND);
  setMeta('property', 'og:locale', 'pt_BR');
  setMeta('property', 'og:image', metadata.socialImage);
  setMeta('property', 'og:image:alt', `${SITE_BRAND} — ferramentas para desenvolvimento`);
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', metadata.title);
  setMeta('name', 'twitter:description', metadata.description);
  setMeta('name', 'twitter:image', metadata.socialImage);
  setMeta('name', 'twitter:image:alt', `${SITE_BRAND} — ferramentas para desenvolvimento`);

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = metadata.canonicalUrl;

  setStructuredData(metadata.structuredData);
}

export function updateNotFoundSeo(): void {
  if (typeof document === 'undefined') return;

  document.title = `Página não encontrada | ${SITE_BRAND}`;
  setMeta('name', 'description', 'A página solicitada não foi encontrada.');
  setMeta('name', 'robots', 'noindex, nofollow');
  setMeta('property', 'og:title', `Página não encontrada | ${SITE_BRAND}`);
  setMeta('property', 'og:description', 'A página solicitada não foi encontrada.');
  setMeta('property', 'og:site_name', SITE_BRAND);
  setMeta('name', 'twitter:title', `Página não encontrada | ${SITE_BRAND}`);
  setMeta('name', 'twitter:description', 'A página solicitada não foi encontrada.');
  document.querySelector('link[rel="canonical"]')?.remove();
  document.querySelector('meta[property="og:url"]')?.remove();
  document.getElementById('temper-structured-data')?.remove();
}
