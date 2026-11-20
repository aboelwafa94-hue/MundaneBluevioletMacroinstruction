import './_group.css';
import './startup-splash.css';
import './ContrastFix.css';
import { StartupSplashPreview } from './_StartupSplashPreview';

if (typeof document !== 'undefined') document.documentElement.dataset.aewTheme = 'light';

export function ContrastFix() {
  return <StartupSplashPreview />;
}
