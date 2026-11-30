# IME Regression Kit

[English](README.md) · 한국어

채팅창이나 편집기에서 한글·일본어·중국어 입력을 확정할 때 마지막 글자가 사라지거나 메시지가 먼저 전송되는 문제를 Playwright로 재현합니다. 조합하는 동안의 이벤트와 최종 문자열, 사용한 드라이버를 테스트 결과로 받습니다. 실제 키보드에서 발생한 조합 한 건을 기록해 테스트에 다시 쓸 수도 있습니다.

## 소스 받기와 설치

아래 예제를 따라 하려면 저장소를 복제하고 해당 폴더로 이동하세요.

```sh
git clone https://github.com/Xixn2/ime-regression-kit.git
cd ime-regression-kit
```

다른 프로젝트에서 쓰려면 [Releases](https://github.com/Xixn2/ime-regression-kit/releases)에서 `xixn2-ime-regression-kit-0.2.0.tgz` 파일을 받은 뒤 내려받은 폴더에서 다음 명령을 실행하세요. npm 패키지를 사용하려면 Node.js 22 이상이 필요합니다.

```sh
npm install ./xixn2-ime-regression-kit-0.2.0.tgz
```

## 빈 입력창에서 한 글자 조합하기

릴리스 패키지를 설치한 프로젝트에서 `npm install -D playwright@1.65.1`과 `npx playwright install chromium`을 실행하세요. 아래 내용을 `smoke.mjs`로 저장한 뒤 `node smoke.mjs`를 실행하면 Chromium 프로토콜을 쓸 때 `chromium-cdp 한`이 출력됩니다.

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

## 채팅창에서 Enter 처리 검사하기

다음은 `@playwright/test`를 사용하는 앱의 예제입니다. 페이지 주소, 입력창의 접근성 이름, 전송된 메시지의 테스트 ID를 자신의 앱에 맞게 바꾸세요.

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

첫 번째 Enter는 조합을 확정하므로 초안에는 `한`이 남고 전송 건수는 0이어야 합니다. 조합이 끝난 뒤 다시 Enter를 누르면 한 건이 전송됩니다. `presets.kana`는 `日本`, `presets.pinyin`은 `你好`를 확정합니다. 직접 정의하려면 `{ updates: ['ㅎ', '하', '한'], commit: '한' }` 형식을 쓰세요.

## 실제 키보드 기록과 재생

릴리스 파일 `recorder.html` 또는 소스의 `examples/record.html`을 여세요. 휴대폰에서는 정적 웹 서버에 올린 파일의 주소로 접속하세요. 운영체제·브라우저·입력기 이름을 적고 **Start a new recording**을 누른 뒤 한 단어를 입력해 후보를 한 번 확정하세요. **Download JSON**을 누르거나 화면의 JSON을 복사하세요. 기록은 이 페이지의 예제 입력창에만 남습니다.

```js
import { readFile } from 'node:fs/promises';
import { fromCapture, compose } from '@xixn2/ime-regression-kit';

const capture = JSON.parse(await readFile('ime-recording.json', 'utf8'));
await compose(page.getByRole('textbox'), fromCapture(capture));
```

`fromCapture`는 완성된 조합 한 건의 중간 입력과 확정 문자열을 읽습니다. 중간 조합 이벤트를 제공하지 않는 키보드에서는 재생 가능한 표본을 만들 수 없습니다.

## 드라이버 선택

| `driver` | 동작 |
| --- | --- |
| `auto` | 기본값. Chromium CDP를 사용할 수 있으면 선택하고, 그 밖에는 DOM 이벤트로 재생합니다. `result.driver`로 실제 경로를 확인하세요. |
| `chromium-cdp` | Chromium 입력 프로토콜로 조합합니다. 지원되는 Chromium 세션과 메인 프레임의 입력 대상이 필요합니다. |
| `dom-events` | 선택 범위를 바꾸면서 조합·입력 이벤트와 선택한 Enter 이벤트를 보냅니다. Chromium·Firefox·WebKit에서 앱의 핸들러를 검사할 수 있습니다. |

입력 가능한 텍스트 필드, textarea, contenteditable에서 쓸 수 있습니다. DOM 재생에는 선택할 수 있는 텍스트 범위가 필요합니다. 한 페이지에서 한 번에 한 조합을 재생하며, 입력 요소를 기다리는 기본 시간은 10초입니다. `timeout`으로 바꿀 수 있습니다. DOM 합성 이벤트의 `isTrusted`는 `false`입니다. OS 후보창, 실제 키보드별 이벤트 순서와 기본 동작은 해당 기기에서 확인하세요.

## 소스에서 테스트하기

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
npm run test:browser
```

Linux CI에서는 `npx playwright install --with-deps chromium firefox webkit`로 시스템 의존성도 설치하세요. `npm pack`은 설치용 압축 파일을 만듭니다. 문제를 제보할 때는 최소 입력 핸들러, OS·브라우저 버전, 키보드 이름, 기대한 문자열과 한 단어의 이벤트 기록을 함께 적어 주세요.

[MIT 라이선스 원문](LICENSE) · [한국어 참고 번역](LICENSE.ko.md)
