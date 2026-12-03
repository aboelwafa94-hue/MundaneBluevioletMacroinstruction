import {
  DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
  DEFAULT_STARTUP_PORTRAIT_OVERLAY,
  normalizeHexColor,
  normalizeWallpaperAdjustments,
  type AppTheme,
  type WallpaperFit,
} from './theme-appearance';

export type StartupBackgroundKind = 'solid' | 'linear' | 'radial' | 'image';
export type StartupPattern = 'none' | 'grid' | 'dots' | 'lines';
export type StartupLayoutPreset = 'studio' | 'portrait-left' | 'centered' | 'custom';
export type StartupTextId = 'status' | 'arabicName' | 'productName' | 'subtitle' | 'description' | 'custom';
export type StartupElementId = 'portrait' | StartupTextId;
export type StartupTextAlignment = 'left' | 'center' | 'right';
export type StartupTextDirection = 'auto' | 'ltr' | 'rtl';
export type StartupFontFamily = 'sans' | 'serif' | 'mono';
export type StartupPortraitShape = 'rectangle' | 'rounded' | 'circle';

export interface StartupTextLayer {
  visible: boolean;
  textAr: string;
  textEn: string;
  x: number;
  y: number;
  width: number;
  color: string;
  fontFamily: StartupFontFamily;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700;
  alignment: StartupTextAlignment;
  direction: StartupTextDirection;
  letterSpacing: number;
  lineHeight: number;
}

export interface StartupSplashDesign {
  version: 1;
  preset: StartupLayoutPreset;
  background: {
    kind: StartupBackgroundKind;
    color: string;
    endColor: string;
    angle: number;
    imageFit: WallpaperFit;
    imageX: number;
    imageY: number;
    imageBrightness: number;
    imageOpacity: number;
    imageBlur: number;
    overlayColor: string;
    overlayOpacity: number;
    pattern: StartupPattern;
  };
  portrait: {
    visible: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    fit: WallpaperFit;
    cropX: number;
    cropY: number;
    zoom: number;
    opacity: number;
    brightness: number;
    blur: number;
    rotation: number;
    shape: StartupPortraitShape;
    borderColor: string;
    borderWidth: number;
    shadow: number;
    overlayColor: string;
    overlayOpacity: number;
  };
  texts: Record<StartupTextId, StartupTextLayer>;
  layerOrder: StartupElementId[];
}

export interface LegacyStartupSettings {
  theme?: AppTheme;
  captionAr?: string;
  captionEn?: string;
  portraitAdjustments?: unknown;
  portraitOverlay?: unknown;
}

const TEXT_IDS: StartupTextId[] = ['status', 'arabicName', 'productName', 'subtitle', 'description', 'custom'];
const ELEMENT_IDS: StartupElementId[] = ['portrait', ...TEXT_IDS];
const ALLOWED_FONTS: StartupFontFamily[] = ['sans', 'serif', 'mono'];
const ALLOWED_SHAPES: StartupPortraitShape[] = ['rectangle', 'rounded', 'circle'];
const ALLOWED_FITS: WallpaperFit[] = ['cover', 'contain', 'fill', 'original'];

function clamp(value: unknown, fallback: number, min: number, max: number, step = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value / step) * step));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function fit(value: unknown, fallback: WallpaperFit): WallpaperFit {
  return ALLOWED_FITS.includes(value as WallpaperFit) ? value as WallpaperFit : fallback;
}

