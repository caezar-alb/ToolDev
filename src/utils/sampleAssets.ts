/**
 * Generic mock project structures for internal automated testing
 */

export async function createSampleAssetFiles(): Promise<File[]> {
  const samples = [
    { name: 'produto-preview.png', text: 'PRODUTO PREVIEW', w: 800, h: 600, color1: '#1e293b', color2: '#0f172a', type: 'image/png' },
    { name: 'banner-principal.png', text: 'BANNER PRINCIPAL', w: 1200, h: 630, color1: '#065f46', color2: '#047857', type: 'image/png' },
    { name: 'foto-hero.jpg', text: 'HERO HEADPHONES', w: 1024, h: 768, color1: '#1e1b4b', color2: '#312e81', type: 'image/jpeg' },
    { name: 'icone-app.webp', text: 'ICONE LOGO', w: 512, h: 512, color1: '#431407', color2: '#7c2d12', type: 'image/webp' },
    { name: 'card-destaque.png', text: 'CARD DESTAQUE', w: 600, h: 400, color1: '#3b0764', color2: '#581c87', type: 'image/png' },
  ];

  const files: File[] = [];

  for (const s of samples) {
    const canvas = document.createElement('canvas');
    canvas.width = s.w;
    canvas.height = s.h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, s.w, s.h);
      grad.addColorStop(0, s.color1);
      grad.addColorStop(1, s.color2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s.w, s.h);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.text, s.w / 2, s.h / 2);
    }

    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, s.type, 0.9));
    if (blob) {
      const file = new File([blob], s.name, { type: s.type, lastModified: Date.now() });
      files.push(file);
    }
  }

  return files;
}

/**
 * Generic mock web project for automated testing:
 * web-app-project/
 * ├── .git/ (HEAD, config, objects) -> Ignored
 * ├── public/images/
 * ├── public/icons/
 * ├── public/docs/
 * ├── src/scripts/
 * ├── src/styles/
 * ├── index.html
 * └── package.json
 */
export function createMockWebAppProjectFiles(): File[] {
  const fileDefs = [
    {
      name: 'banner-hero.png',
      relPath: 'web-app-project/public/images/banner-hero.png',
      type: 'image/png',
      content: 'fake-png-banner-data',
    },
    {
      name: 'background-pattern.png',
      relPath: 'web-app-project/public/images/background-pattern.png',
      type: 'image/png',
      content: 'fake-png-background-data',
    },
    {
      name: 'logo-brand.png',
      relPath: 'web-app-project/public/icons/logo-brand.png',
      type: 'image/png',
      content: 'fake-png-logo-icon-data',
    },
    {
      name: 'README.MD',
      relPath: 'web-app-project/public/docs/README.MD',
      type: 'text/markdown',
      content: '# Web App Documentation\nDocumentação do projeto.',
    },
    {
      name: 'app-main.js',
      relPath: 'web-app-project/src/scripts/app-main.js',
      type: 'text/javascript',
      content: 'export function initApp() { console.log("Init"); }',
    },
    {
      name: 'main-theme.css',
      relPath: 'web-app-project/src/styles/main-theme.css',
      type: 'text/css',
      content: ':root { --primary: #059669; }',
    },
    {
      name: 'index.html',
      relPath: 'web-app-project/index.html',
      type: 'text/html',
      content: '<!DOCTYPE html><html><head><title>Web App</title></head><body><h1>Web App</h1></body></html>',
    },
    {
      name: 'package.json',
      relPath: 'web-app-project/package.json',
      type: 'application/json',
      content: JSON.stringify(
        {
          name: 'web-app-project',
          private: true,
          version: '1.0.0',
          dependencies: { react: '^18.2.0', 'react-dom': '^18.2.0' },
          devDependencies: { vite: '^5.0.0' },
        },
        null,
        2
      ),
    },
    // Git internal files - MUST BE EXCLUDED
    {
      name: 'HEAD',
      relPath: 'web-app-project/.git/HEAD',
      type: 'text/plain',
      content: 'ref: refs/heads/main\n',
    },
    {
      name: 'config',
      relPath: 'web-app-project/.git/config',
      type: 'text/plain',
      content: '[core]\n\trepositoryformatversion = 0\n',
    },
    {
      name: 'COMMIT_EDITMSG',
      relPath: 'web-app-project/.git/COMMIT_EDITMSG',
      type: 'text/plain',
      content: 'Initial commit',
    },
    {
      name: 'pack-994.pack',
      relPath: 'web-app-project/.git/objects/pack/pack-994.pack',
      type: 'application/octet-stream',
      content: 'git-pack-data',
    },
  ];

  return fileDefs.map((def) => {
    const blob = new Blob([def.content], { type: def.type });
    const file = new File([blob], def.name, { type: def.type, lastModified: Date.now() });
    Object.defineProperty(file, 'webkitRelativePath', {
      value: def.relPath,
      writable: true,
    });
    return file;
  });
}

