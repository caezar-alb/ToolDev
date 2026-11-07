import {
  ProjectFramework, AssetCategory, FrameworkDefinition, ProjectFileItem,
  DetectedProjectStructure, AssetKind,
} from '../types/index.ts';

type FrameworkOptions = {
  id: ProjectFramework; name: string; badge: string; base: string;
  description: string; defaultFolder: string;
};

function makeFramework(options: FrameworkOptions): FrameworkDefinition {
  const folder = (name: string) => options.base + '/' + name;
  return {
    id: options.id, name: options.name, badge: options.badge,
    description: options.description, defaultFolder: options.defaultFolder,
    categoryMap: {
      images: folder('images'), icons: folder('icons'), fonts: folder('fonts'),
      media: folder('media'), styles: folder('media'), scripts: folder('media'),
      code: folder('media'), documents: folder('docs'), config: folder('misc'), other: folder('misc'),
    },
    generateConfigCode: (files, projectName) => {
      const folders = Array.from(new Set(files.map((file) => {
        const path = file.customPath || file.suggestedPath || '';
        const slash = path.lastIndexOf('/');
        return slash >= 0 ? path.slice(0, slash + 1) : '';
      }).filter(Boolean))).sort();
      return {
        title: 'Instruções de integração',
        filename: 'FORGEDEVWORKS-ASSETS.md',
        code: [
          '# ForgeDevWorks — integração de assets', '', 'Projeto: ' + (projectName || options.defaultFolder),
          'Stack: ' + options.name, '', 'Pastas incluídas:', ...folders.map((path) => '- ' + path),
          '', 'Revise e atualize imports, URLs e referências no código do projeto.',
        ].join('\n'),
      };
    },
  };
}

export const FRAMEWORKS: FrameworkDefinition[] = [
  makeFramework({ id: 'nextjs', name: 'Next.js', badge: 'Web', base: 'public/assets', description: 'Assets públicos em public/assets, acessíveis por URL.', defaultFolder: 'meu-projeto-next' }),
  makeFramework({ id: 'react-vite', name: 'React / Vite', badge: 'Web', base: 'src/assets', description: 'Assets importados pelo app em src/assets.', defaultFolder: 'meu-projeto-react' }),
  makeFramework({ id: 'vue-nuxt', name: 'Vue / Nuxt', badge: 'Web', base: 'src/assets', description: 'Assets do app organizados em src/assets.', defaultFolder: 'meu-projeto-vue' }),
  makeFramework({ id: 'angular', name: 'Angular', badge: 'Web', base: 'src/assets', description: 'Recursos estáticos organizados em src/assets.', defaultFolder: 'meu-projeto-angular' }),
  makeFramework({ id: 'svelte', name: 'Svelte / SvelteKit', badge: 'Web', base: 'static/assets', description: 'Arquivos públicos em static/assets.', defaultFolder: 'meu-projeto-svelte' }),
  makeFramework({ id: 'astro', name: 'Astro', badge: 'Web', base: 'public/assets', description: 'Arquivos públicos em public/assets.', defaultFolder: 'meu-projeto-astro' }),
  makeFramework({ id: 'html-web', name: 'HTML / CSS / JS', badge: 'Web', base: 'assets', description: 'Estrutura independente de bundler em assets/.', defaultFolder: 'meu-site' }),
  makeFramework({ id: 'flutter', name: 'Flutter', badge: 'Mobile', base: 'assets', description: 'Assets declarados no pubspec.yaml.', defaultFolder: 'meu_app_flutter' }),
  makeFramework({ id: 'react-native', name: 'React Native / Expo', badge: 'Mobile', base: 'assets', description: 'Recursos do app em assets/.', defaultFolder: 'meu-app-mobile' }),
  makeFramework({ id: 'android', name: 'Android nativo', badge: 'Mobile', base: 'app/src/main/assets', description: 'Recursos do projeto Android em assets/.', defaultFolder: 'meu-app-android' }),
  makeFramework({ id: 'ios', name: 'iOS / Swift', badge: 'Mobile', base: 'Resources/Assets', description: 'Recursos do app em Resources/Assets.', defaultFolder: 'meu-app-ios' }),
  makeFramework({ id: 'node-backend', name: 'Node.js / Backend', badge: 'Backend', base: 'public/assets', description: 'Arquivos estáticos servidos pelo backend.', defaultFolder: 'meu-backend' }),
  makeFramework({ id: 'python-backend', name: 'Python / Backend', badge: 'Backend', base: 'static/assets', description: 'Arquivos estáticos em static/assets.', defaultFolder: 'meu-backend-python' }),
  makeFramework({ id: 'laravel', name: 'Laravel', badge: 'Backend', base: 'public/assets', description: 'Arquivos públicos em public/assets.', defaultFolder: 'meu-laravel' }),
  makeFramework({ id: 'unity', name: 'Unity', badge: 'Game', base: 'Assets/Resources', description: 'Assets organizados em Assets/Resources.', defaultFolder: 'meu-jogo-unity' }),
  makeFramework({ id: 'custom', name: 'Projeto personalizado', badge: 'Geral', base: 'assets', description: 'Estrutura genérica para projetos sem stack identificado.', defaultFolder: 'meu-projeto' }),
];

