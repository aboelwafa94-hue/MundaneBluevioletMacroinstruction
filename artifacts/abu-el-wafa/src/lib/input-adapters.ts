export type RuntimePlatform = 'android' | 'windows' | 'macos' | 'linux' | 'unknown';
export type InputDeviceProfile = 'auto' | 'huawei-m-pencil' | 'wacom' | 'tact' | 'interac' | 'mouse-touch' | 'other';
export type PointerInputKind = 'pen' | 'mouse' | 'touch' | 'unknown';
export type InputRuntime = 'tauri' | 'web';

export const INPUT_DEVICE_PROFILE_KEY = 'aew:input-device-profile:v1';

export const INPUT_DEVICE_PROFILES: Array<{ value: InputDeviceProfile; label: string }> = [
  { value: 'auto', label: 'تلقائي حسب الإدخال' },
  { value: 'huawei-m-pencil', label: 'Huawei M-Pencil' },
  { value: 'wacom', label: 'Wacom' },
  { value: 'tact', label: 'TACT' },
  { value: 'interac', label: 'Interac' },
  { value: 'mouse-touch', label: 'ماوس أو لمس' },
  { value: 'other', label: 'جهاز آخر' },
];
export const INPUT_DEVICE_PROFILE_VALUES: InputDeviceProfile[] = INPUT_DEVICE_PROFILES.map(({ value }) => value);

export function inputDeviceProfilesForRuntime(environment: RuntimeInputEnvironment) {
  if (environment.platform !== 'android' || environment.runtime !== 'tauri') return INPUT_DEVICE_PROFILES;
  return INPUT_DEVICE_PROFILES.filter((profile) => ['auto', 'huawei-m-pencil', 'mouse-touch', 'other'].includes(profile.value));
}

export interface RuntimeInputEnvironment {
  platform: RuntimePlatform;
  runtime: InputRuntime;
}

export function shouldYieldWorkspacePointerToTeacherSelection(selectionActive: boolean): boolean {
  return selectionActive;
}

export type PointerInteractionMode = 'scroll' | 'write';

export function shouldMoveSelectedAnnotationInScrollMode(
  mode: PointerInteractionMode,
  pointerType: string,
  hitSelectedAnnotation: boolean,
): boolean {
  return mode === 'scroll'
    && hitSelectedAnnotation
    && (pointerType === 'touch' || pointerType === 'pen' || pointerType === 'mouse');
}

export function resolvePointerInteractionMode(
  selectedMode: PointerInteractionMode,
  pointerType: string,
  androidAutoRouting: boolean,
  androidFingerWritingEnabled = false,
  androidFingerOnlyEnabled = false,
): PointerInteractionMode {
  if (!androidAutoRouting) return selectedMode;
  if (pointerType === 'pen') return androidFingerOnlyEnabled ? 'scroll' : 'write';
  if (pointerType === 'touch') return androidFingerWritingEnabled ? 'write' : 'scroll';
  return selectedMode;
}

export function shouldBlockTouchDuringStylusContact(
  pointerType: string,
  stylusContactActive: boolean,
  androidAutoRouting: boolean,
): boolean {
  return androidAutoRouting && pointerType === 'touch' && stylusContactActive;
}

export function canUseAnnotationPointer(
  pointerType: string,
  androidAutoRouting: boolean,
  androidFingerWritingEnabled: boolean,
  interactive: boolean,
  androidFingerOnlyEnabled = false,
): boolean {
  if (!androidAutoRouting) return interactive;
  if (androidFingerOnlyEnabled && pointerType === 'pen') return false;
  return pointerType === 'pen'
    || (pointerType === 'touch' && androidFingerWritingEnabled)
    || (pointerType === 'mouse' && interactive);
}

export function shouldAllowPointerPanning(
  pointerType: string,
  freeMoving: boolean,
  androidAutoRouting: boolean,
  androidFingerWritingEnabled: boolean,
): boolean {
  return freeMoving || (androidAutoRouting && pointerType === 'touch' && !androidFingerWritingEnabled);
}

export interface PointerEventLike {
  pointerType?: unknown;
  pressure?: unknown;
  tiltX?: unknown;
  tiltY?: unknown;
  twist?: unknown;
  buttons?: unknown;
  type?: unknown;
}

