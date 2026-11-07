export type SupportedFormat = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/avif' | 'image/svg+xml' | 'image/x-icon' | 'image/bmp' | 'image/gif';
export type ExportFormat = 'webp' | 'png' | 'jpeg' | 'avif' | 'svg' | 'ico' | 'bmp' | 'original';
export type NamingCase = 'original' | 'lowercase' | 'kebab-case' | 'snake_case' | 'camelCase';

export type ProjectFramework =
  | 'flutter' | 'nextjs' | 'react-vite' | 'vue-nuxt' | 'angular' | 'svelte' | 'astro'
  | 'html-web' | 'react-native' | 'android' | 'ios' | 'node-backend' | 'python-backend'
  | 'laravel' | 'unity' | 'custom';

export type AssetKind =
  | 'logo' | 'icon' | 'favicon' | 'app-icon' | 'banner' | 'illustration' | 'screenshot'
  | 'background' | 'avatar' | 'product-image' | 'image' | 'font' | 'audio' | 'video'
  | 'document' | 'other';

export type AssetCategory =
  | 'images' | 'icons' | 'fonts' | 'media' | 'code' | 'styles' | 'scripts'
  | 'documents' | 'config' | 'system' | 'other';

export interface ProjectFileItem {
  id: string;
  file: File;
  originalName: string;
  originalExtension: string;
  originalSize: number;
  originalPath: string;
  originalFolder: string;
  category: AssetCategory;
  categoryLabel?: string;
  suggestedPath: string;
  customPath?: string;
  newName: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  assetKind?: AssetKind;
  aiDescription?: string;
  aiConfidence?: 'high' | 'medium' | 'low';
}

export interface IgnoredProjectFileItem {
  id: string;
  file: File;
  name: string;
  originalPath: string;
  folder: string;
  size: number;
  reason: string;
}

export interface DetectedProjectStructure {
  frameworkName: string;
  confidence: 'high' | 'medium' | 'low';
  details: string;
  detectedAssetFolders: string[];
  suggestedFrameworkId?: ProjectFramework;
}

export interface FrameworkDefinition {
  id: ProjectFramework;
  name: string;
  badge: string;
  description: string;
  defaultFolder: string;
  categoryMap: Partial<Record<AssetCategory, string>>;
  generateConfigCode: (files: ProjectFileItem[], projectName: string) => { title: string; filename: string; code: string };
}

export interface ProcessedAsset {
  id: string;
  file: File;
  originalName: string;
  originalExtension: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  previewUrl: string;
  newName: string;
  targetExtension: string;
  targetFormat: ExportFormat;
  targetWidth: number;
  targetHeight: number;
  quality: number;
  processedBlob?: Blob;
  processedSize?: number;
  isProcessing?: boolean;
  error?: string;
  category?: AssetCategory;
  customFolder?: string;
}

export interface RenameConfig {
  baseName: string;
  startNumber: number;
  zeroPadding: number;
  prefix: string;
  suffix: string;
  namingCase: NamingCase;
  replaceSpacesWith: '-' | '_' | '';
  sanitizeSpecialChars: boolean;
  preserveOriginalIfEmpty: boolean;
}

export interface CompressionConfig {
  format: ExportFormat;
  quality: number;
  maxWidth?: number;
  maxHeight?: number;
  maintainAspectRatio: boolean;
  applyBackgroundRemoval?: boolean;
  bgTolerance?: number;
}

export interface ProjectPackageConfig {
  packageName: string;
  framework: ProjectFramework;
  includeReadme: boolean;
  includeCodeSnippets: boolean;
  subFolder: string;
}

export interface DevTask {
  id: string;
  projectId: string;
  title: string;
  completed: boolean;
  status?: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  createdAt: number;
}

export interface DevProject {
  id: string;
  name: string;
  description?: string;
}
