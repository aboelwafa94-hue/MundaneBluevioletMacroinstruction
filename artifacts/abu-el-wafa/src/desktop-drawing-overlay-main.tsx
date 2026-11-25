import { createRoot } from 'react-dom/client';
import { SettingsProvider } from '@/lib/settings';
import { ErrorBoundary } from '@/components/error-boundary';
import { DesktopDrawingOverlayWindow } from '@/components/desktop-drawing-overlay-window';
import './index.css';

document.documentElement.classList.add('dark');
document.documentElement.style.background = 'transparent';
document.body.style.background = 'transparent';
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <SettingsProvider>
      <DesktopDrawingOverlayWindow />
    </SettingsProvider>
  </ErrorBoundary>,
);
