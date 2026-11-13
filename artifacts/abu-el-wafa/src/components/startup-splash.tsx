import { useEffect, useState } from 'react';
import { useSettings } from '@/lib/settings';
import './startup-splash.css';

const SPLASH_DURATION = 2600;

export function StartupSplash() {
  const { language, t } = useSettings();
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setLeaving(true), reducedMotion ? 900 : SPLASH_DURATION);
    const finishTimer = window.setTimeout(() => setVisible(false), reducedMotion ? 980 : SPLASH_DURATION + 430);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter') setLeaving(true);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(finishTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setVisible(false), 430);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (!visible) return null;

  return (
    <div className={`startup-splash${leaving ? ' startup-splash--leaving' : ''}`}>
      <section
        aria-label={t('استوديو ابوالوفا', 'Abu El Wafa Studio')}
        aria-modal="true"
        className="startup-splash__panel"
        dir="ltr"
        role="dialog"
      >
        <div className="startup-splash__portrait-wrap" aria-hidden="true">
          <img
            className="startup-splash__portrait"
            src={`${import.meta.env.BASE_URL}branding/portrait-crop.webp`}
            alt=""
          />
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
            {t('مساحة هادئة للشرح، والقراءة، وإضافة الملاحظات على ملفاتك التعليمية.', 'A focused workspace for teaching, reading, and annotating your study materials.')}
          </p>
          <div className="startup-splash__footer">
            <span className="startup-splash__local">
              <span aria-hidden="true" className="startup-splash__local-mark">◆</span>
              {t('ملفاتك وملاحظاتك تبقى على جهازك', 'Your files and notes stay on this device')}
            </span>
            <button
              className="startup-splash__enter"
              onClick={() => setLeaving(true)}
              type="button"
            >
              <span dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>{t('ابدأ العمل', 'Get started')}</span>
              <span aria-hidden="true" className="startup-splash__arrow">{language === 'ar' ? '←' : '→'}</span>
            </button>
          </div>
        </div>
        <span className="startup-splash__index" aria-hidden="true">01 / STUDIO</span>
      </section>
    </div>
  );
}
