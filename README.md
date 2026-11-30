# IME Regression Kit

English · [한국어](README.ko.md)

Exercise text composition in Chromium, Firefox and WebKit. Choose a Chromium input-protocol driver or a portable DOM event driver. Each call returns the driver used, observed events and final text. Capture one sample from a physical keyboard using the included local recorder.

A chat composer often submits on Enter. The Enter used to confirm an input-method candidate can reach that same handler. The included browser suite demonstrates both a premature send and a guarded composer.

## Get the source or install a release

To run the examples below, clone the repository and work from its root.

```sh
git clone https://github.com/Xixn2/ime-regression-kit.git
cd ime-regression-kit
```

To install the packaged tool in another project, download `xixn2-ime-regression-kit-0.2.0.tgz` from [Releases](https://github.com/Xixn2/ime-regression-kit/releases) and run this command in the download directory. The npm package requires Node.js 22 or later.

```sh
npm install ./xixn2-ime-regression-kit-0.2.0.tgz
```

## Run one composition without an application

After installing the release tarball in your project, run `npm install -D playwright@1.65.1` and `npx playwright install chromium`. Save the following as `smoke.mjs` in that project and run `node smoke.mjs`. With the Chromium protocol driver it prints `chromium-cdp 한`.

```js
import { chromium } from 'playwright';
import { compose, presets } from '@xixn2/ime-regression-kit';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<textarea></textarea>');
  const result = await compose(page.locator('textarea'), presets.hangul);
  console.log(result.driver, result.value);
} finally {
  await browser.close();
}
```

## Run locally

From a source checkout with Node.js 22+:

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
npm run test:browser
```

On Linux CI, use `npx playwright install --with-deps chromium firefox webkit`. Run `npm pack` to build an installable tarball. In your application's test project, install that tarball and Playwright. CI exercises the pinned Playwright version in the lockfile.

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

Open the standalone `dist/recorder.html` from the package or `examples/record.html` from this checkout. On a phone or tablet, open its URL on your static host. Enter the OS, browser and input method, press **Start a new recording**, type a sample word and confirm a single candidate. Copy the displayed JSON or use **Download JSON** to save the events. The recorder listens only to its sample input and keeps the data on the page.

```js
import { readFile } from 'node:fs/promises';
import { fromCapture, compose } from '@xixn2/ime-regression-kit';

const capture = JSON.parse(await readFile('ime-recording.json', 'utf8'));
await compose(page.getByRole('textbox'), fromCapture(capture));
```

The importer extracts the observed updates and committed text from one complete composition. A browser or keyboard that exposes no pre-edit sequence cannot supply that recording. Use a sample word and the actual keyboard when validating a device.

## Replay modes

| `driver` option | What the test exercises |
| --- | --- |
| `auto` (default) | Uses Chromium CDP where available, otherwise DOM replay. Inspect `result.driver` to record the backend. |
| `chromium-cdp` | Sends pre-edit updates via the browser input protocol. Requires a supported Chromium session and a main-frame target. |
| `dom-events` | Replaces the current selection and dispatches synthetic composition, input and optional Enter events. Checks application handler logic on Firefox, WebKit or Chromium. |

Use a writable text field, textarea or contenteditable host. DOM replay requires a selectable text range. A page can have one active composition. The locator wait defaults to 10 seconds and can be changed with `timeout`. The driver checks focus before applying subsequent updates. The browser can finish an update already in flight.

Synthetic events have `isTrusted === false`. Native OS candidate windows, default key behavior, keyboard-specific ordering and IMEs that commit without composition events require testing with the actual OS keyboard. A passing automation case applies to the indicated driver.

For an issue, include a minimal input handler, browser and OS versions, keyboard name, expected committed text and observed events from a sample word. Run `npm run lint && npm run typecheck && npm test` before submitting a change.

[Chromium input protocol](https://chromedevtools.github.io/devtools-protocol/tot/Input/) · [MIT license](LICENSE) · [한국어 라이선스 안내](LICENSE.ko.md)
