interface StartupSplashPreviewProps {
  className?: string;
}

export function StartupSplashPreview({ className = '' }: StartupSplashPreviewProps) {
  return (
    <div className={`startup-splash ${className}`.trim()}>
      <section
        aria-label="استوديو ابوالوفا"
        className="startup-splash__panel"
        dir="ltr"
      >
        <div className="startup-splash__portrait-wrap" aria-hidden="true">
          <img
            className="startup-splash__portrait"
            src="/__mockup/images/startup-portrait.webp"
            alt=""
            style={{
              objectFit: 'contain',
              objectPosition: '50% 50%',
              transform: 'scale(1)',
              transformOrigin: '50% 50%',
              opacity: 1,
              filter: 'saturate(.82) contrast(.97) brightness(1) blur(0px)',
            }}
          />
          <span
            className="startup-splash__portrait-adjustment"
            aria-hidden="true"
            style={{ backgroundColor: 'rgba(7, 17, 29, 0)' }}
          />
          <span className="startup-splash__portrait-caption">استوديو ابوالوفا</span>
        </div>

        <div className="startup-splash__content">
          <div className="startup-splash__eyebrow">
            <span className="startup-splash__status-dot" />
            WORKSPACE · OFFLINE
          </div>
          <div className="startup-splash__name-lockup">
            <h1 className="startup-splash__arabic" dir="rtl" lang="ar">
              دكتور عبدالرحمن ابوالوفا
            </h1>
            <p className="startup-splash__product">Abu El Wafa Studio</p>
          </div>
          <div className="startup-splash__rule" />
          <p className="startup-splash__description" dir="rtl" lang="ar">
            مساحة هادئة للشرح، والقراءة، وإضافة الملاحظات على ملفاتك التعليمية.
          </p>
          <div className="startup-splash__footer">
            <span className="startup-splash__local">
              <span aria-hidden="true" className="startup-splash__local-mark">◆</span>
              ملفاتك وملاحظاتك تبقى على جهازك
            </span>
          </div>
        </div>
        <span className="startup-splash__index" aria-hidden="true">01 / STUDIO</span>
      </section>
    </div>
  );
}
