<template>
  <div class="page-container generator">
    <header>
      <h1>{{ $t('menu.generatePage') }}</h1>
      <a-space wrap>
        <RouterLink
          v-if="$router.hasRoute('ExamplesProTableAdvanced')"
          to="/examples/pro-table-advanced"
          >{{ text.search }}</RouterLink
        >
        <RouterLink v-if="$router.hasRoute('ExamplesRbacFlow')" to="/examples/rbac-flow">{{
          text.access
        }}</RouterLink>
        <RouterLink v-if="$router.hasRoute('ExamplesTesting')" to="/examples/testing">{{
          $t('menu.testing')
        }}</RouterLink>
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
        <a-space wrap>
          <a-button size="small" @click="loadOrders">{{ text.orders }}</a-button>
          <a-button size="small" @click="reset">{{ text.sample }}</a-button>
        </a-space>
      </header>
      <p>{{ text.guide }}</p>
      <div class="source">
        <a-textarea
          v-model:value="source"
          :aria-label="text.input"
          :rows="7"
          spellcheck="false"
          @change="sourceChanged"
        />
        <div class="controls">
          <label
            >{{ text.slug }}<a-input v-model:value="spec.slug" @change="spec.writes = false"
          /></label>
          <label v-if="paths.length"
            >{{ text.get }}
            <a-select
              :allow-clear="false"
              v-model:value="spec.endpoint"
              :aria-label="text.get"
              show-search
              :options="paths"
              @change="sourceChanged"
            />
          </label>
          <label v-else
            >{{ text.api }}<a-input v-model:value="spec.endpoint" @change="spec.writes = false"
          /></label>
          <a-button type="primary" @click="parse">{{ text.read }}</a-button>
        </div>
      </div>
      <p v-if="stale" role="status" :class="{ error: parseError }">
        {{ parseError ? explain(parseError) : text.stale }}
      </p>
    </section>
    <section v-if="!stale" class="card">
      <header>
        <h2>2 · {{ text.mapping }}</h2>
        <a-space>
          <span>{{ text.locale }}</span>
          <a-select
            :allow-clear="false"
            v-model:value="lang"
            :aria-label="text.locale"
            :options="languages"
          />
        </a-space>
      </header>
      <a-alert v-if="spec.skipped?.length" type="warning" show-icon :title="text.skipped">
        <template #description>
          <a-space wrap>
            <span>{{ spec.skipped.join(' · ') }}</span>
            <a-checkbox
              v-for="f in counts"
              :key="f.name"
              :checked="!excluded.has(f.name)"
              @change="toggleField(f)"
              >{{ text.count }} · {{ f.name }}</a-checkbox
            >
          </a-space>
        </template>
      </a-alert>
      <div class="inputs">
        <label>{{ text.title }}<a-input v-model:value="spec.title[lang]" /></label>
        <label>{{ text.permission }}<a-input v-model:value="spec.permission" /></label>
        <label
          >{{ text.key
          }}<a-select
            :allow-clear="false"
            v-model:value="spec.key"
            :aria-label="text.key"
            :options="names"
            @change="clearKey"
        /></label>
        <label
          >{{ text.root }}
          <a-select
            :allow-clear="false"
            :value="spec.root ?? 'data'"
            :aria-label="text.root"
            :options="[
              { value: 'data', label: 'data' },
              { value: 'root', label: text.top },
            ]"
            @change="(value: 'root' | 'data') => (spec.root = value)"
          />
        </label>
        <label>{{ text.list }}<a-input v-model:value="spec.list" /></label>
        <label>{{ text.total }}<a-input v-model:value="spec.total" /></label>
        <label>{{ text.page }}<a-input v-model:value="spec.page" /></label>
        <label>{{ text.size }}<a-input v-model:value="spec.size" /></label>
        <label
          >{{ text.base
          }}<a-select
            :allow-clear="false"
            v-model:value="spec.base"
            :aria-label="text.base"
            :options="[{ value: 1 }, { value: 0 }]"
        /></label>
        <label
          >{{ text.pageSize
          }}<a-input-number v-model:value="spec.pageSize" :min="1" :max="1000" :precision="0"
        /></label>
      </div>
      <div class="example-query">
        <span
          >GET {{ spec.endpoint }}?{{ spec.page }}={{ spec.base }}&amp;{{ spec.size }}={{
            spec.pageSize
          }}</span
        >
        <span>→ {{ prefix }}{{ spec.list }}[] · {{ prefix }}{{ spec.total }}</span>
      </div>
      <p>{{ text.includeHint }}</p>
      <table class="fields">
        <thead>
          <tr>
            <th>{{ text.field }}</th>
            <th>{{ text.label }}</th>
            <th>{{ text.kind }}</th>
            <th>{{ text.filter }}</th>
            <th>{{ text.show }}</th>
            <th>{{ text.edit }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in visibleFields" :key="f.name" :class="{ omitted: excluded.has(f.name) }">
            <th scope="row">
              <a-checkbox
                :checked="!excluded.has(f.name)"
                :aria-label="text.include + ' ' + (f.path || f.name)"
                :disabled="f.name === spec.key"
                @change="toggleField(f)"
                >{{ f.path || f.name }}</a-checkbox
              >
              <small>
                {{ fieldType(spec, f) }}{{ f.format ? ' · ' + f.format : ''
                }}{{ f.nullable ? ' · ' + text.nullable : ''
                }}{{ f.optional ? ' · ' + text.optional : '' }}
              </small>
              <small v-if="f.description">{{ f.description }}</small>
            </th>
            <td :data-title="text.label">
              <a-input
                v-model:value="f.label[lang]"
                :disabled="excluded.has(f.name)"
                :aria-label="text.label + ' ' + f.name"
              />
            </td>
            <td :data-title="text.kind" class="kind">
              <a-select
                :allow-clear="false"
                :value="displayKind(f)"
                :disabled="f.count || excluded.has(f.name) || fieldType(spec, f) === 'boolean'"
                :options="kindOptions[fieldType(spec, f)]"
                :aria-label="text.kind + ' ' + f.name"
                @change="(kind: DisplayKind) => setKind(f, kind)"
              />
              <a-input
                v-if="f.options.length"
                :disabled="excluded.has(f.name)"
                :value="f.options.join(',')"
                :placeholder="text.options"
                :aria-label="text.options + ' ' + f.name"
                @change="setOptions(f, $event.target.value)"
              />
              <a-auto-complete
                v-else-if="f.dict !== undefined"
                :value="f.dict"
                @update:value="(value?: string) => (f.dict = value ?? '')"
                :options="dictOptions"
                :disabled="excluded.has(f.name)"
                :placeholder="text.dictCode"
                :aria-label="text.dictCode + ' ' + f.name"
              />
            </td>
            <td :data-title="text.filter">
              <a-input
                v-model:value="f.filter"
                :disabled="f.count || excluded.has(f.name)"
                :placeholder="text.blank"
                :aria-label="text.filter + ' ' + f.name"
              />
            </td>
            <td :data-title="text.show">
              <a-checkbox
                v-model:checked="f.column"
                :disabled="excluded.has(f.name)"
                :aria-label="text.show + ' ' + f.name"
              />
            </td>
            <td :data-title="text.edit">
              <a-checkbox
                v-model:checked="f.edit"
                :aria-label="text.edit + ' ' + f.name"
                :disabled="
                  excluded.has(f.name) ||
                  f.name === spec.key ||
                  !spec.writes ||
                  (!!f.path && f.path !== f.name)
                "
              />
            </td>
          </tr>
        </tbody>
      </table>
      <a-checkbox v-model:checked="spec.writes">{{ text.writes }}</a-checkbox>
      <code
        >/system/{{ spec.slug }} ·
        {{ actions.map((action) => spec.permission + '.' + action).join(' · ') }}</code
      >
      <a-alert v-if="output.error" type="error" show-icon :title="explain(output.error)" />
    </section>
    <section v-if="!stale && output.files" class="card">
      <header>
        <h2>3 · {{ text.preview }}</h2>
        <a-button type="primary" @click="download">{{ text.save }}</a-button>
      </header>
      <div class="scroll">
        <table class="preview">
          <thead>
            <tr>
              <th v-for="f in columns" :key="f.name">{{ f.label[lang] }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in reviewed.rows.slice(0, 5)" :key="i">
              <td v-for="f in columns" :key="f.name">
                <span v-if="row[f.name] == null">—</span>
                <a-tag v-else-if="f.dict">{{
                  dictionaries.getDictLabel(f.dict, String(row[f.name]))
                }}</a-tag>
                <a-tag v-else-if="typeof row[f.name] === 'boolean'">
                  {{ row[f.name] ? $t('common.yes') : $t('common.no') }}
                </a-tag>
                <a-tag v-else-if="f.options.length">{{ row[f.name] }}</a-tag>
                <!-- Previewing untrusted API samples must not send requests to image hosts. -->
                <span v-else-if="f.kind === 'image'">{{ text.image }} · {{ row[f.name] }}</span>
                <ValueTypeRender v-else :value="row[f.name]" :type="f.kind" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>{{ text.next }}</p>
      <code>npm run generate:page -- {{ spec.slug }}.json</code>
      <details v-for="(content, path) in output.files" :key="path">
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

import ValueTypeRender from '@/components/Pro/ProTable/ValueTypeRender.vue';
import { LOCALE_NATIVE_LABELS } from '@/locales';
import { useDictStore } from '@/stores/dict';
import { exportToJSON } from '@/utils/export';

import example from './asset-alias.json';
import {
  excludeField,
  fieldType,
  getOpenApiPaths,
  inferContract,
  isKeyCandidate,
  locales,
} from './contract';
import { generateFiles } from './generate';
import { messages } from './messages';
import orders from './orders-openapi.json';

const { locale } = useI18n();
const text = computed(() => messages[locale.value as keyof Labels]);
const lang = ref(locale.value as keyof Labels);
const languages = locales.map((value) => ({ label: LOCALE_NATIVE_LABELS[value], value }));
const source = ref('');
const stale = ref(false);
const parseError = ref('');
const spec = ref<Contract>(structuredClone(example));
const excluded = ref(new Set<string>());
const counts = computed(() => spec.value.fields.filter((f) => f.count));
const visibleFields = computed(() =>
  spec.value.fields.filter((f) => !f.count || !excluded.value.has(f.name)),
);
const dictionaries = useDictStore();
const dictOptions = computed(() => Object.keys(dictionaries.dictGroup).map((value) => ({ value })));
const paths = computed(() => {
  try {
    return getOpenApiPaths(JSON.parse(source.value)).map((value) => ({ value }));
  } catch {
    return [];
  }
});
function reset(): void {
  spec.value = structuredClone(example);
  source.value = JSON.stringify(
    { code: 200, success: true, data: { items: example.rows, count: example.rows.length } },
    null,
    2,
  );
  excluded.value.clear();
  stale.value = false;
  parseError.value = '';
}
reset();
function loadOrders(): void {
  source.value = JSON.stringify(orders, null, 2);
  spec.value.endpoint = '/orders';
  spec.value.slug = 'orders';
  parse();
}
function sourceChanged(): void {
  stale.value = true;
  parseError.value = '';
  if (paths.value.length && !paths.value.some(({ value }) => value === spec.value.endpoint))
    spec.value.endpoint = paths.value[0].value;
}
function parse(): void {
  try {
    const input = JSON.parse(source.value);
    if (input?.openapi && !paths.value.length) throw new Error('get');
    spec.value = inferContract(input, spec.value.endpoint, spec.value.slug, true);
    excluded.value = new Set(counts.value.map((f) => f.name));
    stale.value = false;
    parseError.value = '';
  } catch (err) {
    parseError.value =
      err instanceof SyntaxError ? 'json' : err instanceof Error ? err.message : 'schema';
    stale.value = true;
  }
}
const prefix = computed(() => (spec.value.root === 'root' ? '' : 'data.'));
const names = computed(() =>
  spec.value.fields
    .filter((f) => isKeyCandidate(spec.value, f) && !excluded.value.has(f.name))
    .map(({ name }) => ({ value: name })),
);
const actions = computed(() =>
  spec.value.writes ? ['view', 'create', 'edit', 'delete'] : ['view'],
);
function clearKey(value: string): void {
  const key = spec.value.fields.find((f) => f.name === value);
  if (key) key.edit = false;
}
function toggleField(f: Field): void {
  if (excluded.value.has(f.name)) excluded.value.delete(f.name);
  else if (f.name !== spec.value.key) excluded.value.add(f.name);
}
type DisplayKind = NonNullable<Field['kind']> | 'dict' | 'enum';
const kindOptions = computed(() => {
  function options(...values: DisplayKind[]) {
    return values.map((value) => ({ value, label: text.value[value] }));
  }
  return {
    string: options('text', 'enum', 'dict', 'date', 'dateTime', 'image'),
    number: options('text', 'enum', 'dict', 'money'),
    boolean: options('text'),
  };
});
function displayKind(field: Field): DisplayKind {
  if (field.dict !== undefined) return 'dict';
  return field.options.length ? 'enum' : (field.kind ?? 'text');
}
function setKind(field: Field, kind: DisplayKind): void {
  field.options = [];
  delete field.dict;
  field.kind = 'text';
  if (kind === 'dict') field.dict = '';
  else if (kind === 'enum') {
    const values = spec.value.rows.map((row) => row[field.name]).filter((value) => value != null);
    field.options = values.length ? [...new Set(values.map(String))] : [''];
  } else field.kind = kind;
}
function setOptions(field: Field, value?: string): void {
  field.options = (value ?? '').split(',').map((v) => v.trim());
}
const reviewed = computed(() =>
  spec.value.fields.reduce(
    (current, f) => (excluded.value.has(f.name) ? excludeField(current, f) : current),
    spec.value,
  ),
);
const output = computed(() => {
  const current = reviewed.value;
  if (!current.key) return { error: 'key' };
  if (!current.fields.some((f) => f.column)) return { error: 'columns' };
  if (current.writes && !current.fields.some((f) => f.edit)) return { error: 'writes' };
  if (current.fields.some((f) => f.dict !== undefined && !f.dict.trim())) return { error: 'dict' };
  try {
    return { files: generateFiles(current) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'fields' };
  }
});
function explain(code: string): string {
  const errors = text.value.errors;
  return Object.hasOwn(errors, code) ? errors[code as keyof typeof errors] : text.value.error;
}
const columns = computed(() => reviewed.value.fields.filter((f) => f.column));
function download(): void {
  if (output.value.files && !stale.value) exportToJSON(reviewed.value, spec.value.slug);
}
</script>
<style scoped>
.generator {
  overflow: auto;
  display: block;
  container-type: inline-size;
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
section,
.inputs,
.source,
.controls,
.inputs > label,
.controls > label {
  display: grid;
  gap: 12px;
  min-width: 0;
}
section {
  grid-template-columns: minmax(0, 1fr);
  margin-top: 16px;
  padding: 20px;
}
.source {
  grid-template-columns: minmax(0, 1fr) minmax(240px, 26%);
  align-items: stretch;
}
.inputs {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.controls > label,
.inputs > label {
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
}
p,
small {
  color: var(--color-text-secondary);
}
small {
  display: block;
  font-weight: 400;
}
.error {
  color: var(--color-error-text);
}
.scroll,
pre {
  overflow: auto;
}
.generator :deep(.ant-input-number),
.fields :deep(.ant-select) {
  width: 100%;
}
.generator :deep(textarea),
.example-query {
  font-family: ui-monospace, monospace;
  font-size: 13px;
}
.example-query {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--color-text-secondary);
}
table {
  width: 100%;
  text-align: left;
  border-collapse: collapse;
}
.preview {
  white-space: nowrap;
}
.fields {
  table-layout: fixed;
}
.fields thead th:first-child {
  width: 23%;
}
.fields thead th:nth-last-child(-n + 2) {
  width: 10%;
}
.fields :is(th, td):nth-last-child(-n + 2) {
  text-align: center;
}
.kind :deep(.ant-select + *) {
  margin-top: 6px;
}
thead,
.omitted {
  background: var(--color-fill-quaternary);
}
td,
th {
  border-bottom: 1px solid var(--color-border-secondary);
  padding: 8px;
}
td,
th,
summary,
pre,
code,
.example-query,
.generator :deep(.ant-alert) {
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
}
pre,
code {
  background: var(--color-bg-layout);
  padding: 10px;
  border-radius: 6px;
}
pre {
  max-height: 360px;
}
@container (max-width: 820px) {
  .inputs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .fields thead {
    display: none;
  }
  .fields,
  .fields tbody {
    display: block;
  }
  .fields tr {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    align-items: start;
    border-top: 1px solid var(--color-border);
    gap: 10px;
    padding-block: 12px;
  }
  .fields :is(th, td) {
    padding: 0;
    border: 0;
    grid-column: span 2;
  }
  .fields th {
    grid-column: span 4;
  }
  .fields td::before {
    content: attr(data-title);
    display: block;
    color: var(--color-text-secondary);
    font-size: 12px;
    margin-bottom: 4px;
  }
  .fields td:nth-last-child(-n + 2) {
    grid-column: span 1;
    grid-row: 1;
  }
  .fields td:nth-last-child(2) {
    grid-column: 5;
  }
  .fields td:last-child {
    grid-column: 6;
  }
}
@container (max-width: 580px) {
  .inputs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .source {
    grid-template-columns: minmax(0, 1fr);
  }
  .fields td:nth-child(2) {
    grid-column: span 6;
  }
  .fields td:nth-child(3),
  .fields td:nth-child(4) {
    grid-column: span 3;
  }
}
</style>