function normalizeText(
  candidate: unknown,
  fallback: StartupTextLayer,
): StartupTextLayer {
  const value = isRecord(candidate) ? candidate : {};
  const fontFamily = ALLOWED_FONTS.includes(value.fontFamily as StartupFontFamily)
    ? value.fontFamily as StartupFontFamily : fallback.fontFamily;
  const fontWeight = value.fontWeight === 400 || value.fontWeight === 500 || value.fontWeight === 600 || value.fontWeight === 700
    ? value.fontWeight : fallback.fontWeight;
  const alignment = value.alignment === 'left' || value.alignment === 'right' || value.alignment === 'center'
    ? value.alignment : fallback.alignment;
  const direction = value.direction === 'ltr' || value.direction === 'rtl' || value.direction === 'auto'
    ? value.direction : fallback.direction;
  const width = clamp(value.width, fallback.width, 8, 100);
  const x = clamp(value.x, fallback.x, 0, 100 - width);
  return {
    visible: typeof value.visible === 'boolean' ? value.visible : fallback.visible,
    textAr: typeof value.textAr === 'string' ? value.textAr.slice(0, 240) : fallback.textAr,
    textEn: typeof value.textEn === 'string' ? value.textEn.slice(0, 240) : fallback.textEn,
    x,
    y: clamp(value.y, fallback.y, 0, 96),
    width,
    color: normalizeHexColor(value.color, fallback.color),
    fontFamily,
    fontSize: clamp(value.fontSize, fallback.fontSize, 10, 96),
    fontWeight,
    alignment,
    direction,
    letterSpacing: clamp(value.letterSpacing, fallback.letterSpacing, -2, 12, 0.25),
    lineHeight: clamp(value.lineHeight, fallback.lineHeight, 1, 2.5, 0.05),
  };
}

function defaultText(
  color: string,
  values: Partial<StartupTextLayer> = {},
): StartupTextLayer {
  return {
    visible: true,
    textAr: '',
    textEn: '',
    x: 50,
    y: 50,
    width: 45,
    color,
    fontFamily: 'sans',
    fontSize: 20,
    fontWeight: 500,
    alignment: 'left',
    direction: 'auto',
    letterSpacing: 0,
    lineHeight: 1.4,
    ...values,
  };
}

export function createDefaultStartupSplashDesign(
  theme: AppTheme = 'dark',
  captionAr = 'مساحة هادئة للشرح، والقراءة، وإضافة الملاحظات على ملفاتك التعليمية.',
  captionEn = 'A focused workspace for teaching, reading, and annotating your study materials.',
  portraitAdjustments?: unknown,
  portraitOverlay?: unknown,
): StartupSplashDesign {
  const light = theme === 'light';
  const textColor = light ? '#15252b' : '#f6f2e7';
  const mutedColor = light ? '#354c52' : '#c1ccd1';
  const portrait = normalizeWallpaperAdjustments(
    portraitAdjustments ?? DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
    theme,
  );
  const portraitAlpha = typeof portraitOverlay === 'number' && Number.isFinite(portraitOverlay)
    ? clamp(portraitOverlay, DEFAULT_STARTUP_PORTRAIT_OVERLAY, 0, 85)
    : DEFAULT_STARTUP_PORTRAIT_OVERLAY;
  return {
    version: 1,
    preset: 'studio',
    background: {
      kind: 'linear',
      color: light ? '#e6f4ef' : '#0d1420',
      endColor: light ? '#cce9df' : '#0b2628',
      angle: 116,
      imageFit: 'cover',
      imageX: 50,
      imageY: 50,
      imageBrightness: 100,
      imageOpacity: 100,
      imageBlur: 0,
      overlayColor: light ? '#eff9f5' : '#07111d',
      overlayOpacity: 0,
      pattern: 'none',
    },
    portrait: {
      visible: true,
      x: 0,
      y: 0,
      width: 43,
      height: 100,
      fit: portrait.fit,
      cropX: portrait.x,
      cropY: portrait.y,
      zoom: portrait.zoom,
      opacity: portrait.opacity,
      brightness: portrait.brightness,
      blur: portrait.blur,
      rotation: 0,
      shape: 'rectangle',
      borderColor: light ? '#6b9f91' : '#c6a85d',
      borderWidth: 0,
      shadow: 0,
      overlayColor: portrait.overlayColor,
      overlayOpacity: portraitAlpha,
    },
    texts: {
      status: defaultText(light ? '#156d68' : '#cfb56f', {
        textAr: 'مساحة عمل · دون اتصال',
        textEn: 'WORKSPACE · OFFLINE',
        x: 53,
        y: 24,
        width: 43,
        fontFamily: 'mono',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 2,
      }),
      arabicName: defaultText(textColor, {
        textAr: 'دكتور عبدالرحمن ابوالوفا',
        textEn: 'Dr. Abdulrahman Abu El Wafa',
        x: 53,
        y: 33,
        width: 44,
        fontFamily: 'serif',
        fontSize: 34,
        fontWeight: 600,
        alignment: 'right',
        direction: 'auto',
      }),
      productName: defaultText(light ? '#174d4d' : '#84c9c5', {
        textAr: 'Abu El Wafa Studio',
        textEn: 'Abu El Wafa Studio',
        x: 53,
        y: 44,
        width: 43,
        fontSize: 18,
        fontWeight: 600,
        letterSpacing: 0.5,
      }),
      subtitle: defaultText(mutedColor, {
        visible: false,
        textAr: 'معًا نحو مستقبل أفضل',
        textEn: 'A focused teaching space',
        x: 53,
        y: 52,
        width: 42,
        fontSize: 16,
        alignment: 'right',
      }),
      description: defaultText(mutedColor, {
        textAr: captionAr,
        textEn: captionEn,
        x: 53,
        y: 60,
        width: 42,
        fontSize: 15,
        alignment: 'right',
        lineHeight: 1.8,
      }),
      custom: defaultText(textColor, {
        visible: false,
        textAr: '',
        textEn: '',
        x: 53,
        y: 77,
        width: 42,
        fontSize: 16,
        alignment: 'right',
      }),
    },
    layerOrder: [...ELEMENT_IDS],
  };
}

