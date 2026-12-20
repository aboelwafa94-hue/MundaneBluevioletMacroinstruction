import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CalculatorProvider } from '@/components/calculator';
import { SettingsProvider } from '@/lib/settings';
import { RemoteProvider } from '@/lib/remote';
import { WorkspaceSnapshotSessionProvider, useWorkspaceSnapshotSession } from '@/lib/workspace-snapshot-session';
import NotFound from '@/pages/not-found';
import Library from '@/pages/library';
import ScientificLibrary from '@/pages/scientific-library';
import ScientificModels from '@/pages/scientific-models';
import CircuitSimulator from '@/pages/circuit-simulator';
import AstronomySimulator from '@/pages/astronomy-simulator';
import ScientificFormulaLibrary from '@/pages/scientific-formula-library';
import Workspace from '@/pages/workspace';
import SettingsCenterPage from '@/pages/settings-center';
import LocalSyncPage from '@/pages/local-sync';
import PenDebugPage from '@/pages/pen-debug';
import { AutoBackupRunner } from '@/components/auto-backup-runner';
import { NumericEntryKeypad } from '@/components/numeric-entry-keypad';
import { StartupSplash } from '@/components/startup-splash';
import { StartupAdviceNotice } from '@/components/advice-startup-notice';
import { queueIncomingPdfUris } from '@/lib/external-pdf-open';
import { EXTERNAL_PDF_WINDOW_LABEL, isExternalPdfTaskWindow } from '@/lib/external-pdf-session';
import { isWindowsDesktopRuntime, readSystemControlBarSettings } from '@/lib/system-control-bar';
import {
  ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, readAndroidKeepScreenOnPreference,
  syncAndroidKeepScreenOnPreference,
} from '@/lib/android-keep-screen-on';
import { isAndroidTauriRuntime } from '@/lib/pdf-runtime-diagnostics';

const AdviceLibraryPage = lazy(() => import('@/pages/advice-library'));
let openingExternalPdfTask: Promise<void> | null = null;

async function showExternalPdfTask() {
  if (openingExternalPdfTask) return openingExternalPdfTask;
  const opening = (async () => {
    const existing = await WebviewWindow.getByLabel(EXTERNAL_PDF_WINDOW_LABEL);
    if (existing) {
      await existing.setFocus();
      return;
    }

    const external = new WebviewWindow(EXTERNAL_PDF_WINDOW_LABEL, {
      url: `${import.meta.env.BASE_URL}?aewExternalPdf=1`,
      activityName: 'ExternalPdfActivity',
      createdByActivityName: 'MainActivity',
      title: 'PDF من تطبيق خارجي',
    });
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Timed out creating the external PDF task')), 20_000);
      void external.once('tauri://created', () => {
        window.clearTimeout(timeout);
        resolve();
      });
      void external.once('tauri://error', (event) => {
        window.clearTimeout(timeout);
        reject(event.payload);
      });
    });
    await external.setFocus();
  })();
  openingExternalPdfTask = opening;
  try {
    await opening;
  } catch (error) {
    console.error('Could not open a separate PDF task', error);
    throw error;
  } finally {
    if (openingExternalPdfTask === opening) openingExternalPdfTask = null;
  }
}

function AdviceLibraryRoute() {
  return <Suspense fallback={<div dir="rtl" className="grid min-h-[100dvh] place-items-center bg-background text-sm text-muted-foreground">جارٍ فتح مكتبة النصائح…</div>}>
    <AdviceLibraryPage />
  </Suspense>;
}

function AndroidIncomingPdfBridge() {
  const [location, navigate] = useLocation();
  const currentLocation = useRef(location);
  currentLocation.current = location;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    if (!isAndroidTauriRuntime()) return;

    let disposed = false;
    let unlisten: (() => void) | undefined;
    const externalPdfWindow = isExternalPdfTaskWindow();
    const consumeIncomingPdfs = async () => {
      const uris = await invoke<string[]>('take_opened_pdf_uris');
      if (!disposed && Array.isArray(uris) && uris.length) {
        if (currentLocation.current !== '/') navigateRef.current('/');
        queueIncomingPdfUris(uris);
      }
    };
    const handleIncomingEvent = () => {
      if (externalPdfWindow) void consumeIncomingPdfs().catch((error) => {
        console.error('Could not receive the external PDF in its task', error);
      });
      else void showExternalPdfTask().catch(() => undefined);
    };

    void (async () => {
      try {
        unlisten = await listen<string[]>('opened-pdf-files', handleIncomingEvent);
        if (disposed) {
          unlisten();
          return;
        }
        if (externalPdfWindow) await consumeIncomingPdfs();
        else if (await invoke<boolean>('has_opened_pdf_uris')) await showExternalPdfTask();
      } catch (error) {
        console.error('Could not initialize Android PDF intent handling', error);
      }
    })();

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  return null;
}

