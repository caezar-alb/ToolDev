import JSZip from 'jszip';
import { ProcessedAsset, ProjectPackageConfig } from '../types/index.ts';
import { formatBytes } from './fileRenamer.ts';

/**
 * Generate code snippets for developers to use immediately in their projects
 */
export function generateCodeSnippets(assets: ProcessedAsset[], subFolder: string): string {
  const cleanFolder = subFolder ? (subFolder.endsWith('/') ? subFolder : `${subFolder}/`) : '';

  const reactSnippets = assets
    .map((a) => {
      const varName = a.newName
        .replace(/\.[^/.]+$/, '')
        .replace(/[^a-zA-Z0-9]/g, '_');
      return `// React / Vite\nimport ${varName}Img from '@/${cleanFolder}${a.newName}';\n<img src={${varName}Img} alt="${a.newName}" width={${a.targetWidth}} height={${a.targetHeight}} loading="lazy" />`;
    })
    .join('\n\n');

  const nextJsSnippets = assets
    .map((a) => {
      return `<Image src="/${cleanFolder}${a.newName}" alt="${a.newName}" width={${a.targetWidth}} height={${a.targetHeight}} priority={false} />`;
    })
    .join('\n');

  const htmlPictureSnippets = assets
    .map((a) => {
      const nameWithoutExt = a.newName.substring(0, a.newName.lastIndexOf('.')) || a.newName;
      return `<picture>
  <source srcset="/${cleanFolder}${a.newName}" type="image/${a.targetFormat === 'original' ? 'webp' : a.targetFormat}">
  <img src="/${cleanFolder}${a.newName}" alt="${nameWithoutExt}" width="${a.targetWidth}" height="${a.targetHeight}" loading="lazy">
</picture>`;
    })
    .join('\n\n');

  const cssSnippets = assets
    .map((a) => {
      const className = a.newName
        .replace(/\.[^/.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      return `.asset-${className} {\n  background-image: url('/${cleanFolder}${a.newName}');\n  background-size: cover;\n  background-position: center;\n}`;
    })
    .join('\n\n');

  const tsUnion = `export type ProjectAsset = \n  | ${assets.map((a) => `'${a.newName}'`).join('\n  | ')};\n`;

  return `# TemperDevWorks — Snippets de Código Gerados
Gerado automaticamente pelo TemperDevWorks Asset Organizer.

## 1. React / Vite (Importação de Assets)
\`\`\`tsx
${reactSnippets}
\`\`\`

## 2. Next.js (<Image /> Component)
\`\`\`tsx
import Image from 'next/image';

${nextJsSnippets}
\`\`\`

## 3. HTML5 (<picture> com WebP/Moderno)
\`\`\`html
${htmlPictureSnippets}
\`\`\`

## 4. CSS (Background Classes)
\`\`\`css
${cssSnippets}
\`\`\`

## 5. TypeScript Union Types
\`\`\`typescript
${tsUnion}
\`\`\`
`;
}

/**
 * Generate README.txt manifest
 */
export function generateReadme(
  assets: ProcessedAsset[],
  config: ProjectPackageConfig
): string {
  const totalOriginalSize = assets.reduce((sum, a) => sum + a.originalSize, 0);
  const totalProcessedSize = assets.reduce(
    (sum, a) => sum + (a.processedSize || a.originalSize),
    0
  );
  const totalSaved = Math.max(0, totalOriginalSize - totalProcessedSize);
  const percentSaved =
    totalOriginalSize > 0
      ? ((totalSaved / totalOriginalSize) * 100).toFixed(1)
      : '0.0';

  const dateStr = new Date().toLocaleString('pt-BR', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  const filesList = assets
    .map((a, idx) => {
      const savedBytes = Math.max(0, a.originalSize - (a.processedSize || a.originalSize));
      const savedPct = a.originalSize > 0 ? ((savedBytes / a.originalSize) * 100).toFixed(1) : '0';
      return `[${idx + 1}] ${a.newName}
    Arquivo original : ${a.originalName} (${formatBytes(a.originalSize)})
    Dimensões        : ${a.targetWidth}x${a.targetHeight} px (orig: ${a.originalWidth}x${a.originalHeight})
    Formato final    : ${a.targetExtension.toUpperCase()}
    Tamanho final    : ${formatBytes(a.processedSize || a.originalSize)}
    Economia         : ${savedPct}% (${formatBytes(savedBytes)} poupados)`;
    })
    .join('\n\n');

  return `========================================================================
                      TEMPERDEVWORKS ASSET ORGANIZER
                 Pacote de Recursos para Projeto
========================================================================

Projeto: ${config.packageName}
Data de Geração: ${dateStr}
Total de Arquivos: ${assets.length}

RESUMO DE PROCESSAMENTO:
- Tamanho original total: ${formatBytes(totalOriginalSize)}
- Tamanho processado total: ${formatBytes(totalProcessedSize)}
- Economia obtida: ${percentSaved}% (${formatBytes(totalSaved)} economizados)
- Processamento: 100% Client-Side no Navegador (Privacidade Garantida)

ESTRUTURA DE PASTAS NO PACOTE:
${config.packageName}/
└── ${config.subFolder || 'assets'}/
${assets.map((a) => `    ├── ${a.newName}`).join('\n')}
    ├── README.txt
    └── SNIPPETS.md

LISTA DETALHADA DE ARQUIVOS:
------------------------------------------------------------------------
${filesList}

------------------------------------------------------------------------
Gerado por TemperDevWorks — suas ferramentas de desenvolvimento, em um só lugar.
`;
}

/**
 * Generate and trigger download of the ZIP file
 */
export async function downloadAssetsZip(
  assets: ProcessedAsset[],
  config: ProjectPackageConfig
): Promise<void> {
  const zip = new JSZip();
  const rootFolderName = config.packageName.trim() || 'meu-projeto-assets';
  const root = zip.folder(rootFolderName);

  if (!root) {
    throw new Error('Falha ao criar pasta raiz no arquivo ZIP');
  }

  // Create subfolder
  const subPath = config.subFolder.trim().replace(/^\/+|\/+$/g, '');
  const assetsFolder = subPath ? root.folder(subPath) : root;

  if (!assetsFolder) {
    throw new Error('Falha ao criar subpasta no arquivo ZIP');
  }

  // Add all processed assets to the target folder
  assets.forEach((asset) => {
    const blobToInclude = asset.processedBlob || asset.file;
    assetsFolder.file(asset.newName, blobToInclude);
  });

  // Include README.txt
  if (config.includeReadme) {
    const readmeContent = generateReadme(assets, config);
    root.file('README.txt', readmeContent);
  }

  // Include Code Snippets
  if (config.includeCodeSnippets) {
    const snippetsContent = generateCodeSnippets(assets, config.subFolder);
    root.file('SNIPPETS.md', snippetsContent);
  }

  // Generate blob
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  // Trigger client download
  const downloadUrl = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `${rootFolderName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 3000);
}