export interface PointerInputSample {
  platform: RuntimePlatform;
  pointerType: PointerInputKind;
  pressure: number | null;
  tiltX: number | null;
  tiltY: number | null;
  tiltObserved: boolean;
  nibRotation: number | null;
  tiltFactor: number | null;
  twistObserved: boolean;
  hovering: boolean;
}

export interface PlatformInputAdapter {
  platform: RuntimePlatform;
  read(event: PointerEventLike): PointerInputSample;
}

export function detectRuntimeInputEnvironment(
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  tauriRuntime = false,
): RuntimeInputEnvironment {
  const ua = userAgent.toLowerCase();
  const platform: RuntimePlatform = /android/.test(ua) ? 'android'
    : /windows/.test(ua) ? 'windows'
      : /macintosh|mac os x/.test(ua) ? 'macos'
        : /linux/.test(ua) ? 'linux'
          : 'unknown';
  return { platform, runtime: tauriRuntime ? 'tauri' : 'web' };
}

export function normalizeInputDeviceProfile(value: unknown): InputDeviceProfile {
  return INPUT_DEVICE_PROFILES.some((profile) => profile.value === value)
    ? value as InputDeviceProfile
    : 'auto';
}

function normalizePointerType(value: unknown): PointerInputKind {
  return value === 'pen' || value === 'mouse' || value === 'touch' ? value : 'unknown';
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readPointerEvent(event: PointerEventLike, platform: RuntimePlatform): PointerInputSample {
  const pointerType = normalizePointerType(event.pointerType);
  const rawPressure = finiteNumber(event.pressure);
  const pressure = pointerType === 'pen' && rawPressure != null && rawPressure >= 0 && rawPressure <= 1
    ? rawPressure
    : null;
  const rawTiltX = finiteNumber(event.tiltX);
  const rawTiltY = finiteNumber(event.tiltY);
  const tiltX = pointerType === 'pen' ? rawTiltX : null;
  const tiltY = pointerType === 'pen' ? rawTiltY : null;
  const rawTwist = finiteNumber(event.twist);
  const twist = pointerType === 'pen' && rawTwist !== null && rawTwist >= 0 && rawTwist <= 359 ? rawTwist : null;
  const tiltObserved = pointerType === 'pen' && ((tiltX ?? 0) !== 0 || (tiltY ?? 0) !== 0);
  // Zero is the browser default on devices that do not expose twist, so only
  // treat a non-zero value as evidence of rotation data.
  const twistObserved = pointerType === 'pen' && twist !== null && twist !== 0;
  const tiltFactor = tiltObserved
    ? Math.min(1, Math.hypot(tiltX ?? 0, tiltY ?? 0) / 90)
    : null;
  const tiltBearing = tiltObserved ? Math.atan2(tiltY ?? 0, tiltX ?? 0) * 180 / Math.PI : 0;
  const nibRotation = tiltObserved || twistObserved ? tiltBearing + (twistObserved ? twist! : 0) : null;
  return {
    platform,
    pointerType,
    pressure,
    tiltX,
    tiltY,
    tiltObserved,
    nibRotation,
    tiltFactor,
    twistObserved,
    hovering: pointerType === 'pen' && event.type === 'pointermove' && event.buttons === 0,
  };
}

function createAdapter(platform: RuntimePlatform): PlatformInputAdapter {
  return { platform, read: (event) => readPointerEvent(event, platform) };
}

// Platform adapters share normalization rules but keep OS-specific wiring separate.
// Device profiles never change the detected platform or fabricate pointer capabilities.
export const androidInputAdapter = createAdapter('android');
export const windowsInputAdapter = createAdapter('windows');
export const macOSInputAdapter = createAdapter('macos');
export const linuxInputAdapter = createAdapter('linux');
export const unknownInputAdapter = createAdapter('unknown');

export function getPlatformInputAdapter(platform: RuntimePlatform): PlatformInputAdapter {
  switch (platform) {
    case 'android': return androidInputAdapter;
    case 'windows': return windowsInputAdapter;
    case 'macos': return macOSInputAdapter;
    case 'linux': return linuxInputAdapter;
    default: return unknownInputAdapter;
  }
}
