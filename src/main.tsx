import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore SW registration errors in restricted preview iframes
      },
    });
  } catch {
    // Ignore unsupported SW environments
  }
}

createRoot(document.getElementById('root')!).render(<App />);
