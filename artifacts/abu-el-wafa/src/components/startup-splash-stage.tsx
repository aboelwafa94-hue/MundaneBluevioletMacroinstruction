import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type {
  StartupElementId,
  StartupSplashDesign,
  StartupTextId,
} from '@/lib/startup-splash-design';
import './startup-splash-stage.css';

export interface StartupSplashStageProps {
  design: StartupSplashDesign;
  backgroundUrl?: string | null;
  portraitUrl?: string | null;
  language?: 'ar' | 'en';
  mode?: 'fullscreen' | 'preview';
  loading?: boolean;
  interactive?: boolean;
  selectedElement?: StartupElementId | null;
  onSelectElement?: (element: StartupElementId) => void;
  onPositionStart?: () => void;
  onPositionChange?: (element: StartupElementId, x: number, y: number) => void;
  onPositionEnd?: () => void;
  className?: string;
}

const TEXT_ORDER: StartupTextId[] = ['status', 'arabicName', 'productName', 'subtitle', 'description', 'custom'];

const labels: Record<StartupElementId, { ar: string; en: string }> = {
  portrait: { ar: 'الصورة', en: 'Portrait' },
  status: { ar: 'الحالة', en: 'Status' },
  arabicName: { ar: 'الاسم', en: 'Name' },
  productName: { ar: 'اسم الاستوديو', en: 'Studio name' },
  subtitle: { ar: 'العنوان الفرعي', en: 'Subtitle' },
  description: { ar: 'الوصف', en: 'Description' },
  custom: { ar: 'نص إضافي', en: 'Custom text' },
};

function getBackgroundGradient(design: StartupSplashDesign) {
  const { kind, color, endColor, angle } = design.background;
  if (kind === 'radial') return `radial-gradient(ellipse at 50% 42%, ${color}, ${endColor})`;
  if (kind === 'linear') return `linear-gradient(${angle}deg, ${color}, ${endColor})`;
  return color;
}

function getPattern(pattern: StartupSplashDesign['background']['pattern']) {
  if (pattern === 'grid') {
    return 'linear-gradient(rgba(228,238,226,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(228,238,226,.12) 1px, transparent 1px)';
  }
  if (pattern === 'dots') {
    return 'radial-gradient(rgba(228,238,226,.3) 1px, transparent 1px)';
  }
  if (pattern === 'lines') {
    return 'repeating-linear-gradient(135deg, rgba(228,238,226,.1) 0 1px, transparent 1px 12px)';
  }
  return 'none';
}

function fitValue(fit: StartupSplashDesign['portrait']['fit']): CSSProperties['objectFit'] {
  return fit === 'original' ? 'none' : fit;
}

