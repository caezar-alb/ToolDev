const GA_MEASUREMENT_ID = 'G-FTYHY2KQ8B';
const CONSENT_STORAGE_KEY = 'temperdevworks_analytics_consent';

type AnalyticsEventParams = Record<string, string | number | boolean>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export type AnalyticsConsent = 'granted' | 'denied' | null;

export function getAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

export function initializeAnalytics(): void {
  if (typeof window === 'undefined' || getAnalyticsConsent() !== 'granted') return;
  if (document.getElementById('temper-ga4-tag')) {
    window.gtag?.('consent', 'update', { analytics_storage: 'granted' });
    // Re-send the current page view when a previously withdrawn consent is restored.
    window.gtag?.('event', 'page_view', {
      page_title: document.title,
      page_location: window.location.origin + window.location.pathname,
      page_path: window.location.pathname,
    });
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function (...args: unknown[]) {
    window.dataLayer?.push(args);
  };

  // Consent is granted only after the visitor chooses to allow analytics.
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  window.gtag('consent', 'update', { analytics_storage: 'granted' });
  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });

  const script = document.createElement('script');
  script.id = 'temper-ga4-tag';
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
}

export function initializeAnalyticsIfConsented(): void {
  if (getAnalyticsConsent() === 'granted') initializeAnalytics();
}

export function updateAnalyticsConsent(granted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, granted ? 'granted' : 'denied');
  } catch {
    // Analytics remains disabled when the browser blocks local storage.
    return;
  }

  if (granted) {
    initializeAnalytics();
  } else {
    window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
    // Remove only Google Analytics measurement cookies when consent is withdrawn.
    const analyticsCookies = document.cookie
      .split(';')
      .map((cookie) => cookie.trim().split('=')[0])
      .filter((name) => name === '_ga' || name.startsWith('_ga_'));
    for (const name of analyticsCookies) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      if (window.location.hostname.endsWith('temperdevworks.com')) {
        document.cookie = `${name}=; Max-Age=0; path=/; domain=.temperdevworks.com; SameSite=Lax`;
      }
    }
  }
}

export function trackAnalyticsEvent(
  eventName: string,
  params: AnalyticsEventParams = {},
): void {
  if (typeof window === 'undefined' || getAnalyticsConsent() !== 'granted' || !window.gtag) return;
  window.gtag('event', eventName, params);
}

export function trackToolEvent(
  eventName: 'tool_open' | 'tool_use' | 'tool_success' | 'tool_error',
  toolId: string,
  toolName: string,
  action?: string,
  extra: AnalyticsEventParams = {},
): void {
  trackAnalyticsEvent(eventName, {
    tool_id: toolId,
    tool_name: toolName,
    ...(action ? { tool_action: action } : {}),
    ...extra,
  });
}
