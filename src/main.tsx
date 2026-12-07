import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './themes.css';
import { applyCachedTheme } from './lib/themes';

// Seçili temayı ilk karede uygula (IndexedDB yüklenene kadar yanıp sönmeyi önler)
applyCachedTheme();

// Google Maps Platform Tier-1 Quota & Auth Listener (Demo Key Defense)
(window as any).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origError = console.error;
console.error = (...args: unknown[]) => {
  origError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(<App />);
