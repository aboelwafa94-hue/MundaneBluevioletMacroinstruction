import { useEffect, useState } from 'react';
import { useSettings } from '@/lib/settings';
import { StartupSplashStage } from './startup-splash-stage';
import './startup-splash.css';

const SPLASH_DURATION = 900;
const SPLASH_FADE_DURATION = 260;

export function StartupSplash() {
  const {
    language, startupSplashDesign, startupPortraitUrl, startupBackgroundUrl, startupImagesLoaded,
  } = useSettings();
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const directLink = window.location.pathname !== '/' && window.location.pathname !== '/index.html';
    const duration = reducedMotion
      ? 100
      : startupImagesLoaded
        ? directLink ? 240 : SPLASH_DURATION
        : directLink ? 800 : 1800;
    const fadeDuration = reducedMotion ? 0 : directLink ? 180 : SPLASH_FADE_DURATION;
    const timer = window.setTimeout(() => setLeaving(true), duration);
    const finishTimer = window.setTimeout(() => setVisible(false), duration + fadeDuration);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(finishTimer);
    };
  }, [visible, startupImagesLoaded]);

  if (!visible) return null;

  return (
    <div
      className={`startup-splash${leaving ? ' startup-splash--leaving' : ''}`}
      aria-label={language === 'ar' ? 'شاشة البداية' : 'Startup screen'}
      aria-hidden="true"
    >
      <StartupSplashStage
        design={startupSplashDesign}
        backgroundUrl={startupBackgroundUrl}
        portraitUrl={startupPortraitUrl ?? `${import.meta.env.BASE_URL}branding/startup-main.jpg`}
        language={language === 'ar' ? 'ar' : 'en'}
        mode="fullscreen"
        loading={!leaving}
      />
    </div>
  );
}
