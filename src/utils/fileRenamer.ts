import { RenameConfig } from '../types/index.ts';

/**
 * Remove accents and diacritics
 */
export function removeDiacritics(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Sanitize filename strings (removes quotes, parens, brackets, illegal chars)
 */
export function sanitizeFilename(name: string): string {
  let cleaned = removeDiacritics(name);
  // Replace illegal filename characters and symbols
  cleaned = cleaned.replace(/[^\w\s\-_.]/g, '');
  return cleaned.trim();
}

/**
 * Apply case conversions
 */
export function applyCase(str: string, namingCase: RenameConfig['namingCase']): string {
  if (namingCase === 'original') return str;

  // Split into words by spaces, hyphens, underscores, or camelCase transitions
  const words = str
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_\-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return str;

  switch (namingCase) {
    case 'lowercase':
      return str.toLowerCase();
    case 'kebab-case':
      return words.map(w => w.toLowerCase()).join('-');
    case 'snake_case':
      return words.map(w => w.toLowerCase()).join('_');
    case 'camelCase':
      return words
        .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
        .join('');
    default:
      return str;
  }
}

/**
 * Compute new file names for a batch of assets, preventing collisions
 */
export function computeBatchFileNames(
  originalNames: { id: string; name: string; extension: string }[],
  config: RenameConfig,
  targetExtensionMap?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  const usedNamesCount: Record<string, number> = {};

  originalNames.forEach((item, index) => {
    let base = config.baseName.trim();
    
    // If user provided a base name (e.g. "produto", "banner")
    if (base) {
      if (config.sanitizeSpecialChars) {
        base = sanitizeFilename(base);
      }

      // Add zero-padded counter
      const currentNum = config.startNumber + index;
      const paddedNum = String(currentNum).padStart(config.zeroPadding, '0');
      
      // Combine base with number if padding is requested or multiple files
      base = `${base}-${paddedNum}`;
    } else {
      // Use original name without extension
      const originalWithoutExt = item.name.substring(0, item.name.lastIndexOf('.')) || item.name;
      base = config.sanitizeSpecialChars ? sanitizeFilename(originalWithoutExt) : originalWithoutExt;
    }

    // Apply prefix and suffix
    if (config.prefix) {
      base = `${config.prefix}${base}`;
    }
    if (config.suffix) {
      base = `${base}${config.suffix}`;
    }

    // Replace spaces
    if (config.replaceSpacesWith !== '') {
      base = base.replace(/\s+/g, config.replaceSpacesWith);
    }

    // Apply case formatting
    base = applyCase(base, config.namingCase);

    // Extension: check if format changed
    const ext = targetExtensionMap?.[item.id] || item.extension || 'png';
    const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext;

    // Detect and resolve collisions
    let finalBase = base;
    const fullCandidate = `${finalBase}.${cleanExt}`;
    if (usedNamesCount[fullCandidate]) {
      usedNamesCount[fullCandidate] += 1;
      finalBase = `${finalBase}-${usedNamesCount[fullCandidate]}`;
    } else {
      usedNamesCount[fullCandidate] = 1;
    }

    result[item.id] = `${finalBase}.${cleanExt}`;
  });

  return result;
}

/**
 * Format bytes to readable size
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}