export function normalizeStartupSplashDesign(
  input: unknown,
  legacy: LegacyStartupSettings = {},
): StartupSplashDesign {
  const fallback = createDefaultStartupSplashDesign(
    legacy.theme ?? 'dark',
    legacy.captionAr,
    legacy.captionEn,
    legacy.portraitAdjustments,
    legacy.portraitOverlay,
  );
  const value = isRecord(input) ? input : {};
  const rawBackground = isRecord(value.background) ? value.background : {};
  const rawPortrait = isRecord(value.portrait) ? value.portrait : {};
  const rawTexts = isRecord(value.texts) ? value.texts : {};
  const kind = rawBackground.kind === 'solid' || rawBackground.kind === 'radial'
    || rawBackground.kind === 'image' || rawBackground.kind === 'linear'
    ? rawBackground.kind : fallback.background.kind;
  const preset = value.preset === 'portrait-left' || value.preset === 'centered'
    || value.preset === 'custom' || value.preset === 'studio' ? value.preset : fallback.preset;
  const width = clamp(rawPortrait.width, fallback.portrait.width, 10, 100);
  const shape = ALLOWED_SHAPES.includes(rawPortrait.shape as StartupPortraitShape)
    ? rawPortrait.shape as StartupPortraitShape : fallback.portrait.shape;
  const height = shape === 'circle' ? width : clamp(rawPortrait.height, fallback.portrait.height, 12, 100);
  const portraitX = clamp(rawPortrait.x, fallback.portrait.x, 0, 100 - width);
  const portraitY = clamp(rawPortrait.y, fallback.portrait.y, 0, 100 - height);
  const rawOrder = Array.isArray(value.layerOrder) ? value.layerOrder : [];
  const layerOrder = [...new Set(rawOrder.filter((id): id is StartupElementId => (
    typeof id === 'string' && ELEMENT_IDS.includes(id as StartupElementId)
  )))];
  for (const id of ELEMENT_IDS) if (!layerOrder.includes(id)) layerOrder.push(id);
  return {
    version: 1,
    preset,
    background: {
      kind,
      color: normalizeHexColor(rawBackground.color, fallback.background.color),
      endColor: normalizeHexColor(rawBackground.endColor, fallback.background.endColor),
      angle: clamp(rawBackground.angle, fallback.background.angle, 0, 360),
      imageFit: fit(rawBackground.imageFit, fallback.background.imageFit),
      imageX: clamp(rawBackground.imageX, fallback.background.imageX, 0, 100),
      imageY: clamp(rawBackground.imageY, fallback.background.imageY, 0, 100),
      imageBrightness: clamp(rawBackground.imageBrightness, fallback.background.imageBrightness, 40, 160),
      imageOpacity: clamp(rawBackground.imageOpacity, fallback.background.imageOpacity, 0, 100),
      imageBlur: clamp(rawBackground.imageBlur, fallback.background.imageBlur, 0, 24),
      overlayColor: normalizeHexColor(rawBackground.overlayColor, fallback.background.overlayColor),
      overlayOpacity: clamp(rawBackground.overlayOpacity, fallback.background.overlayOpacity, 0, 90),
      pattern: rawBackground.pattern === 'grid' || rawBackground.pattern === 'dots' || rawBackground.pattern === 'lines'
        ? rawBackground.pattern : 'none',
    },
    portrait: {
      visible: typeof rawPortrait.visible === 'boolean' ? rawPortrait.visible : fallback.portrait.visible,
      x: portraitX,
      y: portraitY,
      width,
      height,
      fit: fit(rawPortrait.fit, fallback.portrait.fit),
      cropX: clamp(rawPortrait.cropX, fallback.portrait.cropX, 0, 100),
      cropY: clamp(rawPortrait.cropY, fallback.portrait.cropY, 0, 100),
      zoom: clamp(rawPortrait.zoom, fallback.portrait.zoom, 50, 250),
      opacity: clamp(rawPortrait.opacity, fallback.portrait.opacity, 0, 100),
      brightness: clamp(rawPortrait.brightness, fallback.portrait.brightness, 40, 160),
      blur: clamp(rawPortrait.blur, fallback.portrait.blur, 0, 24),
      rotation: clamp(rawPortrait.rotation, 0, -180, 180),
      shape,
      borderColor: normalizeHexColor(rawPortrait.borderColor, fallback.portrait.borderColor),
      borderWidth: clamp(rawPortrait.borderWidth, fallback.portrait.borderWidth, 0, 24),
      shadow: clamp(rawPortrait.shadow, fallback.portrait.shadow, 0, 48),
      overlayColor: normalizeHexColor(rawPortrait.overlayColor, fallback.portrait.overlayColor),
      overlayOpacity: clamp(rawPortrait.overlayOpacity, fallback.portrait.overlayOpacity, 0, 85),
    },
    texts: Object.fromEntries(TEXT_IDS.map((id) => [
      id,
      normalizeText(rawTexts[id], fallback.texts[id]),
    ])) as Record<StartupTextId, StartupTextLayer>,
    layerOrder,
  };
}

