import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  createRedirectRules,
  createRobotsTxt,
  createSitemapXml,
  getPageSeoMetadata,
  SITE_BRAND,
  TOOL_ROUTES,
} from '../src/utils/seoRoutes.ts';

const outputDirectory = path.resolve('dist');
const template = await readFile(path.join(outputDirectory, 'index.html'), 'utf8');

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceMeta(html: string, attribute: 'name' | 'property', key: string, content: string): string {
  const pattern = new RegExp(`<meta\\s+${attribute}="${escapeRegex(key)}"[^>]*>`, 'i');
  const element = `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`;
  if (pattern.test(html)) return html.replace(pattern, element);
  return html.replace('</head>', `    ${element}\n  </head>`);
}

function createRouteHtml(route: (typeof TOOL_ROUTES)[string]): string {
  const metadata = getPageSeoMetadata(route);
  let html = template.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(metadata.title)}</title>`);
  html = replaceMeta(html, 'name', 'description', metadata.description);
  html = replaceMeta(html, 'name', 'keywords', metadata.keywords);
  html = replaceMeta(html, 'name', 'robots', metadata.robots);
  html = replaceMeta(html, 'property', 'og:title', metadata.title);
  html = replaceMeta(html, 'property', 'og:description', metadata.description);
  html = replaceMeta(html, 'property', 'og:type', 'website');
  html = replaceMeta(html, 'property', 'og:url', metadata.canonicalUrl);
  html = replaceMeta(html, 'property', 'og:site_name', SITE_BRAND);
  html = replaceMeta(html, 'property', 'og:locale', 'pt_BR');
  html = replaceMeta(html, 'property', 'og:image', metadata.socialImage);
  html = replaceMeta(html, 'property', 'og:image:alt', `${SITE_BRAND} — ferramentas para desenvolvimento`);
  html = replaceMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = replaceMeta(html, 'name', 'twitter:title', metadata.title);
  html = replaceMeta(html, 'name', 'twitter:description', metadata.description);
  html = replaceMeta(html, 'name', 'twitter:image', metadata.socialImage);
  html = replaceMeta(html, 'name', 'twitter:image:alt', `${SITE_BRAND} — ferramentas para desenvolvimento`);
  html = html.replace(
    /<link\s+rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeHtml(metadata.canonicalUrl)}" />`
  );
  const structuredData = JSON.stringify(metadata.structuredData).replaceAll('<', '\\u003c');
  html = html.replace(
    /<script id="temper-structured-data"[^>]*>[\s\S]*?<\/script>/i,
    `<script id="temper-structured-data" type="application/ld+json">${structuredData}</script>`
  );
  return html;
}

async function writeRoutePage(routePath: string, html: string): Promise<void> {
  const routeDirectory = routePath === '/'
    ? outputDirectory
    : path.join(outputDirectory, ...routePath.slice(1).split('/'));
  await mkdir(routeDirectory, { recursive: true });
  await writeFile(path.join(routeDirectory, 'index.html'), html);
}

for (const route of Object.values(TOOL_ROUTES)) {
  const html = createRouteHtml(route);
  await writeRoutePage(route.canonicalPath, html);
  for (const alias of route.aliases) {
    await writeRoutePage(alias, html);
  }
}

await writeFile(path.join(outputDirectory, 'sitemap.xml'), createSitemapXml());
await writeFile(path.join(outputDirectory, 'robots.txt'), createRobotsTxt());
await writeFile(path.join(outputDirectory, '_redirects'), createRedirectRules());
