/**
 * Utility to extract and scan files from dropped items or file inputs,
 * preserving relative project paths and intelligently ignoring tool internals
 * (.git, node_modules, .next, dist, build, etc.) without losing legitimate user files.
 */

interface WebkitEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file: (successCallback: (file: File) => void, errorCallback?: (error: any) => void) => void;
  createReader: () => {
    readEntries: (successCallback: (entries: WebkitEntry[]) => void, errorCallback?: (error: any) => void) => void;
  };
}

export const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  '.next',
  '.nuxt',
  'dist',
  'build',
  '.cache',
  'coverage',
  '.svn',
  '.hg',
  '.dart_tool',
  '.idea',
  '.vscode',
  'Pods',
  'DerivedData',
  '__pycache__',
  '.turbo',
  '.svelte-kit',
  '.output',
]);

export const IGNORED_SYSTEM_FILES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  '.npmignore',
  'npm-debug.log',
  'yarn-debug.log',
  'yarn-error.log',
  'pnpm-debug.log',
]);

export interface IgnoredCheckResult {
  isIgnored: boolean;
  reason?: string;
}

/**
 * Checks if a path or filename should be excluded from standard project assets
 * Context-aware: does NOT exclude legitimate files named 'HEAD', 'main', 'index', or 'config'
 * unless they are inside an internal directory (e.g. inside .git).
 */
export function checkIgnoredPath(fullPath: string, name: string): IgnoredCheckResult {
  const normalizedPath = fullPath.replace(/\\/g, '/');
  const parts = normalizedPath.split('/').filter(Boolean);

  // 1. Check directory segments
  for (const part of parts) {
    if (part === '.git') {
      return { isIgnored: true, reason: 'Diretório interno do Git (.git/)' };
    }
    if (part === 'node_modules') {
      return { isIgnored: true, reason: 'Dependências de pacotes (node_modules/)' };
    }
    if (part === '.next' || part === '.nuxt' || part === '.output') {
      return { isIgnored: true, reason: `Diretório de build de framework (${part}/)` };
    }
    if (part === 'dist' || part === 'build') {
      return { isIgnored: true, reason: `Diretório de artefatos de compilação (${part}/)` };
    }
    if (part === '.cache' || part === 'coverage') {
      return { isIgnored: true, reason: `Arquivos de cache ou relatório (${part}/)` };
    }
    if (part === '.idea' || part === '.vscode') {
      return { isIgnored: true, reason: `Configurações de editor (${part}/)` };
    }
    if (IGNORED_DIRECTORIES.has(part)) {
      return { isIgnored: true, reason: `Diretório interno ignorado (${part}/)` };
    }
  }

  // 2. Git internal files in root or subdirectories
  const isGitContext = parts.some((p) => p === '.git');
  if (isGitContext) {
    return { isIgnored: true, reason: 'Artefato interno do Git' };
  }

  // Git specific file names (only when associated with git)
  if (
    name === 'COMMIT_EDITMSG' ||
    name === 'FETCH_HEAD' ||
    name === 'ORIG_HEAD' ||
    name === 'packed-refs' ||
    name.endsWith('.pack') ||
    name.endsWith('.idx') ||
    name.endsWith('.rev') ||
    name.endsWith('.sample')
  ) {
    return { isIgnored: true, reason: 'Arquivo de controle de versão do Git' };
  }

  // 3. Junk OS files
  if (IGNORED_SYSTEM_FILES.has(name) || name.startsWith('._')) {
    return { isIgnored: true, reason: 'Arquivo temporário de sistema operacional' };
  }

  return { isIgnored: false };
}

export interface ExtractedFileItem {
  file: File;
  relativePath: string;
}

export interface IgnoredExtractedItem {
  file: File;
  relativePath: string;
  reason: string;
}

export interface FolderExtractionResult {
  validFiles: ExtractedFileItem[];
  ignoredFiles: IgnoredExtractedItem[];
  detectedRootName?: string;
}

/**
 * Normalizes relative path by stripping the root folder name if present
 * E.g. "meu-projeto/public/images/logo.png" -> "public/images/logo.png"
 */
