import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from '@/components/error-boundary';
import { ScientificBrowserToolbar } from '@/components/scientific-browser-toolbar';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <ScientificBrowserToolbar />
  </ErrorBoundary>,
);
