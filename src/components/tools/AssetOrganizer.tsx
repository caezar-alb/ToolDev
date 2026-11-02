import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  FolderTree,
  Download,
  Trash2,
  RefreshCw,
  FolderPlus,
  FileText,
  Code,
  Sparkles,
  Layers,
  FolderArchive,
  ArrowRight,
  Folder,
  FileCode,
  FileImage,
  Type,
  Check,
  Copy,
  Info,
  ShieldCheck,
  Eye,
  Sliders,
  FileVolume2,
  Settings,
  HelpCircle,
  ExternalLink,
} from 'lucide-react';
import {
  ProjectFramework,
  AssetCategory,
  ProjectFileItem,
  IgnoredProjectFileItem,
  DetectedProjectStructure,
} from '../../types/index.ts';
import {
  FRAMEWORKS,
  classifyFile,
  calculateFilePath,
  detectProjectStructure,
  getCategoryMeta,
} from '../../utils/projectStructurer.ts';
import { formatBytes } from '../../utils/fileRenamer.ts';
import {
  extractFilesFromDataTransfer,
  processRawFileList,
} from '../../utils/folderDrop.ts';
import JSZip from 'jszip';

interface AssetOrganizerProps {
  onFilesExported?: (count: number) => void;
  externalFile?: File | null;
}

