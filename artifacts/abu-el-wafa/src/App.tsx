import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CalculatorProvider } from '@/components/calculator';
import { SettingsProvider } from '@/lib/settings';
import { RemoteProvider } from '@/lib/remote';
import NotFound from '@/pages/not-found';
import Library from '@/pages/library';
import Workspace from '@/pages/workspace';
import SettingsCenterPage from '@/pages/settings-center';
import { StartupSplash } from '@/components/startup-splash';

const DevUiPreviewPage = import.meta.env.DEV
  ? lazy(() => import('./ui-preview/preview-page'))
  : null;

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Library} />
        <Route path="/document/:id" component={Workspace} />
        <Route path="/settings" component={SettingsCenterPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedApplication() {
  const [location] = useLocation();

  // Keep the design prototype outside production app providers so it cannot
  // touch user settings, calculator state, or production data services.
  if (import.meta.env.DEV && location === '/__ui-preview' && DevUiPreviewPage) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#101c2a]" />}>
        <DevUiPreviewPage />
      </Suspense>
    );
  }

  return (
    <SettingsProvider>
      <TooltipProvider delayDuration={350}>
        <RemoteProvider>
          <CalculatorProvider>
            <Router />
          </CalculatorProvider>
        </RemoteProvider>
        <Toaster />
        <StartupSplash />
      </TooltipProvider>
    </SettingsProvider>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <RoutedApplication />
    </WouterRouter>
  );
}

export default App;
