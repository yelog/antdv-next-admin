import { expect, test } from '@playwright/test';

import { signIn } from './helpers/signIn';

test('renders step titles and descriptions and keeps preset colors as strings', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/examples/complex-form');
  const steps = page.locator('.pro-step-form-steps');
  await expect(steps.getByText('策略配置', { exact: true })).toBeVisible();
  await expect(steps.getByText('确认发布时间与通知对象')).toBeVisible();

  await page.goto('/examples/color-picker');
  await page.getByRole('tab', { name: '预设颜色' }).click();
  const panel = page.getByRole('tabpanel');
  await panel.locator('.ant-color-picker-trigger').click();
  await page.getByRole('button', { name: 'rgb(114,46,209)' }).click();
  await expect(panel.locator('.value-preview')).toContainText('#722ed1');
});

test('revalidates dependent fields, searches remotely and restores form defaults', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await page.goto('/examples/form');
  const form = page.locator('.pro-form');
  const password = form.getByPlaceholder('请输入密码', { exact: true });
  const confirmation = form.getByPlaceholder('请输入确认密码');
  await password.fill('FormExample1');
  await confirmation.fill('FormExample1');
  await password.fill('FormExample2');
  await expect(form.getByText('两次输入的密码不一致')).toBeVisible();
  await password.fill('FormExample1');
  await expect(form.getByText('两次输入的密码不一致')).toHaveCount(0);

  async function chooseResult(label: string, keyword: string, result: string): Promise<void> {
    const item = form
      .locator('.ant-form-item')
      .filter({ has: page.getByText(label, { exact: true }) });
    await item.getByRole('combobox').fill(keyword);
    await page.getByText(result, { exact: true }).click();
    await expect(item).toContainText(result);
  }

  await chooseResult('Select 远程搜索', 'Design', 'Mia Zhou · Design');
  await chooseResult('TreeSelect 远程搜索', 'Platform', 'Platform Engineering');

  const status = form.getByRole('switch');
  await status.click();
  await expect(status).not.toBeChecked();
  await form.getByRole('button', { name: /重\s*置/ }).click();
  await expect(status).toBeChecked();
  await expect(confirmation).toHaveValue('');
  await expect(form).not.toContainText('Mia Zhou');
});

test('applies external rich text updates without writing empty HTML back', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/examples/editor');
  await page.getByRole('button', { name: '清空内容' }).click();
  await expect(page.locator('.html-preview')).toHaveText('暂无内容');
  await page.getByRole('button', { name: '加载示例' }).click();
  await expect(page.locator('.tiptap h1')).toHaveText('Welcome to Tiptap Editor');
});

test('syncs Markdown edits and keeps the read-only editors locked', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/examples/milkdown');
  const editors = page.locator('.milkdown .editor');
  await expect(editors).toHaveCount(3);
  await expect(editors.last()).toHaveAttribute('contenteditable', 'false');
  await editors.first().fill('Markdown sample');
  await expect(page.locator('.output-section pre')).toHaveText('Markdown sample');

  await page.goto('/examples/code-editor');
  await expect(page.locator('.is-readonly .cm-content')).toHaveAttribute(
    'contenteditable',
    'false',
  );
  await expect(page.locator('.cm-content').first()).toHaveAttribute('contenteditable', 'true');
});