export const AssetOrganizer: React.FC<AssetOrganizerProps> = ({
  onFilesExported,
  externalFile,
}) => {
  const [selectedFramework, setSelectedFramework] = useState<ProjectFramework>('react-next');
  const [projectName, setProjectName] = useState<string>('meu_projeto');
  const [files, setFiles] = useState<ProjectFileItem[]>([]);
  const [ignoredFiles, setIgnoredFiles] = useState<IgnoredProjectFileItem[]>([]);
  const [detectedStructure, setDetectedStructure] = useState<DetectedProjectStructure | null>(null);

  // Organization mode: By default, strictly PRESERVE original paths!
  const [organizationMode, setOrganizationMode] = useState<'preserve' | 'reorganize'>('preserve');

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'tree' | 'categories' | 'files' | 'ignored' | 'config'>('tree');
  const [copiedConfig, setCopiedConfig] = useState<boolean>(false);

  // Explicit toggles: DO NOT generate unexpected files by default!
  const [includeGeneratedConfigFile, setIncludeGeneratedConfigFile] = useState<boolean>(false);
  const [includeReadmeManifest, setIncludeReadmeManifest] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const currentFramework = FRAMEWORKS.find((f) => f.id === selectedFramework) || FRAMEWORKS[0];

  // Ingest external file (e.g. from Background Remover)
  useEffect(() => {
    if (externalFile) {
      handleProcessFiles([{ file: externalFile, relativePath: externalFile.name }], []);
    }
  }, [externalFile]);

  // Unified file processor preserving relative paths and detecting structure
  const handleProcessFiles = async (
    validItems: { file: File; relativePath: string }[],
    ignoredItems: { file: File; relativePath: string; reason: string }[],
    detectedRoot?: string
  ) => {
    if (detectedRoot && (!projectName || projectName === 'meu_projeto')) {
      setProjectName(detectedRoot);
    }

    // 1. Detect Real Project Structure
    if (validItems.length > 0) {
      try {
        const structure = await detectProjectStructure(validItems);
        setDetectedStructure(structure);
        if (structure.suggestedFrameworkId) {
          setSelectedFramework(structure.suggestedFrameworkId);
        }
      } catch (err) {
        console.warn('Erro na detecção de estrutura:', err);
      }
    }

    // 2. Map Valid Files with REAL path preservation
    const newItems: ProjectFileItem[] = validItems.map((item) => {
      const file = item.file;
      const originalPath = item.relativePath;

      // Extract folder from original path
      const lastSlash = originalPath.lastIndexOf('/');
      const originalFolder = lastSlash !== -1 ? originalPath.substring(0, lastSlash) : 'raiz';

      const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
      const originalExtension = extMatch ? extMatch[1].toLowerCase() : '';
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;

      const category = classifyFile(file, originalPath);
      const suggestedPath = calculateFilePath(file, category, selectedFramework);

      return {
        id: `${originalPath}-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        file,
        originalName: file.name,
        originalExtension,
        originalSize: file.size,
        originalPath,
        originalFolder,
        category,
        suggestedPath,
        newName: file.name,
        previewUrl,
      };
    });

    // 3. Map Ignored Files
    const newIgnored: IgnoredProjectFileItem[] = ignoredItems.map((item) => {
      const lastSlash = item.relativePath.lastIndexOf('/');
      const folder = lastSlash !== -1 ? item.relativePath.substring(0, lastSlash) : 'raiz';
      return {
        id: `ignored-${item.relativePath}-${Math.random().toString(36).substr(2, 6)}`,
        file: item.file,
        name: item.file.name,
        originalPath: item.relativePath,
        folder,
        size: item.file.size,
        reason: item.reason,
      };
    });

    setFiles((prev) => [...prev, ...newItems]);
    setIgnoredFiles((prev) => [...prev, ...newIgnored]);
  };

  // Input change handler for both loose files and whole directories
  const handleInputFilesAdded = (fileList: FileList | File[]) => {
    const { validFiles, ignoredFiles: ignored, detectedRootName } = processRawFileList(fileList);
    handleProcessFiles(validFiles, ignored, detectedRootName);
  };

  // Re-run framework suggested paths whenever framework changes (only affects suggestedPath, preserves originalPath)
  useEffect(() => {
    if (files.length === 0) return;

    setFiles((prev) =>
      prev.map((item) => {
        const path = calculateFilePath(item.file, item.category, selectedFramework, item.newName);
        return {
          ...item,
          suggestedPath: path,
        };
      })
    );
  }, [selectedFramework]);

  // Drag and drop handlers with folder traversal
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    setIsProcessing(true);
    try {
      const { validFiles, ignoredFiles: ignored, detectedRootName } = await extractFilesFromDataTransfer(
        e.dataTransfer
      );
      if (validFiles.length > 0 || ignored.length > 0) {
        await handleProcessFiles(validFiles, ignored, detectedRootName);
      }
    } catch (err) {
      console.error('Erro ao ler arquivos:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Change category of a specific file
  const handleCategoryChange = (id: string, newCategory: AssetCategory) => {
    setFiles((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const suggestedPath = calculateFilePath(item.file, newCategory, selectedFramework, item.newName);
          return {
            ...item,
            category: newCategory,
            suggestedPath,
          };
        }
        return item;
      })
    );
  };

  // Remove file
  const handleRemoveFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  // Calculate strict counts by category
  const categoryCounts: Record<AssetCategory, number> = {
    images: files.filter((f) => f.category === 'images').length,
    icons: files.filter((f) => f.category === 'icons').length,
    fonts: files.filter((f) => f.category === 'fonts').length,
    media: files.filter((f) => f.category === 'media').length,
    code: files.filter((f) => f.category === 'code' || f.category === 'scripts' || f.category === 'styles').length,
    styles: 0,
    scripts: 0,
    documents: files.filter((f) => f.category === 'documents').length,
    config: files.filter((f) => f.category === 'config').length,
    system: files.filter((f) => f.category === 'system').length,
    other: files.filter((f) => f.category === 'other').length,
  };

  // Real folders group (Strict preservation of real project location)
  const realFolderGroups: Record<string, ProjectFileItem[]> = {};
  files.forEach((item) => {
    const folder = item.originalFolder || 'raiz';
    if (!realFolderGroups[folder]) realFolderGroups[folder] = [];
    realFolderGroups[folder].push(item);
  });

  // Virtual category groups (Clearly identified as virtual groupings)
  const allVirtualCategoryGroups: { category: AssetCategory; label: string; items: ProjectFileItem[] }[] = [
    { category: 'images', label: 'Imagens (PNG, JPG, WebP, etc.)', items: files.filter((f) => f.category === 'images') },
    { category: 'icons', label: 'Ícones e Vetores (SVG, ICO)', items: files.filter((f) => f.category === 'icons') },
    { category: 'fonts', label: 'Fontes (WOFF, TTF, OTF)', items: files.filter((f) => f.category === 'fonts') },
    { category: 'media', label: 'Áudio e Vídeo (MP3, MP4, etc.)', items: files.filter((f) => f.category === 'media') },
    { category: 'documents', label: 'Documentos (PDF, MD, TXT, etc.)', items: files.filter((f) => f.category === 'documents') },
    {
      category: 'code',
      label: 'Código-fonte (HTML, CSS, JS, TS, etc.)',
      items: files.filter((f) => f.category === 'code' || f.category === 'scripts' || f.category === 'styles'),
    },
    { category: 'config', label: 'Configuração (JSON, YAML, ENV)', items: files.filter((f) => f.category === 'config') },
    { category: 'other', label: 'Outros Arquivos', items: files.filter((f) => f.category === 'other') },
  ];
  const virtualCategoryGroups = allVirtualCategoryGroups.filter((group) => group.items.length > 0);

  // Framework reorganized folders group (only used when user chooses reorganization mode)
  const reorganizedFolderGroups: Record<string, ProjectFileItem[]> = {};
  files.forEach((item) => {
    const targetPath = item.customPath || item.suggestedPath;
    const lastSlash = targetPath.lastIndexOf('/');
    const folder = lastSlash !== -1 ? targetPath.substring(0, lastSlash) : 'raiz';
    if (!reorganizedFolderGroups[folder]) reorganizedFolderGroups[folder] = [];
    reorganizedFolderGroups[folder].push(item);
  });

  const generatedConfig = currentFramework.generateConfigCode(files, projectName);

  // Generate and Download the structured project ZIP
  const handleDownloadStructuredZip = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);

    try {
      const zip = new JSZip();
      const rootFolder = zip.folder(projectName.trim() || currentFramework.defaultFolder);

      if (!rootFolder) throw new Error('Falha ao instanciar ZIP');

      // Add files respecting the user-selected organization mode
      for (const item of files) {
        const finalPath =
          organizationMode === 'preserve'
            ? item.originalPath
            : item.customPath || item.suggestedPath;
        rootFolder.file(finalPath, item.file);
      }

      // Include generated configuration code ONLY if explicitly requested
      if (includeGeneratedConfigFile) {
        rootFolder.file(generatedConfig.filename, generatedConfig.code);
      }

      // Include README manifest ONLY if explicitly requested
      if (includeReadmeManifest) {
        const totalSize = files.reduce((acc, f) => acc + f.originalSize, 0);
        const readmeContent = `========================================================================
                      TOOLDEV PROJECT & ASSET ORGANIZER
========================================================================
Projeto: ${projectName}
Modo de Exportação: ${organizationMode === 'preserve' ? 'Estrutura Original Preservada' : `Reorganizado para ${currentFramework.name}`}
Arquitetura Detectada: ${detectedStructure?.frameworkName || 'Personalizada'}
Total de Arquivos: ${files.length} (${formatBytes(totalSize)})
Arquivos Internos Ignorados: ${ignoredFiles.length} (.git, dependências, etc.)
Data de Geração: ${new Date().toLocaleString('pt-BR')}

ESTRUTURA DE PASTAS NO ARQUIVO ZIP:
${Object.keys(organizationMode === 'preserve' ? realFolderGroups : reorganizedFolderGroups)
  .sort()
  .map(
    (folder) =>
      `/${folder}/\n` +
      (organizationMode === 'preserve' ? realFolderGroups : reorganizedFolderGroups)[folder]
        .map((f) => `   ├── ${f.newName} (${formatBytes(f.originalSize)}) [${f.category}]`)
        .join('\n')
  )
  .join('\n\n')}

Gerado por ToolDev — processamento 100% local no seu navegador.
`;
        rootFolder.file('README.txt', readmeContent);
      }

      // Generate Blob and trigger download
      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const downloadUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${projectName || currentFramework.defaultFolder}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);

      onFilesExported?.(files.length);
    } catch (err) {
      console.error('Erro na exportação ZIP:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyConfig = () => {
    navigator.clipboard.writeText(generatedConfig.code);
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2000);
  };

  const getCategoryIcon = (category: AssetCategory) => {
    switch (category) {
      case 'images':
        return <FileImage className="h-3.5 w-3.5 text-emerald-400" />;
      case 'icons':
        return <Sparkles className="h-3.5 w-3.5 text-amber-400" />;
      case 'fonts':
        return <Type className="h-3.5 w-3.5 text-neutral-400" />;
      case 'media':
        return <FileVolume2 className="h-3.5 w-3.5 text-neutral-300" />;
      case 'documents':
        return <FileText className="h-3.5 w-3.5 text-neutral-400" />;
      case 'code':
      case 'scripts':
      case 'styles':
        return <Code className="h-3.5 w-3.5 text-neutral-400" />;
      case 'config':
        return <Settings className="h-3.5 w-3.5 text-neutral-400" />;
      default:
        return <FileCode className="h-3.5 w-3.5 text-neutral-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Hidden inputs: One for loose files, one for whole directories */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={(e) => e.target.files && handleInputFilesAdded(e.target.files)}
        className="hidden"
      />
      <input
        ref={folderInputRef}
        type="file"
        // @ts-expect-error webkitdirectory is standard in all modern browsers
        webkitdirectory=""
        directory=""
        multiple
        onChange={(e) => e.target.files && handleInputFilesAdded(e.target.files)}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800/60 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Organizador de Projetos Dev
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
            Varredura e classificação profissional de arquivos com preservação de caminhos originais e exclusão de pastas internas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {files.length > 0 && (
            <button
              onClick={() => {
                setFiles([]);
                setIgnoredFiles([]);
                setDetectedStructure(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors border border-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Limpar Projeto</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Dropzone / File Area */}
      {files.length === 0 ? (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
            dragActive
              ? 'border-emerald-500 bg-emerald-500/5'
              : 'border-neutral-800/80 bg-neutral-900/30 hover:border-neutral-700 hover:bg-neutral-900/50'
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800 text-emerald-400 mb-3 border border-neutral-700/60">
            <FolderTree className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-white">
            Arraste sua pasta de projeto ou arquivos aqui
          </h3>
          <p className="mt-1 text-xs text-neutral-400 max-w-md">
            O ToolDev identifica a estrutura real, preserva os caminhos exatos de cada arquivo, classifica por função provável e ignora automaticamente artefatos internos (.git, node_modules, etc.).
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Selecionar Pasta do Projeto</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
            >
              <UploadCloud className="h-4 w-4" />
              <span>Selecionar Arquivos</span>
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[11px] text-neutral-400">
            <span className="flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Sem upload externo (100% local no navegador)
            </span>
            <span>•</span>
            <span>Exclusão automática de .git e caches</span>
            <span>•</span>
            <span>Preservação de caminhos originais</span>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Detected Project Structure & Stats Banner */}
          <div className="p-4 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <FolderTree className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      Estrutura: {detectedStructure?.frameworkName || 'Projeto Web'}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                      {detectedStructure?.confidence === 'high' ? 'Identificação Confiável' : 'Analisado'}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    {detectedStructure?.details || 'Estrutura analisada a partir dos arquivos presentes.'}
                  </p>
                </div>
              </div>

              {/* Ignored files indicator */}
              <div className="flex items-center gap-2">
                {ignoredFiles.length > 0 && (
                  <button
                    onClick={() => setActiveTab('ignored')}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 rounded-lg transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                    <span>{ignoredFiles.length} arquivos internos ignorados (.git / build)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Detected Assets Folders */}
            {detectedStructure && detectedStructure.detectedAssetFolders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1 border-t border-neutral-800/80 text-neutral-400">
                <span className="text-neutral-300 font-medium">Pastas de assets encontradas no projeto:</span>
                {detectedStructure.detectedAssetFolders.map((dir) => (
                  <span
                    key={dir}
                    className="px-2 py-0.5 rounded bg-neutral-950 font-mono text-emerald-400 text-[10px] border border-neutral-800"
                  >
                    {dir}/
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Category Summary Cards (Section 2 & 5: Exact Counts by Probable Function) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Imagens</span>
                <FileImage className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.images}</div>
              <div className="text-[10px] text-neutral-500">PNG, JPG, WebP</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Ícones / Vetores</span>
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.icons}</div>
              <div className="text-[10px] text-neutral-500">SVG, ICO, Logos</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Código-fonte</span>
                <Code className="h-3.5 w-3.5 text-neutral-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.code}</div>
              <div className="text-[10px] text-neutral-500">HTML, CSS, JS, TS</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Documentos</span>
                <FileText className="h-3.5 w-3.5 text-neutral-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.documents}</div>
              <div className="text-[10px] text-neutral-500">MD, PDF, TXT</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Fontes</span>
                <Type className="h-3.5 w-3.5 text-neutral-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.fonts}</div>
              <div className="text-[10px] text-neutral-500">WOFF, TTF, OTF</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Configuração</span>
                <Settings className="h-3.5 w-3.5 text-neutral-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.config}</div>
              <div className="text-[10px] text-neutral-500">JSON, YAML, ENV</div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900/40 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Outros</span>
                <FileCode className="h-3.5 w-3.5 text-neutral-400" />
              </div>
              <div className="text-base font-bold text-white mt-1 font-mono">{categoryCounts.other}</div>
              <div className="text-[10px] text-neutral-500">Não classificados</div>
            </div>
          </div>

          {/* Mode Selector: Preserve Original Paths VS Reorganize for Framework */}
          <div className="p-4 rounded-xl bg-neutral-900/40 border border-neutral-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="text-xs font-semibold text-white block">
                  Modo de Tratamento de Caminhos
                </label>
                <p className="text-[11px] text-neutral-400">
                  {organizationMode === 'preserve'
                    ? 'Caminhos originais mantidos: cada arquivo fica exatamente em sua pasta real (ex: public/images/, src/scripts/).'
                    : 'Reorganização para framework: caminhos sugeridos pelo padrão selecionado.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 p-1 rounded-lg bg-neutral-950 border border-neutral-800 text-xs">
                <button
                  onClick={() => setOrganizationMode('preserve')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    organizationMode === 'preserve'
                      ? 'bg-emerald-600 text-white font-medium shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Preservar Caminhos Originais
                </button>
                <button
                  onClick={() => setOrganizationMode('reorganize')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    organizationMode === 'reorganize'
                      ? 'bg-emerald-600 text-white font-medium shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Reorganizar para Framework
                </button>
              </div>
            </div>

            {/* Framework selector only relevant if reorganizing or inspecting config snippet */}
            {organizationMode === 'reorganize' && (
              <div className="pt-2 border-t border-neutral-800/80">
                <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                  Selecione o framework de destino:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {FRAMEWORKS.map((fw) => {
                    const isSelected = selectedFramework === fw.id;
                    return (
                      <button
                        key={fw.id}
                        onClick={() => setSelectedFramework(fw.id)}
                        className={`flex items-center justify-between p-2 rounded-lg border text-left text-xs ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/10 text-white font-semibold'
                            : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:border-neutral-700 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{fw.name}</span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Options Bar: Project Name & Controlled ZIP Export Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-neutral-900/60 border border-neutral-800">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">
                Nome da Pasta Raiz no ZIP
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="meu_projeto"
                className="w-full px-3 py-1.5 text-xs bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeGeneratedConfigFile}
                  onChange={(e) => setIncludeGeneratedConfigFile(e.target.checked)}
                  className="rounded border-neutral-800 bg-neutral-950 text-emerald-500 focus:ring-0"
                />
                <span>Incluir snippet <code className="text-emerald-400 font-mono text-[11px]">{generatedConfig.filename}</code></span>
              </label>
              <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeReadmeManifest}
                  onChange={(e) => setIncludeReadmeManifest(e.target.checked)}
                  className="rounded border-neutral-800 bg-neutral-950 text-emerald-500 focus:ring-0"
                />
                <span>Incluir manifesto README.txt</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => folderInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
                title="Adicionar mais pastas"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Adicionar Pasta</span>
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors"
                title="Adicionar mais arquivos"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>Adicionar Arquivos</span>
              </button>
              <button
                onClick={handleDownloadStructuredZip}
                disabled={isProcessing}
                className="flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors"
              >
                {isProcessing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Baixar ZIP ({files.length})</span>
              </button>
            </div>
          </div>

          {/* Tabbed View: Real Tree | Virtual Categories | Detailed Table | Ignored Files | Config Snippet */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/30 overflow-hidden">
            {/* Tab Navigation */}
            <div className="flex flex-wrap items-center justify-between border-b border-neutral-800 px-4 py-2.5 bg-neutral-950/60 gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => setActiveTab('tree')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    activeTab === 'tree' ? 'bg-neutral-800 text-white font-semibold' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <FolderTree className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Estrutura de Pastas ({files.length})</span>
                </button>
                <button
                  onClick={() => setActiveTab('categories')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    activeTab === 'categories' ? 'bg-neutral-800 text-white font-semibold' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 text-neutral-400" />
                  <span>Categorias Virtuais ({virtualCategoryGroups.length})</span>
                </button>
                <button
                  onClick={() => setActiveTab('files')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    activeTab === 'files' ? 'bg-neutral-800 text-white font-semibold' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5 text-amber-400" />
                  <span>Lista Detalhada ({files.length})</span>
                </button>
                {ignoredFiles.length > 0 && (
                  <button
                    onClick={() => setActiveTab('ignored')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      activeTab === 'ignored' ? 'bg-amber-500/20 text-amber-300 font-semibold' : 'text-neutral-400 hover:text-amber-300'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                    <span>Ignorados ({ignoredFiles.length})</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveTab('config')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    activeTab === 'config' ? 'bg-neutral-800 text-white font-semibold' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <FileCode className="h-3.5 w-3.5 text-neutral-400" />
                  <span>Snippet ({generatedConfig.filename})</span>
                </button>
              </div>

              {activeTab === 'config' && (
                <button
                  onClick={handleCopyConfig}
                  className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 rounded-md transition-colors"
                >
                  {copiedConfig ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar Código</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* TAB 1: Real Project Tree */}
            {activeTab === 'tree' && (
              <div className="p-6 font-mono text-xs text-neutral-300 space-y-4">
                <div className="p-3 bg-neutral-950 rounded-lg border border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Folder className="h-4 w-4 text-emerald-400" />
                    <span className="font-bold text-white">{projectName || currentFramework.defaultFolder}/</span>
                    <span className="text-[11px] text-neutral-400 font-sans">
                      ({organizationMode === 'preserve' ? 'Pastas reais do projeto' : `Organizado para ${currentFramework.name}`})
                    </span>
                  </div>
                  <span className="text-xs text-neutral-400 font-sans">
                    Total: <strong className="text-white font-mono">{files.length} arquivos</strong>
                  </span>
                </div>

                <div className="space-y-4 pl-3 sm:pl-4 border-l-2 border-neutral-800">
                  {Object.keys(organizationMode === 'preserve' ? realFolderGroups : reorganizedFolderGroups)
                    .sort()
                    .map((folder) => {
                      const groupFiles = (organizationMode === 'preserve' ? realFolderGroups : reorganizedFolderGroups)[
                        folder
                      ];
                      return (
                        <div key={folder} className="space-y-2">
                          <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                            <Folder className="h-4 w-4" />
                            <span>{folder}/</span>
                            <span className="text-[11px] text-neutral-500 font-normal">
                              ({groupFiles.length} {groupFiles.length === 1 ? 'arquivo' : 'arquivos'})
                            </span>
                          </div>

                          <div className="pl-5 space-y-1.5 text-neutral-300">
                            {groupFiles.map((file) => {
                              const meta = getCategoryMeta(file.category);
                              return (
                                <div
                                  key={file.id}
                                  className="flex items-center justify-between py-1.5 px-3 rounded bg-neutral-950/40 border border-neutral-800/50 hover:border-neutral-700"
                                >
                                  <div className="flex items-center gap-2.5 truncate">
                                    {getCategoryIcon(file.category)}
                                    <span className="text-neutral-200">{file.newName}</span>
                                    <span
                                      className={`text-[9px] px-1.5 py-0.5 rounded border font-sans font-medium ${meta.badgeColor}`}
                                    >
                                      {meta.label}
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-neutral-500 tabular-nums font-mono shrink-0 ml-2">
                                    {formatBytes(file.originalSize)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* TAB 2: Virtual Categories View (Clearly Labeled as Virtual) */}
            {activeTab === 'categories' && (
              <div className="p-6 space-y-5">
                <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0 text-neutral-400" />
                  <span>
                    <strong>Agrupamento Virtual:</strong> Os arquivos estão separados por tipo funcional para facilitar a inspeção. Os caminhos reais de cada arquivo são preservados individualmente.
                  </span>
                </div>

                <div className="space-y-4">
                  {virtualCategoryGroups.map((group) => (
                    <div key={group.category} className="rounded-lg border border-neutral-800 bg-neutral-950/40 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <div className="flex items-center gap-2">
                          {getCategoryIcon(group.category)}
                          <span>{group.label}</span>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                          {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>

                      <div className="space-y-1 pl-4 pt-1">
                        {group.items.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded hover:bg-neutral-900/60 font-mono text-neutral-300"
                          >
                            <span className="truncate max-w-md">{file.originalPath}</span>
                            <span className="text-[11px] text-neutral-500 shrink-0 ml-2">
                              {formatBytes(file.originalSize)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: Detailed File Table */}
            {activeTab === 'files' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-neutral-800 bg-neutral-950/60 text-neutral-400">
                    <tr>
                      <th className="py-2.5 px-4 w-10 text-center">#</th>
                      <th className="py-2.5 px-4">Nome do Arquivo</th>
                      <th className="py-2.5 px-4">Caminho Real no Projeto</th>
                      <th className="py-2.5 px-4">Classificação</th>
                      <th className="py-2.5 px-4 text-right">Tamanho</th>
                      <th className="py-2.5 px-4 w-10 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60 font-sans">
                    {files.map((file, idx) => (
                      <tr key={file.id} className="hover:bg-neutral-900/50 transition-colors">
                        <td className="py-2.5 px-4 text-center font-mono text-neutral-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2 font-mono text-neutral-200">
                            {getCategoryIcon(file.category)}
                            <span className="truncate max-w-xs">{file.originalName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-emerald-400 text-xs">
                          {file.originalPath}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={file.category}
                            onChange={(e) =>
                              handleCategoryChange(file.id, e.target.value as AssetCategory)
                            }
                            className="px-2 py-1 text-xs bg-neutral-950 border border-neutral-800 rounded text-neutral-300 focus:outline-none focus:border-emerald-500"
                          >
                            <option value="images">Imagens</option>
                            <option value="icons">Ícones e Vetores</option>
                            <option value="fonts">Fontes</option>
                            <option value="media">Áudio e Vídeo</option>
                            <option value="code">Código-fonte</option>
                            <option value="documents">Documentos</option>
                            <option value="config">Configuração</option>
                            <option value="other">Outros</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-neutral-400 tabular-nums">
                          {formatBytes(file.originalSize)}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <button
                            onClick={() => handleRemoveFile(file.id)}
                            className="p-1 text-neutral-500 hover:text-rose-400 transition-colors"
                            title="Remover arquivo"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 4: Ignored Files (Section 3: Advance view of excluded tool artifacts) */}
            {activeTab === 'ignored' && (
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Estes arquivos foram excluídos automaticamente da lista de assets para não poluir o projeto nem expor estado interno de ferramentas de versão ou compilação.
                    </span>
                  </div>
                  <span className="font-mono font-bold text-amber-400 shrink-0">
                    {ignoredFiles.length} arquivos ignorados
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-neutral-800 bg-neutral-950">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-neutral-800 text-neutral-400 bg-neutral-900/60">
                      <tr>
                        <th className="py-2.5 px-4">Caminho do Arquivo Ignorado</th>
                        <th className="py-2.5 px-4">Motivo da Exclusão</th>
                        <th className="py-2.5 px-4 text-right">Tamanho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/60 font-mono text-neutral-300">
                      {ignoredFiles.map((item) => (
                        <tr key={item.id} className="hover:bg-neutral-900/40">
                          <td className="py-2 px-4 text-neutral-300">{item.originalPath}</td>
                          <td className="py-2 px-4 font-sans text-amber-400/90 text-[11px]">
                            {item.reason}
                          </td>
                          <td className="py-2 px-4 text-right text-neutral-500">
                            {formatBytes(item.size)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 5: Framework Configuration Snippet */}
            {activeTab === 'config' && (
              <div className="p-6 bg-neutral-950 font-mono text-xs text-neutral-300 space-y-4">
                <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-lg text-neutral-300">
                  <span className="text-emerald-400 font-semibold">// Snippet de Configuração:</span>{' '}
                  Você pode copiar este trecho para o seu projeto{' '}
                  <strong className="text-white">{currentFramework.name}</strong>. Se quiser incluí-lo automaticamente dentro do ZIP, marque a opção &quot;Incluir snippet {generatedConfig.filename}&quot; no topo.
                </div>
                <pre className="p-4 bg-neutral-900 rounded-lg border border-neutral-800 overflow-x-auto leading-relaxed max-h-96">
                  {generatedConfig.code}
                </pre>
              </div>
            )}
          </div>

          {/* Bottom Export Card */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 rounded-xl bg-neutral-900/90 border border-neutral-800 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <FolderArchive className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">
                  Pronto para exportar {files.length} arquivos
                </h4>
                <p className="text-xs text-neutral-400">
                  Modo: <span className="text-emerald-400 font-semibold">{organizationMode === 'preserve' ? 'Caminhos Originais Preservados' : currentFramework.name}</span> · Arquivo: <span className="font-mono text-neutral-300">{projectName}.zip</span>
                </p>
              </div>
            </div>

            <button
              onClick={handleDownloadStructuredZip}
              disabled={isProcessing}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-md transition-all disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Compactando arquivos...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Baixar ZIP ({files.length} Arquivos)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
