export function isLibraryQuickActionAvailable(actionId: string): boolean;
export function runLibraryQuickAction(actionId: string, handlers: Record<string, (() => void) | undefined>): boolean;