export function hasStartupSplashChanges(
  draft: StartupSplashDesign,
  saved: StartupSplashDesign,
  hasPendingImageChanges = false,
): boolean {
  return hasPendingImageChanges || JSON.stringify(draft) !== JSON.stringify(saved);
}

export function applyStartupSplashPreset(
  current: StartupSplashDesign,
  preset: Exclude<StartupLayoutPreset, 'custom'>,
): StartupSplashDesign {
  const next = structuredClone(current);
  next.preset = preset;
  if (preset === 'studio') {
    next.portrait = { ...next.portrait, x: 0, y: 0, width: 43, height: 100 };
    next.texts.status = { ...next.texts.status, x: 53, y: 24, width: 43 };
    next.texts.arabicName = { ...next.texts.arabicName, x: 53, y: 33, width: 44 };
    next.texts.productName = { ...next.texts.productName, x: 53, y: 44, width: 43 };
    next.texts.subtitle = { ...next.texts.subtitle, x: 53, y: 52, width: 42 };
    next.texts.description = { ...next.texts.description, x: 53, y: 60, width: 42 };
    next.texts.custom = { ...next.texts.custom, x: 53, y: 77, width: 42 };
  } else if (preset === 'portrait-left') {
    next.portrait = { ...next.portrait, x: 4, y: 12, width: 33, height: 76 };
    next.texts.status = { ...next.texts.status, x: 43, y: 22, width: 53 };
    next.texts.arabicName = { ...next.texts.arabicName, x: 43, y: 34, width: 53 };
    next.texts.productName = { ...next.texts.productName, x: 43, y: 46, width: 53 };
    next.texts.subtitle = { ...next.texts.subtitle, x: 43, y: 56, width: 53 };
    next.texts.description = { ...next.texts.description, x: 43, y: 65, width: 53 };
    next.texts.custom = { ...next.texts.custom, x: 43, y: 82, width: 53 };
  } else {
    next.portrait = { ...next.portrait, x: 33, y: 5, width: 34, height: 43 };
    next.texts.status = { ...next.texts.status, x: 18, y: 52, width: 64, alignment: 'center' };
    next.texts.arabicName = { ...next.texts.arabicName, x: 10, y: 61, width: 80, alignment: 'center' };
    next.texts.productName = { ...next.texts.productName, x: 10, y: 72, width: 80, alignment: 'center' };
    next.texts.subtitle = { ...next.texts.subtitle, x: 10, y: 80, width: 80, alignment: 'center' };
    next.texts.description = { ...next.texts.description, x: 12, y: 88, width: 76, alignment: 'center' };
    next.texts.custom = { ...next.texts.custom, x: 10, y: 95, width: 80, alignment: 'center' };
  }
  return normalizeStartupSplashDesign(next);
}

