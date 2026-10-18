import {
  ProjectFramework,
  AssetCategory,
  FrameworkDefinition,
  ProjectFileItem,
  DetectedProjectStructure,
} from '../types/index.ts';

export const FRAMEWORKS: FrameworkDefinition[] = [
  {
    id: 'react-next',
    name: 'React / Next.js / Vite',
    badge: 'Web',
    description: 'Estruturação para pastas public/ e src/assets/ com barrel index.ts para importações limpas.',
    defaultFolder: 'meu-projeto-react',
    categoryMap: {
      images: 'public/images',
      icons: 'public/icons',
      fonts: 'public/fonts',
      media: 'public/media',
      styles: 'src/styles',
      scripts: 'src/scripts',
      code: 'src',
      documents: 'public/docs',
      config: 'src/config',
      other: 'public/assets',
    },
    generateConfigCode: (files) => {
      const imageAndIcons = files.filter((f) => f.category === 'images' || f.category === 'icons');
      const exportsList = imageAndIcons
        .map((f) => {
          const cleanName = f.newName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, '_');
          const path = f.customPath || f.suggestedPath || f.originalPath;
          return `// ${f.newName}\nexport const ${cleanName}Asset = '/${path.replace(/^public\//, '')}';`;
        })
        .join('\n');

      const code = `// src/assets/index.ts (Gerado pelo ToolDev)
// Use nos seus componentes: <img src={LogoAsset} alt="..." /> ou Next.js <Image src={LogoAsset} ... />

${exportsList || '// Nenhum asset de imagem detectado'}

export const projectAssets = {
${imageAndIcons
  .map((f) => {
    const cleanName = f.newName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, '_');
    return `  ${cleanName}: '/${(f.customPath || f.suggestedPath || f.originalPath).replace(/^public\//, '')}',`;
  })
  .join('\n')}
} as const;
`;
      return {
        title: 'src/assets/index.ts (Exportador de Assets)',
        filename: 'src_assets_index.ts',
        code,
      };
    },
  },
  {
    id: 'html-web',
    name: 'Web Tradicional (HTML / CSS / JS)',
    badge: 'Frontend',
    description: 'Padrão clássico assets/img, assets/css e assets/js com index.html pronto para uso.',
    defaultFolder: 'meu-site-web',
    categoryMap: {
      images: 'assets/img',
      icons: 'assets/img/icons',
      fonts: 'assets/fonts',
      media: 'assets/media',
      styles: 'assets/css',
      scripts: 'assets/js',
      code: 'assets/js',
      documents: 'assets/docs',
      config: 'assets',
      other: 'assets',
    },
    generateConfigCode: (files) => {
      const cssFiles = files.filter((f) => f.category === 'styles' || f.originalExtension === 'css');
      const jsFiles = files.filter((f) => f.category === 'scripts' || f.originalExtension === 'js');
      const imgFiles = files.filter((f) => f.category === 'images' || f.category === 'icons');

      const code = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Meu Projeto Web</title>
${
  cssFiles.map((f) => `  <link rel="stylesheet" href="${f.customPath || f.suggestedPath || f.originalPath}">`).join('\n') ||
  '  <link rel="stylesheet" href="assets/css/style.css">'
}
</head>
<body>
  <header>
    <h1>Projeto Organizado com ToolDev</h1>
  </header>

  <main>
    <!-- Exemplos de assets vinculados: -->
${imgFiles
  .slice(0, 3)
  .map((f) => `    <img src="${f.customPath || f.suggestedPath || f.originalPath}" alt="${f.newName}">`)
  .join('\n')}
  </main>

${
  jsFiles.map((f) => `  <script src="${f.customPath || f.suggestedPath || f.originalPath}"></script>`).join('\n') ||
  '  <script src="assets/js/main.js"></script>'
}
</body>
</html>`;
      return {
        title: 'index.html (Boilerplate com caminhos)',
        filename: 'index.html',
        code,
      };
    },
  },
  {
    id: 'flutter',
    name: 'Flutter (Mobile / Multiplatform)',
    badge: 'Mobile',
    description: 'Estrutura padrão para apps Flutter com declaração automática no pubspec.yaml.',
    defaultFolder: 'meu_app_flutter',
    categoryMap: {
      images: 'assets/images',
      icons: 'assets/icons',
      fonts: 'assets/fonts',
      media: 'assets/audio',
      styles: 'assets/themes',
      scripts: 'lib',
      code: 'lib',
      documents: 'assets/docs',
      config: 'assets/config',
      other: 'assets/misc',
    },
    generateConfigCode: (files, projectName) => {
      const uniqueFolders = Array.from(
        new Set(
          files.map((f) => {
            const path = f.customPath || f.suggestedPath || f.originalPath;
            const lastSlash = path.lastIndexOf('/');
            return lastSlash !== -1 ? `${path.substring(0, lastSlash)}/` : 'assets/';
          })
        )
      ).sort();

      const yamlFolders = uniqueFolders.map((folder) => `    - ${folder}`).join('\n');

      const fontFiles = files.filter((f) => f.category === 'fonts');
      let fontsYaml = '';
      if (fontFiles.length > 0) {
        fontsYaml = `\n  fonts:\n    - family: AppFont\n      fonts:\n${fontFiles
          .map((f) => `        - asset: ${f.customPath || f.suggestedPath || f.originalPath}`)
          .join('\n')}`;
      }

      const code = `# pubspec.yaml
name: ${projectName || 'meu_app_flutter'}
description: Projeto Flutter configurado pelo ToolDev

flutter:
  uses-material-design: true

  # Assets declarados automaticamente:
  assets:
${yamlFolders || '    - assets/images/'}
${fontsYaml}
`;
      return {
        title: 'pubspec.yaml (Flutter Assets Config)',
        filename: 'pubspec.yaml',
        code,
      };
    },
  },
  {
    id: 'react-native',
    name: 'React Native / Expo',
    badge: 'Mobile',
    description: 'Configuração com adaptive-icon, splash e assets organizados para apps Android e iOS.',
    defaultFolder: 'meu-app-mobile',
    categoryMap: {
      images: 'assets/images',
      icons: 'assets/icons',
      fonts: 'assets/fonts',
      media: 'assets/media',
      styles: 'src/styles',
      scripts: 'src/utils',
      code: 'src',
      documents: 'assets/docs',
      config: 'assets',
      other: 'assets',
    },
    generateConfigCode: (files, projectName) => {
      const code = `// app.json (Configuração Expo / React Native)
{
  "expo": {
    "name": "${projectName || 'MeuApp'}",
    "slug": "${projectName || 'meu-app'}",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icons/icon.png",
    "splash": {
      "image": "./assets/images/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#ffffff"
    },
    "assetBundlePatterns": [
      "assets/**/*"
    ],
    "ios": {
      "supportsTablet": true
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/icons/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      }
    }
  }
}`;
      return {
        title: 'app.json (Expo Asset Bundle)',
        filename: 'app.json',
        code,
      };
    },
  },
  {
    id: 'vue-nuxt',
    name: 'Vue.js / Nuxt 3',
    badge: 'Fullstack',
    description: 'Pastas public/ e assets/ com suporte a imagens estáticas e módulos Nuxt.',
    defaultFolder: 'meu-projeto-nuxt',
    categoryMap: {
      images: 'public/images',
      icons: 'public/icons',
      fonts: 'public/fonts',
      media: 'public/media',
      styles: 'assets/css',
      scripts: 'assets/js',
      code: 'src',
      documents: 'public/docs',
      config: 'assets/config',
      other: 'public/misc',
    },
    generateConfigCode: (files) => {
      const code = `// nuxt.config.ts
export default defineNuxtConfig({
  css: [
${
  files
    .filter((f) => f.category === 'styles')
    .map((f) => `    '~/${f.customPath || f.suggestedPath || f.originalPath}',`)
    .join('\n') || "    '~/assets/css/main.css',"
}
  ],
  app: {
    head: {
      title: 'Nuxt 3 Project',
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }
      ]
    }
  }
});`;
      return {
        title: 'nuxt.config.ts',
        filename: 'nuxt.config.ts',
        code,
      };
    },
  },
  {
    id: 'node-backend',
    name: 'Node.js / Express / Backend',
    badge: 'Backend',
    description: 'Serviço de estáticos com pastas public/uploads e public/static prontas para CDN ou middleware.',
    defaultFolder: 'servidor-backend',
    categoryMap: {
      images: 'public/static/images',
      icons: 'public/static/icons',
      fonts: 'public/static/fonts',
      media: 'public/static/media',
      styles: 'public/static/css',
      scripts: 'public/static/js',
      code: 'src',
      documents: 'public/docs',
      config: 'config',
      other: 'public/uploads',
    },
    generateConfigCode: () => {
      const code = `// server.js (Configuração de Arquivos Estáticos Express)
