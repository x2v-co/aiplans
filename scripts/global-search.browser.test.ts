import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';

// SEARCH_TEST_BASE_URL=http://localhost:3281 node --import tsx --test scripts/global-search.browser.test.ts
const baseUrl = process.env.SEARCH_TEST_BASE_URL;

test('global search covers the viewport and dismisses without navigating', { skip: !baseUrl }, async t => {
  const browser = await chromium.launch({ channel: process.env.SEARCH_TEST_CHANNEL });
  try {
    for (const mobile of [false, true]) {
      const locale = mobile ? 'en' : 'zh';
      await t.test(mobile ? 'touch' : 'desktop', async () => {
        const viewport = mobile ? { width: 390, height: 844 } : { width: 1512, height: 862 };
        const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
        page.setDefaultTimeout(5000);
        await page.route('**/api/search-index', route => route.fulfill({
          json: { models: [{ name: 'Test', slug: 'test' }], plans: [], providers: [] },
        }));
        await page.goto(`${baseUrl}/${locale}`, { waitUntil: 'networkidle' });
        const url = page.url();
        const trigger = page.getByRole('button', { name: mobile ? 'Search' : '搜索', exact: true }).first();
        const dialog = page.getByRole('dialog', { name: /搜索模型|Search models/ });
        const close = dialog.getByRole('button', { name: mobile ? 'close' : '关闭', exact: true }).first();
        const input = dialog.getByRole('searchbox');
        const dismissed = async () => {
          await dialog.waitFor({ state: 'hidden' });
          await page.waitForFunction(() => document.body.style.overflow !== 'hidden');
          assert.equal(page.url(), url);
        };

        await trigger.click();
        await dialog.waitFor();
        const bounds = await dialog.boundingBox();
        assert.ok(bounds && bounds.x === 0 && bounds.y === 0);
        assert.ok(bounds.width >= viewport.width && bounds.height >= viewport.height);
        if (mobile) await page.touchscreen.tap(100, 650);
        else await page.mouse.click(100, 650);
        await dismissed();

        await trigger.click();
        await input.fill('Test');
        await dialog.getByText('Test', { exact: true }).waitFor();
        await input.press('Escape');
        await dismissed();

        await page.keyboard.press('Control+k');
        assert.equal(await input.inputValue(), '');
        await close.focus();
        await page.keyboard.press('Escape');
        await dismissed();

        await trigger.click();
        if (mobile) await close.tap();
        else await close.click();
        await dismissed();
        if (!mobile) {
          assert.ok(await trigger.evaluate(button => document.activeElement === button));
          await trigger.click();
          await dialog.getByRole('button', { name: /esc/i }).click();
          await dismissed();
        }
        await page.close();
      });
    }
  } finally {
    await browser.close();
  }
});
