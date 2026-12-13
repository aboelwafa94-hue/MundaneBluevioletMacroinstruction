export type AndroidInputSource = 'stylus' | 'finger';

export function androidInputSourceForPointer(
  pointerType: string,
  isPrimary: boolean,
  fingerWritingEnabled: boolean,
): AndroidInputSource | null {
  if (pointerType === 'pen') return 'stylus';
  if (pointerType === 'touch' && isPrimary && fingerWritingEnabled) return 'finger';
  return null;
}

export const ANDROID_INPUT_PROFILES_KEY = 'aew:android-tool-profiles:v1';
export const ANDROID_INPUT_PROFILES_VERSION = 1 as const;

export interface AndroidInputProfiles<T> {
  version: typeof ANDROID_INPUT_PROFILES_VERSION;
  profiles: Record<AndroidInputSource, T>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function androidInputProfilesStorageKey(surfaceId: string): string {
  return surfaceId
    ? `${ANDROID_INPUT_PROFILES_KEY}:${encodeURIComponent(surfaceId)}`
    : ANDROID_INPUT_PROFILES_KEY;
}

function cloneProfile<T>(profile: T): T {
  return JSON.parse(JSON.stringify(profile)) as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readAndroidInputProfiles<T>(
  storage: Pick<StorageLike, 'getItem'>,
  surfaceId: string,
  legacyStylusProfile: T,
): AndroidInputProfiles<T> {
  let saved: unknown = null;
  try {
    const serialized = storage.getItem(androidInputProfilesStorageKey(surfaceId));
    saved = serialized ? JSON.parse(serialized) : null;
  } catch {
    saved = null;
  }

  const root = isRecord(saved) ? saved : {};
  const profiles = isRecord(root.profiles) ? root.profiles : {};
  const stylus = profiles.stylus === undefined
    ? cloneProfile(legacyStylusProfile)
    : cloneProfile(profiles.stylus as T);
  const finger = profiles.finger === undefined
    ? cloneProfile(stylus)
    : cloneProfile(profiles.finger as T);

  return {
    version: ANDROID_INPUT_PROFILES_VERSION,
    profiles: { stylus, finger },
  };
}

export function writeAndroidInputProfiles<T>(
  storage: Pick<StorageLike, 'setItem'>,
  surfaceId: string,
  profiles: AndroidInputProfiles<T>,
): boolean {
  try {
    storage.setItem(androidInputProfilesStorageKey(surfaceId), JSON.stringify({
      version: ANDROID_INPUT_PROFILES_VERSION,
      profiles: {
        stylus: cloneProfile(profiles.profiles.stylus),
        finger: cloneProfile(profiles.profiles.finger),
      },
    }));
    return true;
  } catch {
    return false;
  }
}

export function replaceAndroidInputProfile<T>(
  profiles: AndroidInputProfiles<T>,
  source: AndroidInputSource,
  value: T,
): AndroidInputProfiles<T> {
  return {
    version: ANDROID_INPUT_PROFILES_VERSION,
    profiles: {
      ...profiles.profiles,
      [source]: cloneProfile(value),
    },
  };
}