const express = require('express');
const path = require('path');
const app = express();

// Middleware que serve os assets:
app.use('/static', express.static(path.join(__dirname, 'public/static')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(\`Servidor rodando em http://localhost:\${PORT}\`);
  console.log(\`Assets disponíveis em http://localhost:\${PORT}/static/images/\`);
});`;
      return {
        title: 'server.js (Express Static Assets)',
        filename: 'server.js',
        code,
      };
    },
  },
];

/**
 * Accurately classify file by probable type and function.
 * Respects extensions, MIME types, and filenames without falsely assuming
 * that non-image files in "assets" folders are images.
 */
export function classifyFile(file: File, relativePath?: string): AssetCategory {
  const name = file.name.toLowerCase();
  const extMatch = name.match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  // 1. Icons and Vectors (SVG and ICO, or image formats explicitly named logo/icon)
  if (ext === 'svg' || ext === 'ico') {
    return 'icons';
  }

  // 2. Standard Images (never classify HTML, CSS, JS or docs as images!)
  const imageExtensions = new Set([
    'png',
    'jpg',
    'jpeg',
    'webp',
    'avif',
    'gif',
    'bmp',
    'tiff',
    'tif',
    'heic',
    'heif',
  ]);
  if (imageExtensions.has(ext)) {
    // If explicitly an icon / logo by name, can be categorized under icons
    if (name.includes('icon') || name.startsWith('ic_') || name.includes('logo') || name.includes('favicon')) {
      return 'icons';
    }
    return 'images';
  }

  // 3. Fonts
  if (['ttf', 'otf', 'woff', 'woff2', 'eot'].includes(ext)) {
    return 'fonts';
  }

  // 4. Audio and Video (Media)
  if (['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a', 'mp4', 'webm', 'mov', 'avi', 'mkv'].includes(ext)) {
    return 'media';
  }

  // 5. Documents (README.MD, notes, PDFs, spreadsheets, text)
  if (['pdf', 'txt', 'md', 'markdown', 'doc', 'docx', 'csv', 'xlsx', 'xls', 'pptx', 'ppt', 'rtf', 'odt'].includes(ext)) {
    return 'documents';
  }

  // 6. Source Code (HTML, CSS, JS, TS, React, Vue, Dart, backend code)
  const codeExtensions = new Set([
    'html',
    'htm',
    'xhtml',
    'css',
    'scss',
    'sass',
    'less',
    'js',
    'jsx',
    'ts',
    'tsx',
    'mjs',
    'cjs',
    'dart',
    'vue',
    'svelte',
    'astro',
    'php',
    'py',
    'go',
    'rs',
    'c',
    'cpp',
    'h',
    'hpp',
    'java',
    'kt',
    'swift',
    'rb',
    'sh',
    'bash',
    'sql',
  ]);
  if (codeExtensions.has(ext)) {
    return 'code';
  }

  // 7. Configuration & Environment files
  if (
    ['json', 'yaml', 'yml', 'xml', 'toml', 'env', 'ini', 'editorconfig', 'properties', 'lock'].includes(ext) ||
    name === 'package.json' ||
    name === 'tsconfig.json' ||
    name.startsWith('.env') ||
    name === '.gitignore' ||
    name === '.editorconfig'
  ) {
    return 'config';
  }

  // 8. MIME type fallback for ambiguous extensions
  if (file.type) {
    if (file.type.startsWith('image/')) return 'images';
    if (file.type.startsWith('font/')) return 'fonts';
    if (file.type.startsWith('audio/') || file.type.startsWith('video/')) return 'media';
    if (file.type === 'text/html' || file.type === 'text/css' || file.type === 'text/javascript') return 'code';
    if (file.type.startsWith('text/')) return 'documents';
  }

  return 'other';
}