const IMAGE_EXT = new Set(['png','jpg','jpeg','webp','avif','gif','bmp','tiff','tif','heic','heif']);
const FONT_EXT = new Set(['ttf','otf','woff','woff2','eot']);
const AUDIO_EXT = new Set(['mp3','wav','ogg','aac','flac','m4a']);
const VIDEO_EXT = new Set(['mp4','webm','mov','avi','mkv']);

function extOf(name: string): string { return name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || ''; }
function normalizePath(path: string): string { return path.replace(/\\/g, '/').replace(/^\.\/+/, '').toLowerCase(); }
function findFile(files: Array<{ file: File; relativePath: string }>, name: string) {
  const target = name.toLowerCase();
  return files.find((item) => {
    const path = normalizePath(item.relativePath);
    return path === target || path.endsWith('/' + target);
  });
}
function detection(
  frameworkName: string, confidence: DetectedProjectStructure['confidence'],
  details: string, folders: string[], suggestedFrameworkId: ProjectFramework
): DetectedProjectStructure {
  return { frameworkName, confidence, details, detectedAssetFolders: folders, suggestedFrameworkId };
}

export function classifyFile(file: File, relativePath = ''): AssetCategory {
  const name = file.name.toLowerCase();
  const path = normalizePath(relativePath || file.name);
  const ext = extOf(name);
  const iconFolder = path.split('/').some((part) => ['icon','icons','logo','logos','favicon','brand'].includes(part));
  const iconName = /(^|[-_. ])(icon|logo|favicon|brandmark|wordmark)([-_. ]|$)/i.test(name);

  if (ext === 'svg' || ext === 'ico' || (IMAGE_EXT.has(ext) && (iconFolder || iconName))) return 'icons';
  if (IMAGE_EXT.has(ext)) return 'images';
  if (FONT_EXT.has(ext)) return 'fonts';
  if (AUDIO_EXT.has(ext) || VIDEO_EXT.has(ext)) return 'media';
  if (['pdf','txt','md','markdown','doc','docx','csv','xlsx','xls','pptx','ppt','rtf','odt'].includes(ext)) return 'documents';
  if (['css','scss','sass','less'].includes(ext)) return 'styles';
  if (['js','jsx','ts','tsx','mjs','cjs'].includes(ext)) return 'scripts';
  if (['html','htm','xhtml','dart','vue','svelte','astro','php','py','go','rs','c','cpp','h','hpp','java','kt','swift','rb','sh','bash','sql'].includes(ext)) return 'code';
  if (
    ['json','yaml','yml','xml','toml','env','ini','editorconfig','properties','lock'].includes(ext) ||
    name === 'package.json' || name === 'tsconfig.json' || name.startsWith('.env') ||
    name === '.gitignore' || name === '.editorconfig' || name === 'pubspec.yaml'
  ) return 'config';
  if (file.type) {
    if (file.type.startsWith('image/')) return 'images';
    if (file.type.startsWith('font/')) return 'fonts';
    if (file.type.startsWith('audio/') || file.type.startsWith('video/')) return 'media';
    if (file.type.startsWith('text/')) return 'documents';
  }
  return 'other';
}

