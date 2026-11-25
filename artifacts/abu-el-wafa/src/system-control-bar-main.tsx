import { createRoot } from 'react-dom/client';
import { SystemControlBarWindow } from '@/components/system-control-bar-window';
import { ErrorBoundary } from '@/components/error-boundary';
import './index.css';

document.documentElement.classList.add('dark');
document.documentElement.style.background = 'transparent';
document.body.style.background = 'transparent';
document.body.style.margin = '0';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <SystemControlBarWindow />
  </ErrorBoundary>,
);
