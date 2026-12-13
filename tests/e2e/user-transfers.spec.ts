import type { Locator, Page } from '@playwright/test';

import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { signIn } from './helpers/signIn';

async function openUsers(page: Page): Promise<Locator> {
  await signIn(page, 'admin');
  await page.goto('/organization/user');
  const list = page.locator('.user-management');
  await expect(list.getByText('共 4 条结果 · 未应用筛选')).toBeVisible();
  return list;
}

async function downloadCsv(page: Page, button: Locator): Promise<string[]> {
  const pending = page.waitForEvent('download');
  await button.click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const contents = await readFile(await download.path(), 'utf8');
  return contents
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/);
}

test('exports only the submitted username filter when the input has changed', async ({ page }) => {
  const users = await openUsers(page);
  const search = users.locator('.pro-table-search');
  const username = search.getByPlaceholder('请输入用户名');
  await username.fill('manager');
  await search.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(users.getByText('共 1 条结果 · 用户名：manager')).toBeVisible();
  await expect(users.getByRole('cell', { name: 'manager', exact: true })).toBeVisible();

  await username.fill('guest');
  const csv = await downloadCsv(page, users.getByRole('button', { name: '导出结果（1）' }));
  expect(csv).toHaveLength(2);
  expect(csv[0]).toMatch(/^"用户名","真实姓名","邮箱",/);
  expect(csv[1]).toMatch(/^"manager","Demo Manager","manager@example\.com",/);
  await expect(username).toHaveValue('guest');
});

test('imports only valid users and reports each rejected CSV row with its line and reason', async ({
  page,
}) => {
  const users = await openUsers(page);
  await users.locator('input[type="file"]').setInputFiles({
    name: 'mixed-users.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        '用户名,真实姓名,邮箱',
        'transfer_valid,有效用户,transfer@example.com',
        'transfer_duplicate,重复邮箱,transfer@example.com',
        'transfer_invalid,邮箱错误,invalid',
      ].join('\n'),
    ),
  });

  const preview = page.getByRole('dialog', { name: '导入预览' });
  await expect(preview).toContainText('待导入 1 条，失败 2 条，已导入 0 条');
  await expect(preview.getByText('文件内重复')).toBeVisible();
  await expect(preview.getByText('字段无效')).toBeVisible();
  await expect(users.getByText('共 4 条结果 · 未应用筛选')).toBeVisible();

  await preview.getByRole('button', { name: '导入有效记录（1）' }).click();
  await expect(preview).toContainText('待导入 0 条，失败 2 条，已导入 1 条');
  await expect(preview.getByRole('button', { name: '导入有效记录（0）' })).toBeDisabled();
  const report = await downloadCsv(page, preview.getByRole('button', { name: '下载失败明细' }));
  expect(report).toEqual([
    '"#","用户名","真实姓名","邮箱","状态"',
    '"3","transfer_duplicate","重复邮箱","transfer@example.com","文件内重复"',
    '"4","transfer_invalid","邮箱错误","invalid","字段无效"',
  ]);

  await preview
    .locator('.ant-modal-footer')
    .getByRole('button', { name: /关\s*闭/ })
    .click();
  await expect(preview).toBeHidden();
  await expect(users.getByText('共 5 条结果 · 未应用筛选')).toBeVisible();
  await expect(users.getByRole('cell', { name: 'transfer_valid', exact: true })).toHaveCount(1);
  await expect(
    users.getByRole('cell', { name: /transfer_duplicate|transfer_invalid/ }),
  ).toHaveCount(0);
});

test('opens a blank create-user form from the keyboard command and consumes the action', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: '菜单搜索' });
  const input = search.getByRole('textbox');
  await expect(input).toBeFocused();
  await input.fill('创建用户');
  await expect(search.getByRole('button', { name: /用户管理.*创建用户/ })).toBeVisible();
  await input.press('Enter');

  await expect(search).toBeHidden();
  await expect(page).toHaveURL('/organization/user');
  const form = page.getByRole('dialog', { name: '创建用户' });
  await expect(form.getByPlaceholder('请输入用户名')).toBeEditable();
  await expect(form.getByPlaceholder('请输入用户名')).toHaveValue('');
  await expect(form.getByPlaceholder('请输入邮箱')).toHaveValue('');
  await form.getByRole('button', { name: /^取\s*消$/ }).click();
  await expect(form).toBeHidden();
  await page.reload();
  await expect(page.locator('.user-management')).toBeVisible();
  await expect(form).toBeHidden();
});
