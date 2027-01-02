import { test, expect, type Locator, type Page } from '@playwright/test';
import { apiPost, clearTabDrafts, loginAsOwner, ownerToken, screenshot } from './helpers';
import { installAndSelectImagePreset } from './presetPreamble';

const JOURNEY = 'phrasebook-picker-scroll';
const CATEGORY = 'scrollcheck';
const VALUE_COUNT = 20;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

async function seedCategory(page: Page): Promise<void> {
	const token = await ownerToken(page);
	const created = await apiPost(page, '/api/phrasebook/categories', token, { name: CATEGORY, path: CATEGORY });
	for (let i = 0; i < VALUE_COUNT; i++) {
		await apiPost(page, '/api/phrasebook/values', token, {
			category_id: created.data.id,
			label: `value ${i}`,
			value: `value ${i}`,
			sort_order: i
		});
	}
}

async function clearEditor(page: Page): Promise<void> {
	await page.locator('.inline-chip-editor[role="textbox"]').first().click();
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.press('Backspace');
}

async function openPicker(page: Page): Promise<Locator> {
	await clearEditor(page);
	await page.keyboard.type(`#${CATEGORY}.`);
	const list = page.locator('.phrasebook-picker .picker-rows');
	await expect(list.getByRole('option')).toHaveCount(VALUE_COUNT);
	return list;
}

async function expectSelectedRowInside(list: Locator): Promise<void> {
	await expect
		.poll(() =>
			list.evaluate((el) => {
				const row = el.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
				const box = el.getBoundingClientRect();
				return row.top >= box.top - 1 && row.bottom <= box.bottom + 1;
			})
		)
		.toBe(true);
}

test('the # picker keeps the selected row in view and stays where the user scrolls it', async ({ page }) => {
	test.setTimeout(120000);
	await loginAsOwner(page);
	await clearTabDrafts(page);
	await page.setViewportSize(DESKTOP);
	await seedCategory(page);
	test.skip(!(await installAndSelectImagePreset(page)), 'No native image preset available on this instance.');

	const list = await openPicker(page);
	for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowDown');
	await expectSelectedRowInside(list);
	for (let i = 0; i < 10; i++) {
		await page.keyboard.press('ArrowUp');
		await expectSelectedRowInside(list);
	}
	await screenshot(page, JOURNEY, 'after-arrow-up');

	await openPicker(page);
	await list.hover();
	await page.mouse.wheel(0, 400);
	await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(400);

	await clearEditor(page);
	await page.setViewportSize(PHONE);
	await page.getByRole('button', { name: 'Prompt', exact: true }).click();
	await openPicker(page);
	await list.getByRole('option', { name: 'value 15' }).click({ timeout: 10000 });
	await expect(page.locator('.inline-chip-editor[role="textbox"]').first()).toContainText('value 15');
	await screenshot(page, JOURNEY, 'phone-value-picked');
});