export function StartupSplashStage({
  design,
  backgroundUrl,
  portraitUrl,
  language = 'ar',
  mode = 'preview',
  loading = false,
  interactive = false,
  selectedElement = null,
  onSelectElement,
  onPositionStart,
  onPositionChange,
  onPositionEnd,
  className = '',
}: StartupSplashStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; element: StartupElementId; offsetX: number; offsetY: number } | null>(null);
  const [failedBackgroundUrl, setFailedBackgroundUrl] = useState<string | null>(null);
  const [failedPortraitUrl, setFailedPortraitUrl] = useState<string | null>(null);
  const bg = design.background;
  const portrait = design.portrait;
  const stageStyle = {
    '--stage-background': getBackgroundGradient(design),
    '--stage-pattern': getPattern(bg.pattern),
    '--pattern-size': bg.pattern === 'dots' ? '18px 18px' : bg.pattern === 'grid' ? '32px 32px' : 'auto',
  } as CSSProperties;
  const backgroundImageStyle: CSSProperties = {
    objectFit: fitValue(bg.imageFit),
    objectPosition: `${bg.imageX}% ${bg.imageY}%`,
    opacity: bg.imageOpacity / 100,
    filter: `brightness(${bg.imageBrightness / 100}) blur(${bg.imageBlur}px)`,
  };
  const portraitImageStyle: CSSProperties = {
    objectFit: fitValue(portrait.fit),
    objectPosition: `${portrait.cropX}% ${portrait.cropY}%`,
    transform: `scale(${portrait.zoom / 100})`,
    opacity: portrait.opacity / 100,
    filter: `brightness(${portrait.brightness / 100}) blur(${portrait.blur}px)`,
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>, element: StartupElementId) => {
    if (!interactive || !onPositionChange) return;
    event.stopPropagation();
    const stageBounds = stageRef.current?.getBoundingClientRect();
    const elementBounds = event.currentTarget.getBoundingClientRect();
    if (!stageBounds?.width || !stageBounds.height) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      element,
      offsetX: ((event.clientX - elementBounds.left) / stageBounds.width) * 100,
      offsetY: ((event.clientY - elementBounds.top) / stageBounds.height) * 100,
    };
    onSelectElement?.(element);
    onPositionStart?.();
  };
  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !stage || !onPositionChange) return;
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = ((event.clientX - bounds.left) / bounds.width) * 100 - drag.offsetX;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100 - drag.offsetY;
    onPositionChange(drag.element, x, y);
  };
  const endDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      onPositionEnd?.();
    }
  };

  const renderElement = (id: StartupElementId) => {
    const selected = interactive && selectedElement === id;
    const interactiveProps = {
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => handlePointerDown(event, id),
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onClick: () => interactive && onSelectElement?.(id),
      'aria-label': `${labels[id][language]}${selected ? (language === 'ar' ? '، محدد' : ', selected') : ''}`,
      'data-stage-element': id,
    };

    if (id === 'portrait') {
      if (!portrait.visible || !portraitUrl) return null;
      return (
        <div
          key={id}
          {...interactiveProps}
          className={`aew-startup-stage__portrait${selected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
          style={{
            left: `${portrait.x}%`,
            top: `${portrait.y}%`,
            width: `${portrait.width}%`,
            height: `${portrait.height}%`,
            borderRadius: portrait.shape === 'circle' ? '50%' : portrait.shape === 'rounded' ? '1.35rem' : '0',
            border: `${portrait.borderWidth}px solid ${portrait.borderColor}`,
            boxShadow: portrait.shadow ? `0 ${portrait.shadow / 2}px ${portrait.shadow * 1.6}px rgba(0,0,0,.34)` : 'none',
            transform: `rotate(${portrait.rotation}deg)`,
          }}
        >
          {failedPortraitUrl !== portraitUrl && (
            <img src={portraitUrl} alt="" draggable={false} style={portraitImageStyle}
              onError={() => setFailedPortraitUrl(portraitUrl ?? null)} />
          )}
          {failedPortraitUrl === portraitUrl && (
            <span className="aew-startup-stage__image-error" role="status">
              {language === 'ar' ? 'تعذر عرض الصورة. اختر ملف صورة صالحًا.' : 'Image could not be displayed. Choose a valid image file.'}
            </span>
          )}
          <span className="aew-startup-stage__portrait-overlay" style={{ backgroundColor: portrait.overlayColor, opacity: portrait.overlayOpacity / 100 }} />
          {selected && <span className="aew-startup-stage__selection-tag">{labels[id][language]}</span>}
        </div>
      );
    }

    const layer = design.texts[id];
    if (!layer.visible) return null;
    const text = language === 'ar' ? layer.textAr : layer.textEn;
    if (!text) return null;
    return (
      <div
        key={id}
        {...interactiveProps}
        className={`aew-startup-stage__text${selected ? ' is-selected' : ''}${interactive ? ' is-interactive' : ''}`}
        dir={layer.direction === 'auto' ? 'auto' : layer.direction}
        lang={language}
        style={{
          left: `${layer.x}%`,
          top: `${layer.y}%`,
          width: `${layer.width}%`,
          maxHeight: `${100 - layer.y}%`,
          color: layer.color,
          textAlign: layer.alignment,
          fontFamily: layer.fontFamily === 'serif' ? 'var(--app-font-serif, serif)' : layer.fontFamily === 'mono' ? 'var(--app-font-mono, monospace)' : 'var(--app-font-sans, sans-serif)',
          fontSize: `calc(${layer.fontSize} * .078125cqw)`,
          fontWeight: layer.fontWeight,
          letterSpacing: `${layer.letterSpacing}px`,
          lineHeight: layer.lineHeight,
        }}
      >
        {text}
        {selected && <span className="aew-startup-stage__selection-tag">{labels[id][language]}</span>}
      </div>
    );
  };

  return (
    <div className={`aew-startup-stage-shell aew-startup-stage-shell--${mode} ${className}`}>
      <div
        ref={stageRef}
        className="aew-startup-stage"
        style={stageStyle}
        onPointerMove={handlePointerMove}
      >
        {bg.kind === 'image' && backgroundUrl && failedBackgroundUrl !== backgroundUrl && (
          <img className="aew-startup-stage__background-image" src={backgroundUrl} alt="" draggable={false}
            style={backgroundImageStyle} onError={() => setFailedBackgroundUrl(backgroundUrl)} />
        )}
        <div className="aew-startup-stage__pattern" aria-hidden="true" />
        {bg.overlayOpacity > 0 && (
          <div className="aew-startup-stage__background-overlay" style={{ backgroundColor: bg.overlayColor, opacity: bg.overlayOpacity / 100 }} />
        )}
        {design.layerOrder.map(renderElement)}
        {loading && (
          <div className="aew-startup-stage__loader" aria-label={language === 'ar' ? 'جارٍ التحميل' : 'Loading'}>
            <span className="aew-startup-stage__loader-ring" aria-hidden="true">
              <i />
              <i />
            </span>
          </div>
        )}
        <span className="aew-startup-stage__sr-only">{TEXT_ORDER.length} layers</span>
      </div>
    </div>
  );
}

export default StartupSplashStage;
