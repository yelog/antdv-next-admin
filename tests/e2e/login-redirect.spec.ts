import { expect, test } from '@playwright/test';

import { signIn } from './helpers/signIn';

test('returns to the requested generator with repeated query values and a hash after login', async ({
  page,
}) => {
  const target = '/examples/generator?tag=first&tag=second&filter=a%26b#fields';
  await signIn(page, 'admin', target);
  const sample = page.getByRole('button', { name: '试用订单 OpenAPI' });
  await expect(sample).toBeVisible();
  await page.reload();
  await expect(sample).toBeVisible();
  await expect(page).toHaveURL(target);
});

test('returns to a basic page without leaving login in the browser history', async ({ page }) => {
  await page.goto('/404');
  await expect(page.getByText('抱歉，您访问的页面不存在')).toBeVisible();
  await signIn(page, 'admin', '/profile?from=link#contact');
  await page.goBack();
  await expect(page).toHaveURL('/404');
});

test('keeps a missing page under a known dynamic route public', async ({ page }) => {
  const target = '/examples/no-such-page';
  await page.goto(target);
  await expect(page.getByText('抱歉，您访问的页面不存在')).toBeVisible();
  await expect(page).toHaveURL(target);
  await expect(page.locator('.sidebar-menu')).toHaveCount(0);
});

test('keeps a permission-filtered link unavailable after signing in as a regular user', async ({
  page,
}) => {
  await signIn(page, 'user', '/organization/user');
  await expect(page.getByText('抱歉，您访问的页面不存在')).toBeVisible();
  const sidebar = page.locator('.sidebar-menu');
  await expect(sidebar.getByRole('menuitem', { name: /工作台/ })).toBeVisible();
  await expect(sidebar.getByRole('menuitem', { name: /组织权限/ })).toHaveCount(0);
  await expect(page).toHaveURL('/organization/user');
});
