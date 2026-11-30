# IME Regression Kit

Exercise text composition in a Playwright Chromium test. The library sends pre-edit updates through Chromium's input pipeline, commits the candidate, and returns the observed DOM events and final text. Capture one sample from a physical keyboard using the included local recorder.

A chat composer often submits on Enter. The Enter used to confirm an input-method candidate can reach that same handler. The included browser suite demonstrates both a premature send and a guarded composer.

## Run locally

From a source checkout with Node.js 22+:

```sh
npm ci
npx playwright install chromium
npm test
```

On Linux CI, use `npx playwright install --with-deps chromium`. Run `npm pack` to build an installable tarball. In your application's test project, install that tarball and Playwright. CI exercises the pinned Playwright version in the lockfile.

## Use in a browser test

```js
import { test, expect } from '@playwright/test';
import { compose, presets } from '@xixn2/ime-regression-kit';

test('Hangul confirmation preserves the draft', async ({ page }) => {
  await page.goto('/chat');
  const draft = page.getByRole('textbox', { name: 'Message' });
  const result = await compose(draft, presets.hangul, { enterDuringComposition: true });
  expect(result.value).toBe('한');
  await expect(page.getByTestId('sent-message')).toHaveCount(0);

  await draft.press('Enter');
  await expect(page.getByTestId('sent-message')).toHaveCount(1);
});
```

Supply your app's locators. `presets.kana` commits 日本 and `presets.pinyin` commits 你好. The presets are illustrative composition sequences. A custom sequence is `{ updates: ['ㅎ', '하', '한'], commit: '한' }`. The optional Enter probe sends a keydown and keyup during active composition. Use the observed event list to diagnose a failure.

## Record one native composition

Open `examples/record.html` from this checkout. Enter the OS, browser and input method, press **Start a new recording**, type a sample word and confirm a single candidate. **Download JSON** saves the composition events. The recorder listens only to its sample input and keeps the data on the page.

```js
import { readFile } from 'node:fs/promises';
import { fromCapture, compose } from '@xixn2/ime-regression-kit';

const capture = JSON.parse(await readFile('ime-recording.json', 'utf8'));
await compose(page.getByRole('textbox'), fromCapture(capture));
```

The importer extracts nonempty updates and the committed text, and rejects cancelled, unfinished or concatenated recordings. Chromium generates the replay's events. The replay does not reproduce OS candidate UI, recorded event timing, Safari/WebKit ordering or mobile keyboard behavior.

## Supported targets

Use an enabled, writable, main-frame text input, textarea or contenteditable host in a Chromium browser. Password fields, iframes and shadow-root targets are outside the supported set. Keep one composition active per page. If an app replaces or blurs the target, the driver aborts subsequent updates. Chromium can finish the update already in flight.

For an issue, include a minimal input handler, browser and OS versions, keyboard name, expected committed text and observed events from a sample word. Run `npm run lint && npm run typecheck && npm test` before submitting a change.

[Chromium input protocol](https://chromedevtools.github.io/devtools-protocol/tot/Input/) · [MIT license](LICENSE)
