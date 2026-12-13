<template>
  <div class="page-container generator">
    <header>
      <h1>{{ $t('menu.generatePage') }}</h1>
      <a-space wrap>
        <RouterLink to="/examples/pro-table-advanced">{{ text.search }}</RouterLink>
        <RouterLink to="/examples/rbac-flow">{{ text.access }}</RouterLink>
        <RouterLink to="/examples/testing">{{ $t('menu.testing') }}</RouterLink>
        <a
          href="https://github.com/yelog/antdv-next-admin/blob/main/docs/page-generator.md"
          target="_blank"
          rel="noreferrer"
          >{{ text.docs }}</a
        >
        <a
          href="https://github.com/yelog/antdv-next-admin/tree/main/src/views/examples/generator"
          target="_blank"
          rel="noreferrer"
          >{{ text.code }}</a
        >
      </a-space>
    </header>
    <section class="card">
      <header>
        <h2>1 · {{ text.input }}</h2>
        <a-button type="link" @click="reset">{{ text.sample }}</a-button>
      </header>
      <p>{{ text.guide }}</p>
      <div class="inputs">
        <label
          >{{ text.slug }}<a-input v-model:value="spec.slug" @change="spec.writes = false"
        /></label>
        <label
          >{{ text.api }}<a-input v-model:value="spec.endpoint" @change="spec.writes = false"
        /></label>
      </div>
      <a-textarea
        v-model:value="source"
        :aria-label="text.input"
        :rows="6"
        spellcheck="false"
        @change="sourceChanged"
      />
      <a-space wrap
        ><a-button type="primary" @click="parse">{{ text.read }}</a-button>
        <span v-if="stale" role="status">{{ invalid ? text.error : text.stale }}</span>
      </a-space>
    </section>
    <section v-if="!stale" class="card">
      <header>
        <h2>2 · {{ text.mapping }}</h2>
        <a-select v-model:value="lang" :aria-label="text.locale" :options="languages" />
      </header>
      <div class="inputs">
        <label>{{ text.title }}<a-input v-model:value="spec.title[lang]" /></label>
        <label>{{ text.permission }}<a-input v-model:value="spec.permission" /></label>
        <label
          >{{ text.key }}<a-select v-model:value="spec.key" :options="names" @change="clearKey"
        /></label>
        <label
          >{{ text.base
          }}<a-select v-model:value="spec.base" :options="[{ value: 1 }, { value: 0 }]"
        /></label>
        <label>{{ text.page }}<a-input v-model:value="spec.page" /></label>
        <label>{{ text.size }}<a-input v-model:value="spec.size" /></label>
        <label
          >{{ text.pageSize
          }}<a-input-number v-model:value="spec.pageSize" :min="1" :max="1000" :precision="0"
        /></label>
        <label>{{ text.list }}<a-input v-model:value="spec.list" /></label>
        <label>{{ text.total }}<a-input v-model:value="spec.total" /></label>
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th
                v-for="item in [
                  text.field,
                  text.label,
                  text.filter,
                  text.options,
                  text.show,
                  text.edit,
                ]"
                :key="item"
              >
                {{ item }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="f in spec.fields" :key="f.name">
              <th>{{ f.name }}</th>
              <td>
                <a-input v-model:value="f.label[lang]" :aria-label="text.label + ' ' + f.name" />
              </td>
              <td>
                <a-input
                  v-model:value="f.filter"
                  :placeholder="text.blank"
                  :aria-label="text.filter + ' ' + f.name"
                />
              </td>
              <td>
                <a-input
                  :value="f.options.join(',')"
                  :aria-label="text.options + ' ' + f.name"
                  :disabled="typeof spec.rows[0][f.name] !== 'string'"
                  @change="setOptions(f, $event.target.value)"
                />
              </td>
              <td>
                <a-checkbox v-model:checked="f.column" :aria-label="text.show + ' ' + f.name" />
              </td>
              <td>
                <a-checkbox
                  v-model:checked="f.edit"
                  :aria-label="text.edit + ' ' + f.name"
                  :disabled="f.name === spec.key || !spec.writes"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <a-checkbox v-model:checked="spec.writes">{{ text.writes }}</a-checkbox>
      <code
        >/system/{{ spec.slug }} ·
        {{ actions.map((action) => spec.permission + '.' + action).join(' · ') }}</code
      >
    </section>
    <a-alert v-if="!stale && !files" type="error" :title="text.error" />
    <section v-if="!stale && files" class="card">
      <header>
        <h2>3 · {{ text.preview }}</h2>
        <a-button type="primary" @click="download">{{ text.save }}</a-button>
      </header>
      <a-table
        :columns="columns"
        :data-source="spec.rows.slice(0, 5)"
        :row-key="spec.key"
        size="small"
        :scroll="{ x: 'max-content' }"
        :pagination="false"
      />
      <p>{{ text.next }}</p>
      <code>npm run generate:page -- {{ spec.slug }}.json</code>
      <details v-for="(content, path) in files" :key="path">
        <summary>{{ text.source }} · {{ path }}</summary>
        <pre>{{ content }}</pre>
      </details>
    </section>
  </div>
</template>
<script setup lang="ts">
import type { Contract, Field, Labels } from './contract';

import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { LOCALE_NATIVE_LABELS } from '@/locales';
import { exportToJSON } from '@/utils/export';

import example from './asset-alias.json';
import { inferContract, locales } from './contract';
import { generateFiles } from './generate';
import { messages } from './messages';

const { locale } = useI18n();
const text = computed(() => messages[locale.value as keyof Labels]);
const lang = ref(locale.value as keyof Labels);
const languages = locales.map((value) => ({ label: LOCALE_NATIVE_LABELS[value], value }));
const source = ref('');
const stale = ref(false);
const invalid = ref(false);
const spec = ref<Contract>(structuredClone(example));
function reset(): void {
  spec.value = structuredClone(example);
  source.value = JSON.stringify(
    { code: 200, success: true, data: { items: example.rows, count: example.rows.length } },
    null,
    2,
  );
  stale.value = false;
  invalid.value = false;
}
reset();
function sourceChanged(): void {
  stale.value = true;
  invalid.value = false;
}
function parse(): void {
  try {
    spec.value = inferContract(JSON.parse(source.value), spec.value.endpoint, spec.value.slug);
    stale.value = false;
    invalid.value = false;
  } catch {
    invalid.value = true;
    stale.value = true;
  }
}
const names = computed(() => spec.value.fields.map(({ name }) => ({ value: name })));
const actions = computed(() =>
  spec.value.writes ? ['view', 'create', 'edit', 'delete'] : ['view'],
);
function clearKey(value: string): void {
  const key = spec.value.fields.find((f) => f.name === value);
  if (key) key.edit = false;
}
function setOptions(field: Field, value?: string): void {
  field.options = (value ?? '').split(',').map((v) => v.trim());
  if (!value) field.options = [];
}
const files = computed(() => {
  try {
    return generateFiles(spec.value);
  } catch {
    return null;
  }
});
const columns = computed(() =>
  spec.value.fields
    .filter((f) => f.column)
    .map((f) => ({ title: f.label[lang.value], dataIndex: f.name })),
);
function download(): void {
  if (files.value && !stale.value) exportToJSON(spec.value, spec.value.slug);
}
</script>
<style scoped>
.generator {
  overflow: auto;
  display: block;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  font-size: 21px;
}
h2 {
  font-size: 16px;
}
section {
  display: grid;
  gap: 15px;
  grid-template-columns: minmax(0, 1fr);
  margin-top: 16px;
  padding: 20px;
}
.inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 14px;
}
.inputs > label {
  display: grid;
  gap: 6px;
}
p {
  color: var(--color-text-secondary);
}
.scroll,
pre {
  overflow: auto;
}
.inputs :deep(.ant-input-number) {
  width: 100%;
}
.generator :deep(textarea) {
  font-family: ui-monospace, monospace;
}
table {
  width: 100%;
  min-width: 680px;
  text-align: left;
  border-collapse: collapse;
}
td,
th {
  border-bottom: 1px solid var(--color-border-secondary);
  padding: 8px;
}
summary {
  cursor: pointer;
  overflow-wrap: anywhere;
}
pre,
code {
  background: var(--color-bg-layout);
  padding: 10px;
  border-radius: 6px;
  overflow-wrap: anywhere;
}
pre {
  max-height: 360px;
}
</style>
