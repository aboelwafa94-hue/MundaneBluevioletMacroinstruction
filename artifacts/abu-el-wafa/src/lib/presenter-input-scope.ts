import type { AndroidInputSource } from './android-input-profiles';

export type PresenterPointerType = 'pen' | 'touch' | 'none';

export function presenterPointerTypeForSource(source: AndroidInputSource): PresenterPointerType {
  return source === 'stylus' ? 'pen' : 'touch';
}

export function presenterSourceForPointerType(pointerType: string): AndroidInputSource | null {
  if (pointerType === 'pen') return 'stylus';
  if (pointerType === 'touch') return 'finger';
  return null;
}

export function shouldPresenterHandlePointer(
  presenterActive: boolean,
  sourceScoped: boolean,
  presenterSource: AndroidInputSource | null,
  pointerType: string,
  isPrimary = true,
): boolean {
  if (!presenterActive) return false;
  if (!sourceScoped) return true;
  if (!presenterSource) return false;
  return pointerType === presenterPointerTypeForSource(presenterSource)
    && (presenterSource !== 'finger' || isPrimary);
}
