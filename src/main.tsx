import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initializeAnalyticsIfConsented } from './utils/analytics.ts';

initializeAnalyticsIfConsented();

const root = document.getElementById('root');
if (!root) {
  throw new Error('Elemento raiz do TemperDevWorks não foi encontrado.');
}

createRoot(root).render(<App />);