export function normalizeRelativePath(rawPath: string): { relativePath: string; rootName?: string } {
  const clean = rawPath.replace(/^[/\\]+/, '').replace(/\\/g, '/');
  const parts = clean.split('/').filter(Boolean);

  if (parts.length > 1) {
    const rootName = parts[0];
    const relativePath = parts.slice(1).join('/');
    return { relativePath, rootName };
  }

  return { relativePath: clean || parts[0] || '' };
}

/**
 * Process a FileList or File[] (from input[type=file] or input[webkitdirectory])
 */
export function processRawFileList(fileList: FileList | File[]): FolderExtractionResult {
  const rawFiles = Array.from(fileList);
  const validFiles: ExtractedFileItem[] = [];
  const ignoredFiles: IgnoredExtractedItem[] = [];
  let detectedRootName: string | undefined;

  for (const file of rawFiles) {
    const rawPath = (file as any).webkitRelativePath || file.name;
    const { relativePath, rootName } = normalizeRelativePath(rawPath);

    if (rootName && !detectedRootName) {
      detectedRootName = rootName;
    }

    const check = checkIgnoredPath(rawPath, file.name);

    if (check.isIgnored) {
      ignoredFiles.push({
        file,
        relativePath: relativePath || file.name,
        reason: check.reason || 'Arquivo ignorado por padrão',
      });
    } else {
      validFiles.push({
        file,
        relativePath: relativePath || file.name,
      });
    }
  }

  return { validFiles, ignoredFiles, detectedRootName };
}

/**
 * Traverses DataTransfer entries (supports dragged folders and nested structures)
 */
export async function extractFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<FolderExtractionResult> {
  const validFiles: ExtractedFileItem[] = [];
  const ignoredFiles: IgnoredExtractedItem[] = [];
  let detectedRootName: string | undefined;

  const items = dataTransfer.items;
  if (items && items.length > 0 && typeof items[0].webkitGetAsEntry === 'function') {
    const queue: { entry: WebkitEntry; rootPrefix?: string }[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const entry = item.webkitGetAsEntry() as WebkitEntry | null;
        if (entry) {
          queue.push({ entry });
        }
      }
    }

    while (queue.length > 0) {
      const { entry, rootPrefix } = queue.shift()!;
      const cleanPath = entry.fullPath.replace(/^[/\\]+/, '');
      const parts = cleanPath.split('/').filter(Boolean);

      // Determine top-level project name if folder was dropped
      if (!detectedRootName && parts.length > 1) {
        detectedRootName = parts[0];
      } else if (!detectedRootName && entry.isDirectory) {
        detectedRootName = entry.name;
      }

      const check = checkIgnoredPath(entry.fullPath, entry.name);

      if (entry.isFile) {
        try {
          const file = await new Promise<File>((resolve, reject) => {
            entry.file(resolve, reject);
          });

          // Normalize relative path
          const { relativePath, rootName } = normalizeRelativePath(cleanPath);
          if (rootName && !detectedRootName) detectedRootName = rootName;

          if (check.isIgnored) {
            ignoredFiles.push({
              file,
              relativePath: relativePath || entry.name,
              reason: check.reason || 'Diretório ou arquivo interno',
            });
          } else {
            validFiles.push({
              file,
              relativePath: relativePath || entry.name,
            });
          }
        } catch (err) {
          console.warn('Erro ao ler arquivo da pasta:', err);
        }
      } else if (entry.isDirectory) {
        // If directory itself is ignored, we can read its entries to count ignored files accurately
        const reader = entry.createReader();
        try {
          const entries = await readAllDirectoryEntries(reader);
          for (const sub of entries) {
            queue.push({ entry: sub, rootPrefix: rootPrefix || entry.name });
          }
        } catch (err) {
          console.warn('Erro ao ler diretório:', err);
        }
      }
    }

    return { validFiles, ignoredFiles, detectedRootName };
  }

  // Fallback to dataTransfer.files
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return processRawFileList(dataTransfer.files);
  }

  return { validFiles: [], ignoredFiles: [] };
}

async function readAllDirectoryEntries(reader: {
  readEntries: (successCallback: (entries: WebkitEntry[]) => void, errorCallback?: (error: any) => void) => void;
}): Promise<WebkitEntry[]> {
  const entries: WebkitEntry[] = [];

  const readBatch = (): Promise<WebkitEntry[]> => {
    return new Promise((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
  };

  let batch = await readBatch();
  while (batch.length > 0) {
    entries.push(...batch);
    batch = await readBatch();
  }

  return entries;
}
