import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createRedirectRules,
  createRobotsTxt,
  createSitemapXml,
  getPageSeoMetadata,
  getRouteByPath,
  getStaticHtmlOutputPath,
  SITE_ORIGIN,
  SOCIAL_IMAGE,
  TOOL_ROUTES,
} from '../src/utils/seoRoutes.ts';

const uiBuilderSource = readFileSync(
  new URL('../src/components/tools/ImageToCodeBuilder.tsx', import.meta.url),
  'utf8',
);
assert.match(
  uiBuilderSource,
  /<h1\\b[^>]*>[\\s\\S]*?Gerador de Interfaces a partir de Imagem[\\s\\S]*?<\\/h1>/,
);

for (const route of Object.values(TOOL_ROUTES)) {
  const metadata = getPageSeoMetadata(route);
  assert.equal(metadata.canonicalUrl, `${SITE_ORIGIN}${route.canonicalPath}`);
  assert.ok(metadata.title.includes('TemperDevWorks'));
  assert.equal(metadata.socialImage, SOCIAL_IMAGE);
  assert.equal(metadata.robots, route.indexable ? 'index, follow' : 'noindex, follow');
}

assert.equal(getStaticHtmlOutputPath('/'), 'index.html');
assert.equal(getStaticHtmlOutputPath('/gerador-de-ui'), 'gerador-de-ui.html');
assert.equal(getStaticHtmlOutputPath('/gerador-de-ui/'), 'gerador-de-ui.html');
assert.equal(getStaticHtmlOutputPath('/nested/tool'), 'nested/tool.html');
assert.throws(() => getStaticHtmlOutputPath('/../outside'), /Invalid route path/);

assert.equal(getRouteByPath('/gerador-de-ui/'), TOOL_ROUTES['ui-builder']);
assert.equal(getRouteByPath('/ui-builder'), TOOL_ROUTES['ui-builder']);
assert.equal(getRouteByPath('/proofloop'), null);
assert.equal(getRouteByPath('/pagina-inexistente'), null);

const sitemap = createSitemapXml();
assert.ok(sitemap.includes(`${SITE_ORIGIN}/`));
assert.ok(sitemap.includes(`${SITE_ORIGIN}/gerador-de-ui`));
assert.ok(!sitemap.includes('proofloop'));
assert.ok(!sitemap.includes('quadro-kanban'));

const robots = createRobotsTxt();
assert.ok(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`));
assert.ok(robots.includes('Disallow: /api/'));
assert.match(createRedirectRules(), /\/gerador-de-ui\/ \/gerador-de-ui 301/);
assert.match(createRedirectRules(), /\/ui-builder \/gerador-de-ui 301/);
assert.doesNotMatch(createRedirectRules(), /proofloop/);

const privacyData = getPageSeoMetadata(TOOL_ROUTES.privacy).structuredData;
assert.equal(privacyData['@type'], 'WebPage');
assert.ok(!('offers' in privacyData));
assert.equal(getPageSeoMetadata(TOOL_ROUTES.dashboard).structuredData['@type'], 'WebSite');
assert.equal(getPageSeoMetadata(TOOL_ROUTES.kanban).structuredData['@type'], 'WebApplication');

console.log('SEO routes tests passed.');
