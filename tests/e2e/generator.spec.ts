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

test('reviews nested columns, dictionary values and GET paths before generating', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/examples/generator');
  const form = page.locator('.generator');
  const save = form.getByRole('button', { name: '下载配置' });
  await form.getByRole('button', { name: '试用订单 OpenAPI' }).click();
  await expect(form.locator('.example-query')).toContainText('GET /orders?page=1&size=20');
  await expect(form.getByText('lines', { exact: true })).toBeVisible();
  const preview = form.locator('.preview');
  await expect(preview).toContainText('Mina');
  await expect(preview).toContainText('¥1,290.50');
  await expect(preview).toContainText('2026-04-18 12:30:00');
  const count = form.getByRole('checkbox', { name: '仅显示数组数量 · lines_count' });
  await expect(count).not.toBeChecked();
  await expect(preview).not.toContainText('lines 数量');
  await count.check();
  await expect(preview).toContainText('lines 数量');
  await expect(preview.locator('tbody td:last-child')).toHaveText(['1', '0']);
  await expect(form.getByRole('textbox', { name: '查询参数 lines_count' })).toBeDisabled();
  await expect(form.getByRole('checkbox', { name: '可编辑 lines_count' })).toBeDisabled();
  await count.uncheck();
  await expect(preview).not.toContainText('lines 数量');
  await count.check();
  const customer = form.getByRole('checkbox', { name: '纳入字段 customer.name' });
  await customer.uncheck();
  await expect(preview).not.toContainText('Mina');
  await customer.check();
  await expect(preview).toContainText('Mina');
  await form.getByRole('checkbox', { name: '纳入字段 note' }).uncheck();
  await form.locator('.fields tr').filter({ hasText: 'status' }).locator('.ant-select').click();
  await page.locator('.ant-select-dropdown:visible').getByText('字典', { exact: true }).click();
  await expect(save).toHaveCount(0);
  await form.locator('.kind .ant-select-auto-complete input').fill('order_status');
  await expect(preview).toContainText('已支付');
  const pending = page.waitForEvent('download');
  await save.click();
  const data = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
  expect(data).toMatchObject({
    endpoint: '/orders',
    writes: false,
    list: 'records',
    total: 'total',
  });
  expect(data.fields).toContainEqual(
    expect.objectContaining({ name: 'status', dict: 'order_status', filter: 'status' }),
  );
  expect(data.fields).toContainEqual(
    expect.objectContaining({ path: 'customer.name', edit: false }),
  );
  expect(data.fields).not.toContainEqual(expect.objectContaining({ name: 'note' }));
  expect(data.rows[1]).not.toHaveProperty('note');
  expect(data.fields).toContainEqual(
    expect.objectContaining({
      name: 'lines_count',
      path: 'lines.length',
      count: true,
      edit: false,
      filter: '',
    }),
  );
  expect(data.rows[0]).toHaveProperty('lines_count', 1);
  expect(data.rows[1]).toHaveProperty('lines_count', 0);
  expect(JSON.stringify(data)).not.toContain('S01');
  await form.locator('.controls .ant-select').click();
  await page
    .locator('.ant-select-dropdown:visible .ant-select-item-option-content')
    .filter({ hasText: '/returns' })
    .click();
  await expect(save).toHaveCount(0);
  await form.getByRole('button', { name: '识别字段' }).click();
  await expect(form.locator('.example-query')).toContainText('→ rows[] · total');
  await expect(form.getByRole('textbox', { name: '枚举（逗号分隔） status' })).toHaveValue(
    'received,refunded',
  );
  await expect(preview).toContainText('2026-04-23');
  await expect(save).toBeVisible();
});

test('keeps OpenAPI mapping usable on mobile and handles invalid input', async ({ page }) => {
  await signIn(page, 'admin');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples/generator');
  const form = page.locator('.generator');
  const input = form.getByRole('textbox', { name: '接口样例' });
  const parse = form.getByRole('button', { name: '识别字段' });
  await input.fill('{');
  await parse.click();
  await expect(form.getByRole('status')).toContainText('JSON 格式有误');
  await input.fill(JSON.stringify({ openapi: '3.0.0', paths: { '/orders/{id}': { get: {} } } }));
  await parse.click();
  await expect(form.getByRole('status')).toContainText('未找到可用的 GET 接口');
  await input.fill(JSON.stringify({ data: { list: [{ id: 1 }, { id: 1 }], total: 2 } }));
  await parse.click();
  await expect(form.getByText(/请检查样例中的空值/)).toBeVisible();
  const imageRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/buyer.jpg')) imageRequests.push(request.url());
  });
  await input.fill(
    JSON.stringify({
      openapi: '3.0.0',
      paths: {
        '/api/purchases': {
          get: {
            responses: {
              '200': {
                content: {
                  'application/json': {
                    example: {
                      items: [{ id: 2, buyer: 'Mina', avatar: '/buyer.jpg', paid: true }],
                      total: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  );
  await expect(form.locator('.controls .ant-select')).toContainText('/purchases');
  await parse.click();
  await expect(form.locator('.preview')).toContainText('Mina');
  await expect(form.locator('.preview')).toContainText('图片 · /buyer.jpg');
  await expect(form.locator('.preview')).toContainText('是');
  expect(imageRequests).toHaveLength(0);
  expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});
