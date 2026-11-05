import { type ReactNode } from 'react';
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
import WhiteboardRoute from '@/pages/whiteboard';
import SettingsCenterPage from '@/pages/settings-center';
import { StartupSplash } from '@/components/startup-splash';

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Library} />
        <Route path="/board/:id" component={WhiteboardRoute} />
        <Route path="/document/:id" component={Workspace} />
        <Route path="/settings" component={SettingsCenterPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <SettingsProvider>
      <TooltipProvider delayDuration={350}>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <RemoteProvider>
            <CalculatorProvider>
              <Router />
            </CalculatorProvider>
          </RemoteProvider>
        </WouterRouter>
        <Toaster />
        <StartupSplash />
      </TooltipProvider>
    </SettingsProvider>
  );
}

export default App;