/**
 * Creates a project without framework (pure HTML, CSS, JS) for testing
 */
export function createHtmlWebProjectSampleFiles(): File[] {
  const fileDefs = [
    {
      name: 'hero-banner.webp',
      relPath: 'site-institucional/assets/img/hero-banner.webp',
      type: 'image/webp',
      content: 'fake-webp-image',
    },
    {
      name: 'icon-chat.svg',
      relPath: 'site-institucional/assets/img/icons/icon-chat.svg',
      type: 'image/svg+xml',
      content: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="..."/></svg>',
    },
    {
      name: 'style.css',
      relPath: 'site-institucional/assets/css/style.css',
      type: 'text/css',
      content: 'body { font-family: sans-serif; }',
    },
    {
      name: 'main.js',
      relPath: 'site-institucional/assets/js/main.js',
      type: 'text/javascript',
      content: 'document.addEventListener("DOMContentLoaded", () => { console.log("Site pronto"); });',
    },
    {
      name: 'index.html',
      relPath: 'site-institucional/index.html',
      type: 'text/html',
      content: '<!DOCTYPE html><html><head><title>Site Institucional</title></head><body><h1>Bem-vindo</h1></body></html>',
    },
    {
      name: 'contato.html',
      relPath: 'site-institucional/contato.html',
      type: 'text/html',
      content: '<!DOCTYPE html><html><head><title>Contato</title></head><body><h1>Fale Conosco</h1></body></html>',
    },
    {
      name: 'tabela_complicada.html',
      relPath: 'site-institucional/tabela_complicada.html',
      type: 'text/html',
      content: '<!DOCTYPE html><html><body><table><tr><td>Dados</td></tr></table></body></html>',
    },
    {
      name: 'NOTAS_ESTUDOS.MD',
      relPath: 'site-institucional/docs/NOTAS_ESTUDOS.MD',
      type: 'text/markdown',
      content: '# Notas de Estudo\nDocumentação técnica do projeto.',
    },
  ];

  return fileDefs.map((def) => {
    const blob = new Blob([def.content], { type: def.type });
    const file = new File([blob], def.name, { type: def.type, lastModified: Date.now() });
    Object.defineProperty(file, 'webkitRelativePath', {
      value: def.relPath,
      writable: true,
    });
    return file;
  });
}

/**
 * Creates a project using src/assets/ for testing
 */
export function createSrcAssetsProjectSampleFiles(): File[] {
  const fileDefs = [
    {
      name: 'logo_tecnologia.svg',
      relPath: 'dashboard-app/src/assets/logo_tecnologia.svg',
      type: 'image/svg+xml',
      content: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>',
    },
    {
      name: 'banner_analytics.png',
      relPath: 'dashboard-app/src/images/banner_analytics.png',
      type: 'image/png',
      content: 'fake-png-banner',
    },
    {
      name: 'App.tsx',
      relPath: 'dashboard-app/src/App.tsx',
      type: 'text/typescript',
      content: 'export default function App() { return <div>Dashboard</div>; }',
    },
    {
      name: 'package.json',
      relPath: 'dashboard-app/package.json',
      type: 'application/json',
      content: JSON.stringify(
        {
          name: 'dashboard-app',
          dependencies: { react: '^18.2.0', next: '14.1.0' },
        },
        null,
        2
      ),
    },
  ];

  return fileDefs.map((def) => {
    const blob = new Blob([def.content], { type: def.type });
    const file = new File([blob], def.name, { type: def.type, lastModified: Date.now() });
    Object.defineProperty(file, 'webkitRelativePath', {
      value: def.relPath,
      writable: true,
    });
    return file;
  });
}
