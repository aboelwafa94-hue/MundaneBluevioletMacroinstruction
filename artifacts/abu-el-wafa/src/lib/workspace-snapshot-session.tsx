import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import {
  deferWorkspaceSession,
  readDeferredWorkspaceSession,
  readWorkspaceSessionEnvelope,
  resolveWorkspaceSession,
  saveLatestWorkspaceSession,
  type WorkspaceSnapshot,
} from './workspace-snapshots';

type SnapshotSessionContextValue = {
  sessionId: string;
  startupSnapshot: WorkspaceSnapshot | null;
  deferredSnapshot: WorkspaceSnapshot | null;
  startupPromptHandled: boolean;
  startupPromptWasShown: boolean;
  initializationError: string | null;
  deferStartupRestore: () => void;
  finishStartupRestore: (snapshot: WorkspaceSnapshot) => void;
  restoreDeferredSession: (snapshot?: WorkspaceSnapshot) => void;
  saveLatestSnapshot: (snapshot: WorkspaceSnapshot) => void;
};

const SnapshotSessionContext = createContext<SnapshotSessionContextValue | null>(null);

function createSessionId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function readInitialState() {
  const sessionId = createSessionId();
  try {
    const envelope = readWorkspaceSessionEnvelope();
    return {
      sessionId,
      startupSnapshot: envelope.latest,
      deferredSnapshot: readDeferredWorkspaceSession(sessionId),
      startupPromptHandled: !envelope.latest,
      startupPromptWasShown: Boolean(envelope.latest),
      initializationError: null as string | null,
    };
  } catch (error) {
    return {
      sessionId,
      startupSnapshot: null,
      deferredSnapshot: null,
      startupPromptHandled: true,
      startupPromptWasShown: true,
      initializationError: (error as Error).message || 'تعذر قراءة جلسة مساحة العمل.',
    };
  }
}

function readIsolatedState() {
  return {
    sessionId: createSessionId(),
    startupSnapshot: null,
    deferredSnapshot: null,
    startupPromptHandled: true,
    startupPromptWasShown: false,
    initializationError: null as string | null,
  };
}

export function WorkspaceSnapshotSessionProvider({
  children,
  isolatedSession = false,
}: {
  children: ReactNode;
  isolatedSession?: boolean;
}) {
  const [state, setState] = useState(() => isolatedSession ? readIsolatedState() : readInitialState());

  const deferStartupRestore = useCallback(() => {
    if (isolatedSession) return;
    const snapshot = state.startupSnapshot;
    if (!snapshot) return;
    // If storage refuses the write the prompt must still close, otherwise the library stays blocked behind it.
    let writeError: string | null = null;
    try { deferWorkspaceSession(snapshot, state.sessionId); }
    catch (error) { writeError = (error as Error).message || 'تعذر تأجيل الاستعادة.'; }
    setState((current) => ({
      ...current,
      startupSnapshot: null,
      deferredSnapshot: snapshot,
      startupPromptHandled: true,
      initializationError: writeError,
    }));
  }, [isolatedSession, state.sessionId, state.startupSnapshot]);

  const finishStartupRestore = useCallback((snapshot: WorkspaceSnapshot) => {
    if (isolatedSession) return;
    resolveWorkspaceSession(snapshot);
    setState((current) => ({
      ...current,
      startupSnapshot: null,
      deferredSnapshot: null,
      startupPromptHandled: true,
      initializationError: null,
    }));
  }, [isolatedSession]);

  const restoreDeferredSession = useCallback((restoredSnapshot?: WorkspaceSnapshot) => {
    if (isolatedSession) return;
    const snapshot = restoredSnapshot ?? state.deferredSnapshot;
    if (!snapshot) return;
    resolveWorkspaceSession(snapshot);
    setState((current) => ({ ...current, deferredSnapshot: null, startupPromptHandled: true, initializationError: null }));
  }, [isolatedSession, state.deferredSnapshot]);

  const saveLatestSnapshot = useCallback((snapshot: WorkspaceSnapshot) => {
    if (isolatedSession || state.startupSnapshot || state.initializationError) return;
    saveLatestWorkspaceSession(snapshot, state.sessionId);
  }, [isolatedSession, state.initializationError, state.sessionId, state.startupSnapshot]);

  return (
    <SnapshotSessionContext.Provider value={{
      ...state,
      deferStartupRestore,
      finishStartupRestore,
      restoreDeferredSession,
      saveLatestSnapshot,
    }}>
      {children}
    </SnapshotSessionContext.Provider>
  );
}

export function useWorkspaceSnapshotSession() {
  const context = useContext(SnapshotSessionContext);
  if (!context) throw new Error('WorkspaceSnapshotSessionProvider is missing.');
  return context;
}
