import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Defensive shield against browser extension injection errors
if (typeof window !== 'undefined') {
  const isExtensionError = (err: unknown, file?: string) => {
    const str =
      String(file || '') +
      ' ' +
      (err instanceof Error ? err.stack || err.message : String(err || ''));
    return (
      str.includes('chrome-extension://') ||
      str.includes('moz-extension://') ||
      str.includes('Cannot set property fetch')
    );
  };

  window.addEventListener(
    'error',
    (e) => {
      if (isExtensionError(e.error, e.filename)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    'unhandledrejection',
    (e) => {
      if (isExtensionError(e.reason)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(<App />);
