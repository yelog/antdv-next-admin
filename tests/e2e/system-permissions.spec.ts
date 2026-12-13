import { expect, test } from '@playwright/test';

import { mockRoles } from '../../mock/data/roles.data';
import { signIn } from './helpers/signIn';

test('keeps system pages readable without exposing write controls to a viewer', async ({
  page,
}) => {
  // The demo log API checks its own principal. Keep read access there while limiting the UI.
  await signIn(page, 'admin');
  const all = mockRoles.find((role) => role.code === 'admin')?.permissions;
  if (!all) throw new Error('Missing permission fixtures');
  const readOnly = all.filter(({ code }) => code.endsWith('.view'));
  await page.evaluate((permissions) => {
    const cached = localStorage.getItem('user_info');
    if (!cached) throw new Error('Missing session fixture');
    localStorage.setItem(
      'user_info',
      JSON.stringify({ ...JSON.parse(cached), roles: [], permissions }),
    );
  }, readOnly);
  const main = page.locator('#main-content');
  const writes = main.getByRole('button', {
    name: /创\s*建|新\s*增|编\s*辑|删\s*除|^更\s*多$|清空日志/,
  });
  async function checkReadOnlyPage(path: string): Promise<void> {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      const loaded =
        path === '/organization/dept' ? '.dept-detail-header' : 'tbody tr.ant-table-row';
      await expect(main.locator(loaded).first()).toBeVisible();
      await expect(writes).toHaveCount(0);
      if (path !== '/organization/dept') {
        await expect(main.getByRole('columnheader', { name: '操作', exact: true })).toHaveCount(0);
      }
    });
  }
  await checkReadOnlyPage('/organization/role');
  await checkReadOnlyPage('/organization/permission');
  await checkReadOnlyPage('/organization/dept');
  await checkReadOnlyPage('/system/config');
  await checkReadOnlyPage('/system/dict');
  await checkReadOnlyPage('/system/file');
  await checkReadOnlyPage('/system/log');
  await main.getByRole('tab', { name: '登录日志' }).click();
  await expect(main.getByRole('tab', { name: '登录日志', selected: true })).toBeVisible();
  await expect(main.getByRole('tabpanel').locator('tbody tr.ant-table-row').first()).toBeVisible();
  await expect(writes).toHaveCount(0);
});

test('keeps clearing logs behind More and a single confirmation', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/system/log');
  async function checkClearLog(name: string): Promise<void> {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, selected: true })).toBeVisible();
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('button', { name: '清空日志' })).toHaveCount(0);
    await panel.getByRole('button', { name: /^更\s*多$/ }).click();
    await page.getByRole('menuitem', { name: '清空日志' }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: '确认清空' });
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText('确定要清空所有' + name);
    await dialog.getByRole('button', { name: /取\s*消/ }).click();
    await expect(dialog).toBeHidden();
  }
  await checkClearLog('操作日志');
  await checkClearLog('登录日志');
});

test('keeps the default submit and cancel controls on role and menu forms', async ({ page }) => {
  await signIn(page, 'admin');
  for (const [path, name] of [
    ['/organization/role', '创建角色'],
    ['/organization/permission', '新增菜单'],
  ]) {
    await page.goto(path);
    const main = page.locator('#main-content');
    if (path === '/organization/permission')
      await expect(main.getByText(/侧栏按本地路由/)).toBeVisible();
    await main.getByRole('button', { name }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: /^确\s*定$/ })).toBeEnabled();
    await dialog.getByRole('button', { name: /^取\s*消$/ }).click();
    await expect(dialog).toBeHidden();
  }
});
