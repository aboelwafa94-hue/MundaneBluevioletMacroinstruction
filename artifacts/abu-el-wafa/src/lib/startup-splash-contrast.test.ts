import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const stylesheet = new URL('../components/startup-splash.css', import.meta.url);

function lightThemeRules(css: string) {
  return [...css.matchAll(/:root\[data-aew-theme="light"\]([^{}]+)\{([^{}]+)\}/g)]
    .map(([, selector, declarations]) => ({ selector, declarations }));
}

test('startup screen light themes use readable surface colors for every text label', async () => {
  const css = await readFile(stylesheet, 'utf8');
  const rules = lightThemeRules(css);

  const panel = rules.find((rule) => rule.selector.includes('.startup-splash__panel'));
  assert.match(panel?.declarations ?? '', /background:\s*hsl\(var\(--card\)\)/);

  for (const className of [
    'startup-splash__arabic',
    'startup-splash__eyebrow',
    'startup-splash__product',
    'startup-splash__description',
    'startup-splash__local',
    'startup-splash__local-mark',
    'startup-splash__index',
  ]) {
    const rule = rules.find((candidate) => candidate.selector.includes(`.${className}`));
    assert.match(
      rule?.declarations ?? '',
      /color:\s*hsl\(var\(--card-foreground\)\)/,
      `${className} stays readable on every configured light surface`,
    );
  }

  const portraitCaption = css.match(/\.startup-splash__portrait-caption\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(portraitCaption, /background:\s*hsl\(220 43% 7% \/ \.82\)/);
  assert.match(portraitCaption, /color:\s*hsl\(40 35% 94%\)/);

  const indexLabel = css.match(/\.startup-splash__index\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(indexLabel, /color:\s*hsl\(40 30% 88% \/ \.65\)/);
});
