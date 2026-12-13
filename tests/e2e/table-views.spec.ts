import type { Page } from '@playwright/test';

import { expect, test } from '@playwright/test';

import { mockRoles } from '../../mock/data/roles.data';
import { signIn } from './helpers/signIn';

async function saveView(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: '我的视图' }).click();
  const menu = page.locator('.table-views:visible');
  await menu.getByPlaceholder('视图名称').fill(name);
  await menu.getByRole('button', { name: /^保\s*存$/ }).click();
  await expect(menu.getByRole('button', { name, exact: true })).toBeVisible();
}

async function openFromSearch(page: Page, name: string): Promise<void> {
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: '菜单搜索' });
  await search.getByRole('textbox').fill(name);
  await search.getByRole('button').filter({ hasText: name }).click();
  await expect(search).toBeHidden();
}

test('restores saved user columns and applied filters through search and copies only public filters', async ({
  page,
}) => {
  // Keep clipboard tests independent of OS permissions and parallel workers.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => sessionStorage.setItem('copied', value) },
    });
  });
  await signIn(page, 'admin');
  await page.goto('/organization/user?status=active');
  const summary = page.locator('.user-table-context [tabindex="-1"]');
  await expect(summary).toHaveText('共 3 条结果 · 状态：启用');
  const form = page.locator('.user-management .pro-table-search');
  await form.getByPlaceholder('请输入用户名').fill('manager');
  await form.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(summary).toContainText('共 1 条结果');
  await form.getByPlaceholder('请输入用户名').fill('unsubmitted');
  await page.getByRole('button', { name: '列设置' }).click();
  await page
    .locator('.column-setting-dropdown:visible')
    .getByText('真实姓名', { exact: true })
    .click();
  const realName = page.getByRole('columnheader', { name: '真实姓名' });
  await expect(realName).toHaveCount(0);
  await page.getByRole('button', { name: '列设置' }).click();

  const view = '启用用户复核';
  await saveView(page, view);
  const menu = page.locator('.table-views:visible');
  await expect(menu.getByText(/用户名和邮箱不会保存/)).toBeVisible();
  await menu.getByRole('button', { name: '复制筛选链接' }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem('copied')))
    .toBe(new URL('/organization/user?status=active', page.url()).href);
  await menu.getByRole('button', { name: '恢复默认视图' }).click();
  await expect(summary).toHaveText('共 4 条结果 · 未应用筛选');
  await expect(realName).toBeVisible();

  await openFromSearch(page, view);
  await expect(page).toHaveURL(/\/organization\/user\?view=/);
  await expect(summary).toHaveText('共 3 条结果 · 状态：启用');
  await expect(realName).toHaveCount(0);
  await page.reload();
  await expect(summary).toHaveText('共 3 条结果 · 状态：启用');
  await expect(realName).toHaveCount(0);
  await page.getByRole('button', { name: '我的视图' }).click();
  await menu.getByRole('button', { name: /删除视图/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^删\s*除$/ })
    .click();
  await expect(page).toHaveURL('/organization/user');
  await page.reload();
  await expect(summary).toHaveText('共 4 条结果 · 未应用筛选');
  await expect(realName).toHaveCount(0);
  await page.getByRole('button', { name: '我的视图' }).click();
  await expect(menu).toBeVisible();
  await expect(menu.getByText(view)).toHaveCount(0);
});

test('reopens a dated operation-log view from the login-log tab', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/system/log?status=fail&module=userManagement&action=delete&date=2026-01-01');
  const panel = page
    .getByRole('tabpanel')
    .filter({ has: page.getByRole('button', { name: '我的视图' }) });
  const form = panel.locator('.pro-table-search');
  const row = panel.getByRole('row').filter({ hasText: 'Delete user' });
  await expect(row.first()).toBeVisible();
  const name = '元旦删除失败';
  await saveView(page, name);
  await page.locator('.table-views:visible').getByRole('button', { name: '恢复默认视图' }).click();
  await expect(page).toHaveURL('/system/log');
  await page.getByRole('tab', { name: '登录日志' }).click();
  await openFromSearch(page, name);
  await expect(page).toHaveURL(/\/system\/log\?view=/);
  await expect(page.getByRole('tab', { name: '操作日志' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(row.first()).toBeVisible();
  await expect(form.getByText('失败', { exact: true })).toBeVisible();
  await expect(form.getByRole('textbox', { name: '请选择操作日期' })).toHaveValue('2026-01-01');
  await expect(panel.locator('tbody tr.ant-table-row').first()).toContainText('失败');
});

test('isolates saved views between two accounts with access to the same page', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/organization/user?status=inactive');
  const name = '禁用账号核对';
  await saveView(page, name);
  await page.locator('.table-views:visible').getByRole('button', { name, exact: true }).click();
  await expect(page).toHaveURL(/\/organization\/user\?view=/);
  const privateUrl = page.url();
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: '退出登录' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^确\s*定$/ })
    .click();
  await expect(page).toHaveURL('/login');

  await signIn(page, 'user');
  const role = mockRoles.find((item) => item.code === 'user');
  if (!role) throw new Error('Missing read-only role');
  await page.evaluate((permissions) => {
    const cached = localStorage.getItem('user_info');
    if (!cached) throw new Error('Missing demo account');
    localStorage.setItem('user_info', JSON.stringify({ ...JSON.parse(cached), permissions }));
  }, role.permissions);
  await page.goto(privateUrl);
  await expect(page.locator('.user-table-context [tabindex="-1"]')).toHaveText(
    '共 4 条结果 · 未应用筛选',
  );
  await page.getByRole('button', { name: '我的视图' }).click();
  const menu = page.locator('.table-views:visible');
  await expect(menu).toBeVisible();
  await expect(menu.getByText(name)).toHaveCount(0);
});
