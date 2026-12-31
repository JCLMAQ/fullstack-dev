import { test, expect } from '@playwright/test';

test('returns to the translated client welcome page after cancelling login', async ({
  page,
}) => {
  await page.goto('/');
  const language = page.getByRole('combobox');
  await language.selectOption('fr');
  const heading = page.getByRole('heading', { name: 'Espace client' });
  await expect(heading).toBeVisible();
  await page.getByRole('link', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.locator('lib-welcome lib-login')).toBeVisible();
  await expect(page.locator('lib-header')).toHaveCount(0);
  await expect(language).toHaveValue('fr');
  await expect(page.locator('.landscape')).toBeVisible();
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(language).toHaveValue('fr');
  await expect(heading).toBeVisible();
});
