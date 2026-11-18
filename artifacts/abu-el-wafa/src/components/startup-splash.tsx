import { useEffect, useState } from 'react';
import { useSettings } from '@/lib/settings';
import { hexToRgba } from '@/lib/theme-appearance';
import './startup-splash.css';

const SPLASH_DURATION = 2300;
const SPLASH_FADE_DURATION = 300;

export function StartupSplash() {
  const {
    language, t, startupCaptionAr, startupCaptionEn, startupPortraitUrl,
    startupPortraitAdjustments, startupPortraitOverlay,
  } = useSettings();
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reducedMotion ? 120 : SPLASH_DURATION;
    const fadeDuration = reducedMotion ? 0 : SPLASH_FADE_DURATION;
    const timer = window.setTimeout(() => setLeaving(true), duration);
    const finishTimer = window.setTimeout(() => setVisible(false), duration + fadeDuration);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(finishTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className={`startup-splash${leaving ? ' startup-splash--leaving' : ''}`}>
      <section
        aria-label={t('استوديو ابوالوفا', 'Abu El Wafa Studio')}
        className="startup-splash__panel"
        dir="ltr"
      >
        <div className="startup-splash__portrait-wrap" aria-hidden="true">
          <img
            className="startup-splash__portrait"
            src={startupPortraitUrl ?? `${import.meta.env.BASE_URL}branding/portrait-crop.webp`}
            alt=""
            style={{
              objectFit: startupPortraitAdjustments.fit === 'original' ? 'none' : startupPortraitAdjustments.fit,
              objectPosition: `${startupPortraitAdjustments.x}% ${startupPortraitAdjustments.y}%`,
              transform: `scale(${startupPortraitAdjustments.zoom / 100})`,
              transformOrigin: `${startupPortraitAdjustments.x}% ${startupPortraitAdjustments.y}%`,
              opacity: startupPortraitAdjustments.opacity / 100,
              filter: `saturate(.82) contrast(.97) brightness(${startupPortraitAdjustments.brightness / 100}) blur(${startupPortraitAdjustments.blur}px)`,
            }}
          />
          <span className="startup-splash__portrait-adjustment" aria-hidden="true"
            style={{ backgroundColor: hexToRgba(startupPortraitAdjustments.overlayColor, startupPortraitOverlay) }} />
          <span className="startup-splash__portrait-caption">{t('استوديو ابوالوفا', 'Abu El Wafa Studio')}</span>
        </div>

        <div className="startup-splash__content">
          <div className="startup-splash__eyebrow">
            <span className="startup-splash__status-dot" />
            WORKSPACE · OFFLINE
          </div>
          <div className="startup-splash__name-lockup">
            <h1 className="startup-splash__arabic" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
              {language === 'ar' ? 'دكتور عبدالرحمن ابوالوفا' : 'Dr. Abdulrahman Abu El Wafa'}
            </h1>
            <p className="startup-splash__product">Abu El Wafa Studio</p>
          </div>
          <div className="startup-splash__rule" />
          <p className="startup-splash__description" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
            {t(startupCaptionAr, startupCaptionEn)}
          </p>
          <div className="startup-splash__footer">
            <span className="startup-splash__local">
              <span aria-hidden="true" className="startup-splash__local-mark">◆</span>
              {t('ملفاتك وملاحظاتك تبقى على جهازك', 'Your files and notes stay on this device')}
            </span>
          </div>
        </div>
        <span className="startup-splash__index" aria-hidden="true">01 / STUDIO</span>
      </section>
    </div>
  );
}
