import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/latin-400.css';
import '@fontsource/ibm-plex-sans-arabic/latin-500.css';
import '@fontsource/ibm-plex-sans-arabic/latin-600.css';
import '@fontsource/noto-naskh-arabic/arabic-600.css';
import '@fontsource/noto-naskh-arabic/latin-600.css';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { applyAppLanguage, normalizeAppLanguage } from '@/lib/app-language';
import { installPdfCanvasBoundsCapture } from '@/lib/pdf-canvas-bounds-capture';

import './index.css';

document.documentElement.classList.add('dark');
installPdfCanvasBoundsCapture();
try {
  const savedSettings = JSON.parse(localStorage.getItem('aew:settings') ?? '{}') as { language?: unknown };
  applyAppLanguage(document.documentElement, normalizeAppLanguage(savedSettings.language));
} catch {
  applyAppLanguage(document.documentElement, 'ar');
}

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
