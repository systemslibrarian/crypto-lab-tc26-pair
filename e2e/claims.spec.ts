import { streebog256 } from '@li0ard/streebog';
import { expect, test } from '@playwright/test';

const encoder = new TextEncoder();

function concatenate(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function expectedTeachingRoot(message: string): string {
  const labels = ['FORS root', 'WOTS+C key', 'auth node A', 'auth node B'];
  const leaves = labels.map((label, index) => streebog256(concatenate(
    Uint8Array.of(0, index),
    encoder.encode(label),
    Uint8Array.of(0),
    encoder.encode(message),
  )));
  const parent = (left: Uint8Array, right: Uint8Array, level: number, index: number) =>
    streebog256(concatenate(Uint8Array.of(1, level, index), left, right));
  return Array.from(
    parent(parent(leaves[0], leaves[1], 1, 0), parent(leaves[2], leaves[3], 1, 1), 2, 0),
    (value) => value.toString(16).padStart(2, '0'),
  ).join('');
}

test('rendered cryptographic claims agree with independent inputs and failure paths', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('.');
  await expect(page.locator('#ship-kat-badge')).toHaveAttribute('data-state', 'pass', { timeout: 30_000 });
  await expect(page.locator('#panel-hypericum')).toBeHidden();
  expect(await page.locator('#panel-hypericum').evaluate((panel) => getComputedStyle(panel).display)).toBe('none');
  await expect(page.locator('#panel-mirror')).toBeHidden();
  await expect(page.locator('#ship-result')).toContainText('805,868 bytes');
  await expect(page.locator('[data-negative-claim="shipovnik-size"]')).toBeVisible();
  await expect(page.locator('[data-negative-claim="shipovnik-size"]')).toContainText('1,072,662 bytes');
  const securityNote = page.locator('[data-negative-claim="shipovnik-security"]');
  await expect(securityNote).toBeVisible();
  await expect(securityNote).toContainText('practical signature forgery in both published Shipovnik reference implementations');

  for (const challenge of [0, 1, 2]) {
    await page.locator(`[data-challenge="${challenge}"]`).click();
    await expect(page.locator('#stern-status')).toHaveAttribute('data-tone', 'pass');
  }

  await page.getByRole('button', { name: 'Test a prover without the witness' }).click();
  const outcomes = await page.locator('.branch-outcome').allTextContents();
  const opened = outcomes.filter((outcome) => outcome.endsWith('opens')).length;
  const caught = outcomes.filter((outcome) => outcome.endsWith('caught')).length;
  expect({ opened, caught }).toEqual({ opened: 2, caught: 1 });
  await expect(page.locator('#caught-probability')).toHaveText(`${caught}/3 = ${((caught / 3) * 100).toFixed(1)}%`);
  await expect(page.locator('#repeated-soundness')).toContainText(((opened / 3) ** 219).toExponential(2));
  await expect(page.locator('#repeated-soundness')).toContainText('Teaching model only');

  await page.getByRole('button', { name: 'Change one signature byte' }).click();
  await expect(page.locator('#ship-result')).toHaveAttribute('data-tone', 'fail');
  await expect(page.locator('#ship-result')).toContainText('Changed signature rejected');

  await page.reload();
  await expect(page.locator('#ship-kat-badge')).toHaveAttribute('data-state', 'pass', { timeout: 30_000 });
  const shipMessage = page.locator('#ship-message');
  await shipMessage.evaluate((input: HTMLTextAreaElement) => input.dispatchEvent(new Event('input', { bubbles: true })));
  await expect(page.locator('#ship-result')).toHaveAttribute('data-tone', 'pass');
  await shipMessage.fill('changed message');
  await expect(page.locator('#ship-result')).toHaveAttribute('data-tone', 'idle');
  await expect(page.locator('#ship-result')).toContainText('Previous verdict retired');

  await page.evaluate(() => {
    const input = document.querySelector<HTMLTextAreaElement>('#ship-message');
    const sign = document.querySelector<HTMLButtonElement>('#ship-sign');
    if (!input || !sign) throw new Error('Shipovnik controls are unavailable');
    sign.click();
    input.value = 'changed while the worker is signing';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#ship-result')).toHaveAttribute('data-tone', 'idle');
  await expect(page.locator('#ship-sign')).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('#ship-result')).toContainText('Previous verdict retired');
  await expect(page.locator('#ship-tamper')).toBeDisabled();

  await page.getByRole('button', { name: 'Derive Fiat-Shamir challenge' }).click();
  await expect(page.locator('#stern-status')).toHaveAttribute('data-tone', 'pass');
  await shipMessage.fill('changed after the Fiat-Shamir challenge');
  await expect(page.locator('#stern-status')).toHaveAttribute('data-tone', 'idle');
  await expect(page.locator('#stern-status')).toContainText('Previous Fiat-Shamir verdict retired');

  await page.getByRole('tab', { name: 'Hypericum' }).click();
  await expect(page.locator('#panel-hypericum .pane-intro')).toContainText('compresses addresses and uses its own parameter sets');
  await expect(page.locator('#hyper-kat-badge')).toHaveAttribute('data-state', 'pass', { timeout: 120_000 });
  const message = await page.locator('#hyper-message').inputValue();
  await expect(page.locator('#hyper-result')).toHaveAttribute('data-tone', 'idle');
  await expect(page.locator('#hyper-result')).toContainText('Current message unsigned');
  await expect(page.locator('#hyper-result')).toContainText('Example of Hypericum signature for parameter set m_128_20');
  await expect(page.locator('#hyper-result')).toContainText('0x00');
  expect(message).not.toContain('Example of Hypericum');
  await expect(page.locator('#hash-output')).toHaveText(expectedTeachingRoot(message));
  await expect(page.locator('[data-negative-claim="hash-reduction"]')).toBeVisible();
  await page.getByRole('button', { name: 'Change one signature byte' }).click();
  await expect(page.locator('#hyper-result')).toHaveAttribute('data-tone', 'fail');
  await expect(page.locator('#hyper-result')).toContainText('Changed signature rejected');
  await expect(page.locator('#hyper-result')).toContainText('published fixture signature');

  await page.getByRole('tab', { name: 'The Mirror' }).click();
  await expect(page.getByText('Technical Committee 26 develops cryptography standards', { exact: false })).toBeVisible();
  await expect(page.getByText('7,856 B', { exact: true })).toBeVisible();
  await expect(page.getByText('9,772 B', { exact: true })).toBeVisible();
  await expect(page.getByText('805,868 B', { exact: true })).toBeVisible();
  for (const row of await page.locator('.size-row').all()) {
    const bytes = Number((await row.locator('strong').innerText()).replace(/[^0-9]/g, ''));
    const declaredWidth = await row.locator('.bar').evaluate(bar => parseFloat((bar as HTMLElement).style.getPropertyValue('--bar-size')));
    expect(declaredWidth).toBeCloseTo(100 * Math.log(bytes / 1024) / Math.log(1_072_662 / 1024), 8);
  }
  await page.getByText('Sources and scope').click();
  await expect(page.getByRole('link', { name: 'Turchenko and Grebnev’s Hypericum paper' })).toHaveAttribute('href', 'https://doi.org/10.1007/s11416-024-00520-6');
  const noticeLink = page.getByRole('link', { name: 'BSD-2 attribution for the compiled reference code' });
  await expect(noticeLink).toHaveAttribute('href', './THIRD_PARTY_NOTICES.txt');
  const noticeResponse = await page.request.get(new URL('./THIRD_PARTY_NOTICES.txt', page.url()).href);
  expect(noticeResponse.ok()).toBe(true);
  expect(await noticeResponse.text()).toContain('Copyright (c) 2023, QApp');
});

test('an unavailable Hypericum example leaves the signing controls disabled', async ({ page }) => {
  await page.route('**/fixtures/hypericum-m-128-20.bin', route => route.fulfill({ status: 503, body: '' }));
  await page.goto('.');
  await page.getByRole('tab', { name: 'Hypericum' }).click();
  await expect(page.locator('#hyper-kat-badge')).toHaveAttribute('data-state', 'fail');
  await expect(page.locator('#hyper-result')).toContainText('Reference path unavailable');
  await expect(page.locator('#hyper-sign')).toBeDisabled();
  await expect(page.locator('#hyper-tamper')).toBeDisabled();
  await expect(page.locator('[data-negative-claim="hash-reduction"]')).not.toContainText('The fixture verifies');
});

test('keyboard signing keeps focus and ignores a repeated activation while busy', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.addInitScript(() => {
    const postMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, options) {
      if (message?.action === 'sign') {
        const { dataset } = document.documentElement;
        dataset.signRequests = String(Number(dataset.signRequests ?? 0) + 1);
      }
      Reflect.apply(postMessage, this, [message, options]);
    };
  });
  await page.goto('.');
  for (const algorithm of ['ship', 'hyper']) {
    if (algorithm === 'hyper') await page.getByRole('tab', { name: 'Hypericum' }).click();
    await expect(page.locator(`#${algorithm}-kat-badge`)).toHaveAttribute('data-state', 'pass', { timeout: 120_000 });
    await page.locator(`#${algorithm}-message`).fill(`Keyboard fixture for ${algorithm}`);
    const sign = page.locator(`#${algorithm}-sign`);
    const expectedRequests = algorithm === 'ship' ? '1' : '2';
    await sign.focus();
    const during = await sign.evaluate((button: HTMLButtonElement) => {
      button.click();
      const state = { focused: document.activeElement === button, busy: button.getAttribute('aria-busy') };
      button.click();
      return state;
    });
    expect(during).toEqual({ focused: true, busy: 'true' });
    await expect(page.locator(`#${algorithm}-result`)).toContainText('Signature accepted', { timeout: 120_000 });
    await expect(sign).toHaveAttribute('aria-busy', 'false');
    await expect(sign).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('data-sign-requests', expectedRequests);
    await page.keyboard.press('Tab');
    await expect(page.locator(`#${algorithm}-tamper`)).toBeFocused();
  }
});