export function isOrganizableAsset(file: File, path = ''): boolean {
  const category = classifyFile(file, path);
  return category === 'images' || category === 'icons' || category === 'fonts' || category === 'media';
}

export function inferAssetKind(
  file: File, relativePath = '', dimensions?: { width: number; height: number }
): AssetKind {
  const text = (file.name + ' ' + relativePath).toLowerCase().replace(/\\/g, '/');
  const ext = extOf(file.name);
  if (FONT_EXT.has(ext)) return 'font';
  if (AUDIO_EXT.has(ext)) return 'audio';
  if (VIDEO_EXT.has(ext)) return 'video';
  if (/app[-_ ]?icon|launcher|mipmap|adaptive[-_ ]?icon/.test(text)) return 'app-icon';
  if (/favicon/.test(text)) return 'favicon';
  if (/logo|wordmark|brandmark/.test(text)) return 'logo';
  if (/icon|icons|glyph|symbol/.test(text) || ext === 'svg' || ext === 'ico') return 'icon';
  if (/banner|hero|cover|header/.test(text)) return 'banner';
  if (/illustration|illustrations|artwork|drawing/.test(text)) return 'illustration';
  if (/screenshot|screen-shot|captura|preview/.test(text)) return 'screenshot';
  if (/background|wallpaper|texture|pattern/.test(text)) return 'background';
  if (/avatar|profile|user-photo|portrait/.test(text)) return 'avatar';
  if (/product|produto|item-photo/.test(text)) return 'product-image';
  if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
    const ratio = dimensions.width / dimensions.height;
    const max = Math.max(dimensions.width, dimensions.height);
    if (ratio >= 2.15) return 'banner';
    if (ratio <= 0.7 && dimensions.height >= 700) return 'background';
    if (ratio >= 0.92 && ratio <= 1.08 && max <= 256) return 'icon';
  }
  return 'image';
}

export function getAssetFolder(frameworkId: ProjectFramework, kind: AssetKind): string {
  const framework = FRAMEWORKS.find((item) => item.id === frameworkId) || FRAMEWORKS[FRAMEWORKS.length - 1];
  const base = (framework.categoryMap.images || 'assets/images').replace(/\/images$/, '');
  const folders: Record<AssetKind, string> = {
    logo: 'logos', icon: 'icons', favicon: 'icons', 'app-icon': 'icons/app',
    banner: 'banners', illustration: 'illustrations', screenshot: 'screenshots',
    background: 'backgrounds', avatar: 'images/avatars', 'product-image': 'images/products',
    image: 'images', font: 'fonts', audio: 'media/audio', video: 'media/video',
    document: 'docs', other: 'misc',
  };
  return base + '/' + folders[kind];
}

export function suggestAssetName(originalName: string, kind: AssetKind, index = 1): string {
  const extension = extOf(originalName);
  const base = originalName.replace(/\.[^/.]+$/, '');
  const clean = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const generic = !clean || /^(image|img|untitled|download|file|arquivo|screenshot|dsc|photo|picture|img-?\d+|dsc-?\d+|\d{3,})($|-)/.test(clean);
  if (!generic) return clean + (extension ? '.' + extension : '');
  const prefixes: Record<AssetKind, string> = {
    logo:'logo-primary', icon:'icon', favicon:'favicon', 'app-icon':'app-icon',
    banner:'hero-banner', illustration:'illustration', screenshot:'screenshot',
    background:'background', avatar:'user-avatar', 'product-image':'product-image',
    image:'image', font:'font', audio:'audio', video:'video', document:'document', other:'asset',
  };
  return prefixes[kind] + (index > 1 ? '-' + String(index).padStart(2, '0') : '') + (extension ? '.' + extension : '');
}

