import './_group.css';
import './startup-splash.css';
import { StartupSplashPreview } from './_StartupSplashPreview';

if (typeof document !== 'undefined') document.documentElement.dataset.aewTheme = 'light';

export function Current() {
  return <StartupSplashPreview />;
}
