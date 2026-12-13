import { expect, test } from '@playwright/test';

import { signIn } from './helpers/signIn';

test('shows recent operations and their destination on the laptop first screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'admin');
  const workspace = page.locator('.dashboard-container');
  const trend = workspace.getByRole('heading', { name: '操作趋势' });
  const activity = workspace.getByRole('heading', { name: '最近操作' });
  await expect(trend).toBeInViewport();
  await expect(activity).toBeInViewport();
  await expect(workspace.locator('canvas')).toBeInViewport();
  const recent = workspace.locator('.recent-list li').first();
  await expect(recent).toBeInViewport();
  const graph = await trend.boundingBox();
  const log = await activity.boundingBox();
  expect(log!.x).toBeGreaterThan(graph!.x);
  await workspace.getByRole('link', { name: '查看日志' }).click();
  await expect(page).toHaveURL('/system/log');
  await page
    .locator('.tab-bar')
    .getByRole('tab', { name: /工作台/ })
    .click();
  await expect(workspace.locator('.shortcuts a[href="/system/log"]')).toBeVisible();
});

test('keeps the trend above the fold on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'admin');
  const workspace = page.locator('.dashboard-container');
  await expect(workspace.locator('canvas')).toBeInViewport({ ratio: 0.5 });
  const boxes = await workspace.locator('.workspace-metrics dt').evaluateAll((labels) =>
    labels.map((label) => ({
      x: label.getBoundingClientRect().x,
      y: label.getBoundingClientRect().y,
    })),
  );
  expect(boxes[0].y).toBe(boxes[1].y);
  expect(boxes[0].x).toBe(boxes[2].x);
  expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
  expect(
    await workspace.evaluate((root) => root.scrollWidth - root.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test('opens user management by keyboard and adds it to workspace quick access', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: '菜单搜索' });
  const input = search.getByRole('textbox');
  await expect(input).toBeFocused();
  await input.fill('用户管理');
  await expect(search.getByText('用户管理', { exact: false }).first()).toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL('/organization/user');
  await page
    .locator('.tab-bar')
    .getByRole('tab', { name: /工作台/ })
    .click();
  const recent = page.locator('.shortcuts a[href="/organization/user"]');
  await expect(recent).toContainText('最近访问');
});

test('limits the personal workspace to accessible destinations and opens the sales example', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'app-menu-favorites',
      JSON.stringify(['/system/log', '/examples/sales']),
    );
  });
  await signIn(page, 'user');
  const workspace = page.locator('.dashboard-container');
  await expect(workspace.getByRole('heading', { name: '最近访问趋势' })).toBeVisible();
  await expect(workspace.getByRole('link', { name: '查看日志' })).toHaveCount(0);
  await expect(workspace.locator('a[href="/system/log"]')).toHaveCount(0);
  const example = workspace.locator('a[href="/examples/sales"]');
  await expect(example).toContainText('已收藏');
  await example.click();
  await expect(page).toHaveURL('/examples/sales');
  await page.getByText('查看月度明细', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '订单来源占比' })).toBeVisible();
  await expect(page.locator('details')).toContainText('34,000');
});

test('drills into a trend day and reopens operation logs with today’s failures', async ({
  page,
}) => {
  await signIn(page, 'admin');
  const workspace = page.locator('.dashboard-container');
  const day = workspace.locator('.trend-days a').first();
  await day.focus();
  const date = new URL((await day.getAttribute('href'))!, page.url()).searchParams.get('date')!;
  await day.press('Enter');

  await expect(page).toHaveURL('/system/log?date=' + date);
  const operationTab = page.getByRole('tab', { name: '操作日志', selected: true });
  await expect(operationTab).toBeVisible();
  const operations = page.getByRole('tabpanel');
  const form = operations.locator('.pro-table-search');
  await expect(form.locator('.ant-picker input')).toHaveValue(date);
  const rows = operations.locator('tbody tr.ant-table-row');
  await expect(rows.first()).toBeVisible();
  await Promise.all((await rows.all()).map((row) => expect(row).toContainText(date)));

  await page.getByRole('tab', { name: '登录日志' }).click();
  await page
    .locator('.tab-bar')
    .getByRole('tab', { name: /工作台/ })
    .click();
  const today = await workspace.locator('.workspace-heading time').getAttribute('datetime');
  await workspace.getByRole('link', { name: '今日失败记录' }).click();
  await expect(page).toHaveURL('/system/log?date=' + today + '&status=fail');
  await expect(operationTab).toBeVisible();
  await expect(form.locator('.ant-picker input')).toHaveValue(today!);
  await expect(form.getByText('失败', { exact: true })).toBeVisible();
});

test('keeps sidebar text readable in dark mode and exports only project preferences', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (json: string) => sessionStorage.setItem('preferences', json) },
    });
  });
  await signIn(page, 'admin');
  const sidebar = page.locator('.admin-sidebar.theme-light');
  await expect(sidebar).toHaveCSS('background-color', 'rgb(31, 31, 31)');
  await expect(sidebar.locator('.ant-menu-submenu-title').first()).toHaveCSS(
    'color',
    'rgba(255, 255, 255, 0.85)',
  );
  await page.getByRole('button', { name: '偏好设置' }).click();
  const drawer = page.locator('.settings-drawer');
  await drawer.getByRole('button', { name: '酱紫' }).click();
  await drawer.getByRole('button', { name: '复制配置' }).click();
  const preferences = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('preferences') || '{}'),
  );
  expect(preferences).toEqual({
    themeMode: 'system',
    primaryColor: 'purple',
    customPrimaryColor: '',
    sidebarTheme: 'light',
    layoutMode: 'vertical',
    pageAnimation: 'fade',
    grayMode: false,
    rememberTabState: true,
    showLanguageSwitch: true,
  });
});
