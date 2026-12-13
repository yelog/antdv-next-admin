<template>
  <div class="page-container">
    <div class="card mb-lg">
      <h2>{{ $t('examples.scaffold.testing.title') }}</h2>
      <p class="text-secondary">{{ $t('examples.scaffold.testing.description') }}</p>

      <a-alert type="info" show-icon :title="$t('examples.scaffold.testing.alertMessage')" />
    </div>

    <div class="card mb-lg">
      <div class="section-title">{{ $t('examples.scaffold.testing.unitTestTitle') }}</div>
      <pre class="code-block"><code>{{ unitCode }}</code></pre>
    </div>

    <div class="card mb-lg">
      <div class="section-title">{{ $t('examples.scaffold.testing.e2eTestTitle') }}</div>
      <pre class="code-block"><code>{{ e2eCode }}</code></pre>
    </div>

    <div class="card">
      <div class="section-title">{{ $t('examples.scaffold.testing.implementationTitle') }}</div>
      <a-steps orientation="vertical" size="small" :items="steps" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const steps = computed(() =>
  [1, 2, 3].map((step) => ({
    title: t(`examples.scaffold.testing.step${step}Title`),
    content: t(`examples.scaffold.testing.step${step}Description`),
  })),
);

const unitCode = `import { describe, expect, it } from 'vitest'

function splitKeywords(keyword: string) {
  return keyword.trim().toLowerCase().split(/\\s+/).filter(Boolean)
}

describe('splitKeywords', () => {
  it('should split by whitespace', () => {
    expect(splitKeywords('  foo   bar  ')).toEqual(['foo', 'bar'])
  })

  it('should return empty array for empty input', () => {
    expect(splitKeywords('   ')).toEqual([])
  })
})`;

const e2eCode = `import { test, expect } from '@playwright/test'
import { signIn } from './helpers/signIn'

test('filters users by username', async ({ page }) => {
  await signIn(page, 'admin')
  await page.goto('/organization/user')

  const search = page.locator('.pro-table-search')
  await search.getByPlaceholder('请输入用户名').fill('manager')
  await search.getByRole('button', { name: '搜索', exact: true }).click()

  const rows = page.locator('tbody tr.ant-table-row')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('manager')
})`;
</script>

<style scoped lang="scss">
.mb-lg {
  margin-bottom: var(--spacing-lg);
}

.section-title {
  font-weight: var(--font-weight-semibold);
  margin-bottom: 10px;
}

.code-block {
  background: var(--color-bg-layout);
  border: 1px solid var(--color-border-secondary);
  border-radius: 10px;
  padding: 12px;
  overflow-x: auto;

  code {
    font-family: var(--font-family-code);
    font-size: 12px;
    line-height: 1.6;
    white-space: pre;
  }
}
</style>
