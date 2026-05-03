import { test, expect } from '@playwright/test';
test('mobile flow', async ({ page }) => {await page.goto('/'); await page.getByLabel('Source input').fill('explain recursion for beginner in bullets'); await expect(page.getByText('Rewrite Preview')).toBeVisible(); await page.getByLabel('Save').click(); await expect(page.getByText('Presets')).toBeVisible();});
