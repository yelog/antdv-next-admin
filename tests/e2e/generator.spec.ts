import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { signIn } from './helpers/signIn';

test('previews the module, requires a fresh mapping and downloads only the reviewed contract', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/examples/generator');
  const form = page.locator('.generator');
  const save = form.getByRole('button', { name: '下载配置' });
  const parse = form.getByRole('button', { name: '识别字段' });
  const input = form.getByRole('textbox', { name: '接口样例' });
  await expect(form.locator('details')).toHaveCount(6);
  await expect(form.getByText('alpha', { exact: true })).toBeVisible();
  await expect(form.locator('code').first()).toContainText('system.assetAlias.delete');
  await input.fill('{"data":{}}');
  await expect(save).toHaveCount(0);
  await parse.click();
  await expect(form.getByRole('status')).toContainText('请检查接口路径');
  await input.fill(JSON.stringify({ data: { records: [{ id: 'a1', name: 'device' }], total: 1 } }));
  await parse.click();
  await expect(form.locator('code').first()).toHaveText(
    '/system/asset-alias · system.asset-alias.view',
  );
  await expect(form.locator('details')).toHaveCount(6);
  const pending = page.waitForEvent('download');
  await save.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('asset-alias.json');
  const data = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(data).toMatchObject({
    writes: false,
    list: 'records',
    total: 'total',
    rows: [{ id: 'a1', name: 'device' }],
  });
  await form.getByRole('button', { name: '还原示例' }).click();
  await expect(form.locator('code').first()).toContainText('system.assetAlias.delete');
});
