import { expect, test } from '@playwright/test';

import { signIn } from './helpers/signIn';

test('keeps the query and hash when restoring a dynamic route and refreshing its tab', async ({
  page,
}) => {
  await signIn(page, 'admin');
  const target = '/examples/form?tag=first&tag=second#username';
  await page.goto(target);

  const username = page.locator('#main-content').getByPlaceholder('请输入用户名');
  await username.fill('demo-draft');
  await expect(page).toHaveURL(target);

  await page.locator('.tab-actions button:has(.anticon-reload)').click();
  await expect(username).toHaveValue('');
  await expect(page).toHaveURL(target);
});