export function getAssetKindLabel(kind: AssetKind): string {
  const labels: Record<AssetKind, string> = {
    logo:'Logo', icon:'Ícone', favicon:'Favicon', 'app-icon':'Ícone do app',
    banner:'Banner / Hero', illustration:'Ilustração', screenshot:'Screenshot',
    background:'Background', avatar:'Avatar', 'product-image':'Imagem de produto',
    image:'Imagem', font:'Fonte', audio:'Áudio', video:'Vídeo', document:'Documento', other:'Outro',
  };
  return labels[kind];
}

export function getCategoryMeta(category: AssetCategory): { label: string; badgeColor: string } {
  const labels: Record<string, { label: string; badgeColor: string }> = {
    images:{label:'Imagens',badgeColor:'text-sky-300 bg-sky-500/10 border-sky-500/20'},
    icons:{label:'Ícones / vetores',badgeColor:'text-amber-300 bg-amber-500/10 border-amber-500/20'},
    fonts:{label:'Fontes',badgeColor:'text-violet-300 bg-violet-500/10 border-violet-500/20'},
    media:{label:'Mídia',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    code:{label:'Código',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    styles:{label:'Estilos',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    scripts:{label:'Scripts',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    documents:{label:'Documentos',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    config:{label:'Configuração',badgeColor:'text-neutral-300 bg-neutral-800 border-neutral-700'},
    system:{label:'Sistema',badgeColor:'text-rose-300 bg-rose-500/10 border-rose-500/20'},
    other:{label:'Outros',badgeColor:'text-neutral-400 bg-neutral-800 border-neutral-700'},
  };
  return labels[category] || labels.other;
}

export function calculateFilePath(file: File, category: AssetCategory, frameworkId: ProjectFramework, customName?: string): string {
  const kind = inferAssetKind(file);
  const name = customName || file.name;
  if (category === 'fonts') return getAssetFolder(frameworkId, 'font') + '/' + name;
  if (category === 'media') return getAssetFolder(frameworkId, AUDIO_EXT.has(extOf(name)) ? 'audio' : 'video') + '/' + name;
  return getAssetFolder(frameworkId, kind) + '/' + name;
}

export async function detectProjectStructure(files: Array<{ file: File; relativePath: string }>): Promise<DetectedProjectStructure> {
  const paths = files.map((item) => normalizePath(item.relativePath));
  const hasPath = (name: string) => paths.some((path) => path === name.toLowerCase() || path.endsWith('/' + name.toLowerCase()));
  const hasExt = (extension: string) => paths.some((path) => path.endsWith('.' + extension.toLowerCase()));
  const folders = new Set<string>();
  const knownFolders = ['assets','src/assets','public/assets','static/assets','app/src/main/assets','resources/assets','assets/images','assets/icons','public/images','public/icons'];
  for (const path of paths) for (const folder of knownFolders) {
    if (path === folder || path.startsWith(folder + '/') || path.includes('/' + folder + '/')) folders.add(folder);
  }
  const detectedFolders = Array.from(folders).sort();

  if (findFile(files, 'pubspec.yaml')) return detection('Flutter (Dart)','high','pubspec.yaml encontrado. O destino segue o padrão assets/ do Flutter.',detectedFolders,'flutter');

  const packageFile = findFile(files, 'package.json');
  if (packageFile) {
    try {
      const manifest = JSON.parse(await packageFile.file.text()) as { dependencies?: Record<string,string>; devDependencies?: Record<string,string> };
      const deps = { ...(manifest.dependencies || {}), ...(manifest.devDependencies || {}) };
      if (deps.next) return detection('Next.js','high','Dependência next encontrada no package.json.',detectedFolders,'nextjs');
      if (deps.expo || deps['react-native']) return detection('React Native / Expo','high','Dependência expo ou react-native encontrada.',detectedFolders,'react-native');
      if (deps['@angular/core']) return detection('Angular','high','Dependência @angular/core encontrada.',detectedFolders,'angular');
      if (deps.nuxt) return detection('Nuxt','high','Dependência nuxt encontrada.',detectedFolders,'vue-nuxt');
      if (deps.svelte || deps['@sveltejs/kit']) return detection('Svelte / SvelteKit','high','Dependência Svelte encontrada.',detectedFolders,'svelte');
      if (deps.astro) return detection('Astro','high','Dependência astro encontrada.',detectedFolders,'astro');
      if (deps.vue) return detection('Vue','high','Dependência vue encontrada.',detectedFolders,'vue-nuxt');
      if (deps.react || deps['react-dom']) return detection('React / Vite',deps.vite ? 'high' : 'medium',deps.vite ? 'React e Vite encontrados.' : 'React detectado; bundler não identificado.',detectedFolders,'react-vite');
      if (deps.express || deps.fastify || deps.koa || deps['@nestjs/core']) return detection('Node.js / Backend','high','Dependência de backend Node.js encontrada.',detectedFolders,'node-backend');
      return detection('JavaScript / Node.js','medium','package.json encontrado, mas nenhum framework conhecido foi identificado. Escolha o destino.',detectedFolders,'custom');
    } catch {
      // Manifesto inválido não deve forçar a identificação.
    }
  }

  const gradle = hasPath('settings.gradle') || hasPath('settings.gradle.kts') || hasPath('app/build.gradle') || hasPath('app/build.gradle.kts');
  if (gradle && (hasPath('AndroidManifest.xml') || hasExt('kt') || hasExt('java'))) return detection('Android nativo','high','Arquivos Gradle e fontes Android encontrados.',detectedFolders,'android');
  if (hasPath('project.pbxproj') || (hasPath('Package.swift') && hasExt('swift'))) return detection('iOS / Swift','high','Projeto Xcode ou pacote Swift encontrado.',detectedFolders,'ios');

  if (hasPath('artisan') || hasPath('composer.json')) {
    const composer = findFile(files,'composer.json');
    if (composer) {
      try {
        if (/laravel\/framework/i.test(await composer.file.text()) || hasPath('artisan')) return detection('Laravel','high','Estrutura Laravel encontrada.',detectedFolders,'laravel');
      } catch { /* Continue with other fingerprints. */ }
    }
  }

  if (hasPath('manage.py') || hasPath('requirements.txt') || hasPath('pyproject.toml')) {
    const requirements = findFile(files,'requirements.txt');
    const pyproject = findFile(files,'pyproject.toml');
    let contents = '';
    try {
      if (requirements) contents += await requirements.file.text();
      if (pyproject) contents += await pyproject.file.text();
    } catch { /* Manifesto é opcional para detectar Python. */ }
    if (hasPath('manage.py') || /django/i.test(contents)) return detection('Django / Python','high','manage.py ou dependência Django encontrada.',detectedFolders,'python-backend');
    return detection('Python / Backend','medium','Manifesto Python encontrado.',detectedFolders,'python-backend');
  }

  if (hasPath('projectsettings/projectversion.txt') || (paths.some((path) => path.startsWith('assets/')) && hasPath('projectversion.txt'))) return detection('Unity','high','ProjectSettings e Assets/ encontrados.',detectedFolders,'unity');
  if (hasPath('index.html') && (hasExt('css') || hasExt('js'))) return detection('Web tradicional (HTML / CSS / JS)','high','index.html acompanhado de CSS ou JavaScript.',detectedFolders,'html-web');
  if (hasPath('index.html')) return detection('HTML estático','medium','index.html encontrado; confirme o destino.',detectedFolders,'html-web');
  return detection('Projeto não identificado','low','Nenhum manifesto conhecido foi encontrado. Você pode escolher manualmente o padrão de pastas.',detectedFolders,'custom');
}
