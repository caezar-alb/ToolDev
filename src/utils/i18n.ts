/**
 * Utility for detecting browser language, locale and country
 * Defaults cleanly to Brazilian Portuguese (pt-BR).
 */

export interface DetectedLocale {
  language: string; // e.g. 'pt', 'en', 'es'
  countryCode: string; // e.g. 'BR', 'US', 'PT'
  isPortuguese: boolean;
  timeZone: string;
}

export function detectUserLocale(): DetectedLocale {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      language: 'pt',
      countryCode: 'BR',
      isPortuguese: true,
      timeZone: 'America/Sao_Paulo',
    };
  }

  const primaryLang = navigator.language || (navigator.languages && navigator.languages[0]) || 'pt-BR';
  const parts = primaryLang.split('-');
  const language = (parts[0] || 'pt').toLowerCase();
  
  let timeZone = 'America/Sao_Paulo';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    // ignore
  }

  // Derive country code from locale (e.g., pt-BR -> BR) or timezone
  let countryCode = (parts[1] || '').toUpperCase();
  if (!countryCode) {
    if (timeZone.includes('Sao_Paulo') || timeZone.includes('Bahia') || timeZone.includes('Fortaleza') || timeZone.includes('Belem') || timeZone.includes('Manaus') || timeZone.includes('Cuiaba') || timeZone.includes('Noronha')) {
      countryCode = 'BR';
    } else if (timeZone.includes('Lisbon') || timeZone.includes('Madeira') || timeZone.includes('Azores')) {
      countryCode = 'PT';
    } else if (language === 'pt') {
      countryCode = 'BR';
    } else {
      countryCode = 'US';
    }
  }

  const isPortuguese = language === 'pt';

  return {
    language,
    countryCode,
    isPortuguese,
    timeZone,
  };
}