/**
 * Returns human-readable label and group info for a category
 */
export function getCategoryMeta(category: AssetCategory): {
  label: string;
  badgeColor: string;
} {
  switch (category) {
    case 'images':
      return { label: 'Imagens', badgeColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' };
    case 'icons':
      return { label: 'Ícones e Vetores', badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/20' };
    case 'fonts':
      return { label: 'Fontes', badgeColor: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' };
    case 'media':
      return { label: 'Áudio e Vídeo', badgeColor: 'text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20' };
    case 'documents':
      return { label: 'Documentos', badgeColor: 'text-blue-400 bg-blue-500/10 border-blue-500/20' };
    case 'code':
    case 'scripts':
    case 'styles':
      return { label: 'Código-fonte', badgeColor: 'text-sky-400 bg-sky-500/10 border-sky-500/20' };
    case 'config':
      return { label: 'Configuração', badgeColor: 'text-violet-400 bg-violet-500/10 border-violet-500/20' };
    case 'system':
      return { label: 'Sistema / Build', badgeColor: 'text-rose-400 bg-rose-500/10 border-rose-500/20' };
    default:
      return { label: 'Outros', badgeColor: 'text-slate-400 bg-slate-800 border-slate-700' };
  }
}

/**
 * Build professional file path inside framework folder if reorganization is requested
 */
export function calculateFilePath(
  file: File,
  category: AssetCategory,
  frameworkId: ProjectFramework,
  customName?: string
): string {
  const framework = FRAMEWORKS.find((f) => f.id === frameworkId) || FRAMEWORKS[0];
  const targetFolder = framework.categoryMap[category] || 'assets';
  const fileName = customName || file.name;
  return `${targetFolder}/${fileName}`;
}

/**
 * Detect real project structure by inspecting files and dependencies in package.json
 */
export async function detectProjectStructure(
  files: { file: File; relativePath: string }[]
): Promise<DetectedProjectStructure> {
  const filePaths = files.map((f) => f.relativePath);

  // 1. Detect existing asset directories
  const commonAssetFolderPrefixes = [
    'public/images',
    'public/icons',
    'public/assets',
    'public/media',
    'public/fonts',
    'src/assets',
    'src/images',
    'src/styles',
    'src/scripts',
    'assets/images',
    'assets/icons',
    'assets/img',
    'assets/fonts',
    'assets',
    'static',
  ];

  const detectedAssetFoldersSet = new Set<string>();
  for (const fp of filePaths) {
    const lastSlash = fp.lastIndexOf('/');
    if (lastSlash !== -1) {
      const folder = fp.substring(0, lastSlash);
      for (const prefix of commonAssetFolderPrefixes) {
        if (folder === prefix || folder.startsWith(`${prefix}/`)) {
          detectedAssetFoldersSet.add(prefix);
        }
      }
    }
  }
  const detectedAssetFolders = Array.from(detectedAssetFoldersSet).sort();

  // 2. Check for package.json
  const packageJsonItem = files.find(
    (f) => f.relativePath === 'package.json' || f.file.name === 'package.json'
  );

  if (packageJsonItem) {
    try {
      const text = await packageJsonItem.file.text();
      const pkg = JSON.parse(text);
      const allDeps = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
      };
      const scripts = pkg.scripts || {};

      // Next.js
      if (allDeps['next']) {
        return {
          frameworkName: 'Next.js',
          confidence: 'high',
          details: 'Next.js detectado através das dependências no package.json.',
          detectedAssetFolders,
          suggestedFrameworkId: 'react-next',
        };
      }

      // Vite + React
      if (allDeps['vite'] && (allDeps['react'] || filePaths.some((p) => p.endsWith('.jsx') || p.endsWith('.tsx')))) {
        return {
          frameworkName: 'React com Vite',
          confidence: 'high',
          details: 'React + Vite detectado no package.json e dependências.',
          detectedAssetFolders,
          suggestedFrameworkId: 'react-next',
        };
      }

      // Vite + Vue
      if (allDeps['vite'] && allDeps['vue']) {
        return {
          frameworkName: 'Vue com Vite',
          confidence: 'high',
          details: 'Vue.js + Vite detectado no package.json.',
          detectedAssetFolders,
          suggestedFrameworkId: 'vue-nuxt',
        };
      }

      // React (Create React App / custom)
      if (allDeps['react'] || allDeps['react-dom']) {
        return {
          frameworkName: 'React',
          confidence: 'high',
          details: 'React detectado através de dependências no package.json.',
          detectedAssetFolders,
          suggestedFrameworkId: 'react-next',
        };
      }

      // Nuxt
      if (allDeps['nuxt'] || allDeps['nuxt3']) {
        return {
          frameworkName: 'Nuxt 3',
          confidence: 'high',
          details: 'Nuxt framework detectado no package.json.',
          detectedAssetFolders,
          suggestedFrameworkId: 'vue-nuxt',
        };
      }

      // Node.js Backend
      if (allDeps['express'] || allDeps['fastify'] || allDeps['koa'] || allDeps['@nestjs/core']) {
        return {
          frameworkName: 'Node.js Backend',
          confidence: 'high',
          details: 'Servidor backend Node.js detectado nas dependências.',
          detectedAssetFolders,
          suggestedFrameworkId: 'node-backend',
        };
      }

      // Generic Node.js project
      return {
        frameworkName: 'Projeto Node.js / JavaScript',
        confidence: 'medium',
        details: 'Projeto configurado com package.json.',
        detectedAssetFolders,
        suggestedFrameworkId: 'react-next',
      };
    } catch {
      // JSON parse error, continue checks
    }
  }

  // 3. Check for pubspec.yaml (Flutter)
  const pubspecItem = files.find(
    (f) => f.relativePath === 'pubspec.yaml' || f.file.name === 'pubspec.yaml'
  );
  if (pubspecItem) {
    return {
      frameworkName: 'Flutter (Dart)',
      confidence: 'high',
      details: 'Projeto Flutter mobile/multiplataforma detectado pelo pubspec.yaml.',
      detectedAssetFolders,
      suggestedFrameworkId: 'flutter',
    };
  }

  // 4. Check for Traditional Web (HTML, CSS, JS without package.json)
  const hasIndexHtml = filePaths.some((p) => p === 'index.html' || p.endsWith('/index.html'));
  const hasStylesOrScripts = filePaths.some(
    (p) => p.endsWith('.css') || p.endsWith('.js')
  );

  if (hasIndexHtml && hasStylesOrScripts) {
    return {
      frameworkName: 'Projeto Web Tradicional (HTML / CSS / JS)',
      confidence: 'high',
      details: 'Estrutura web padrão com HTML5, CSS e JavaScript sem empacotador.',
      detectedAssetFolders,
      suggestedFrameworkId: 'html-web',
    };
  }

  if (hasIndexHtml) {
    return {
      frameworkName: 'HTML5 Estático',
      confidence: 'medium',
      details: 'Arquivo HTML raiz encontrado.',
      detectedAssetFolders,
      suggestedFrameworkId: 'html-web',
    };
  }

  // 5. Unidentified / Custom structure
  return {
    frameworkName: 'Estrutura não identificada',
    confidence: 'low',
    details: 'Estrutura personalizada ou sem manifestos padrão (package.json / pubspec.yaml).',
    detectedAssetFolders,
    suggestedFrameworkId: 'react-next',
  };
}