export function clampStartupLayerPosition<T extends { x: number; y: number; width: number; height?: number }>(
  layer: T,
  x: number,
  y: number,
): T {
  const maxY = layer.height == null ? 96 : 100 - layer.height;
  return {
    ...layer,
    x: clamp(x, layer.x, 0, 100 - layer.width),
    y: clamp(y, layer.y, 0, maxY),
  };
}

function colorLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex, '#000000').slice(1);
  const channels = [0, 2, 4].map((start) => {
    const value = Number.parseInt(normalized.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function startupTextContrastRatio(foreground: string, background: string): number {
  const first = colorLuminance(foreground);
  const second = colorLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function startupTextContrastIssues(design: StartupSplashDesign): StartupTextId[] {
  const backgroundColors = design.background.kind === 'linear' || design.background.kind === 'radial'
    ? [design.background.color, design.background.endColor]
    : [design.background.color];
  const backgrounds = backgroundColors.map((background) => {
    const alpha = design.background.overlayOpacity / 100;
    if (alpha === 0) return background;
    const source = normalizeHexColor(design.background.overlayColor, '#000000').slice(1);
    const target = normalizeHexColor(background, '#000000').slice(1);
    const blended = [0, 2, 4].map((start) => {
      const from = Number.parseInt(source.slice(start, start + 2), 16);
      const to = Number.parseInt(target.slice(start, start + 2), 16);
      return Math.round(from * alpha + to * (1 - alpha)).toString(16).padStart(2, '0');
    });
    return `#${blended.join('')}`;
  });
  return TEXT_IDS.filter((id) => {
    const text = design.texts[id];
    if (!text.visible || (!text.textAr.trim() && !text.textEn.trim())) return false;
    const minimum = text.fontSize >= 24 ? 3 : 4.5;
    return backgrounds.some((background) => startupTextContrastRatio(text.color, background) < minimum);
  });
}