function AndroidKeepScreenOnSync() {
  useEffect(() => {
    if (!isAndroidTauriRuntime()) return;
    const synchronize = () => syncAndroidKeepScreenOnPreference(readAndroidKeepScreenOnPreference());
    synchronize();
    window.addEventListener(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, synchronize);
    document.addEventListener('visibilitychange', synchronize);
    return () => {
      window.removeEventListener(ANDROID_KEEP_SCREEN_ON_CHANGED_EVENT, synchronize);
      document.removeEventListener('visibilitychange', synchronize);
    };
  }, []);
  return null;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Library} />
        <Route path="/scientific-library" component={ScientificLibrary} />
        <Route path="/scientific-models" component={ScientificModels} />
        <Route path="/circuit-simulator" component={CircuitSimulator} />
        <Route path="/astronomy-simulator" component={AstronomySimulator} />
        <Route path="/scientific-formulas" component={ScientificFormulaLibrary} />
        <Route path="/document/:id" component={WorkspaceStartupRoute} />
        <Route path="/settings" component={SettingsCenterPage} />
        <Route path="/advice-library" component={AdviceLibraryRoute} />
        <Route path="/local-sync" component={LocalSyncPage} />
        <Route path="/pen-debug" component={PenDebugPage} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function WorkspaceStartupRoute() {
  const [location, navigate] = useLocation();
  const { startupSnapshot } = useWorkspaceSnapshotSession();
  useEffect(() => {
    if (startupSnapshot && location !== '/') navigate('/');
  }, [location, navigate, startupSnapshot]);
  return startupSnapshot ? null : <Workspace />;
}

function RoutedApplication() {
  const isolatedPdfSession = isExternalPdfTaskWindow();
  return (
    <SettingsProvider>
      <TooltipProvider delayDuration={350}>
        <RemoteProvider>
          <CalculatorProvider>
            <WorkspaceSnapshotSessionProvider isolatedSession={isolatedPdfSession}>
              <SystemControlBarStartup />
              <SystemControlBarAutoFold />
              <AndroidIncomingPdfBridge />
              <AndroidKeepScreenOnSync />
              <NumericEntryKeypad />
              <AutoBackupRunner />
              <NativeCloseFlush />
              <Router />
            </WorkspaceSnapshotSessionProvider>
          </CalculatorProvider>
        </RemoteProvider>
        <StartupAdviceNotice />
        <Toaster />
        <StartupSplash />
      </TooltipProvider>
    </SettingsProvider>
  );
}

/**
 * Windows closes the whole app from the main window's close request. Rust now holds the close,
 * asks the page to flush (view position, last page, annotations, session) and exits once we
 * confirm; Rust exits on its own after 1.5s if this never answers.
 */
function NativeCloseFlush() {
  useEffect(() => {
    if (!isWindowsDesktopRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen('app-close-flush', async () => {
      const tasks: Promise<unknown>[] = [];
      window.dispatchEvent(new CustomEvent('aew:flush-before-close', { detail: { tasks } }));
      await Promise.race([
        Promise.allSettled(tasks),
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
      await invoke('app_close_flushed').catch(() => undefined);
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
  return null;
}

function SystemControlBarAutoFold() {
  useEffect(() => {
    if (!isWindowsDesktopRuntime()) return;
    const fold = () => { void import('@tauri-apps/api/event').then(({ emit }) => emit('system-bar-collapse')).catch(() => undefined); };
    window.addEventListener('pointerdown', fold, true);
    return () => window.removeEventListener('pointerdown', fold, true);
  }, []);
  return null;
}

function SystemControlBarStartup() {
  useEffect(() => {
    if (!isWindowsDesktopRuntime() || !readSystemControlBarSettings().enabled) return;
    // Let the main window finish its first paint before the always-on-top bar window is created.
    const timer = window.setTimeout(() => {
      void invoke('system_bar_open').catch((error) => console.error('Could not open System Control Bar', error));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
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
