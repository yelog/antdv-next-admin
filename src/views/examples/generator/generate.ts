import type { Contract, Field } from './contract.ts';

import { fieldType, locales, validateContract } from './contract.ts';
import { includeMocks } from './features.ts';

const json = (value: unknown): string => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');

// Keep the generated type declaration and property projection readable even for nested responses.
function rowTypes(spec: Contract, nested: Field[]): string {
  const row = `export type Row = {
${spec.fields
  .map(
    (field) =>
      `  ${field.name}${field.optional ? '?' : ''}: ${fieldType(spec, field)}${field.nullable ? ' | null' : ''};`,
  )
  .join('\n')}
};`;
  if (!nested.length) return row;
  const branches = nested.map(({ name, path, optional, count }) => {
    const keys = (path ?? name).split('.');
    if (count) keys.pop(); // The final length property belongs to the array.
    return keys.reduceRight(
      (child, key) => `{ ${key}${optional ? '?' : ''}: ${child} }`,
      count ? 'unknown[]' : `Row['${name}']`,
    );
  });
  return `${row}

type ApiRow = Omit<Row, ${nested.map((f) => "'" + f.name + "'").join(' | ')}> &
  ${branches.join(' &\n  ')};

function mapRow(item: ApiRow): Row {
  return {
${spec.fields.map((f) => `    ${f.name}: item.${(f.path ?? f.name).replaceAll('.', '?.')},`).join('\n')}
  };
}`;
}

export function generateFiles(
  spec: Contract,
  { mock = includeMocks } = {},
): Record<string, string> {
  validateContract(spec);
  const { slug, fields, permission, endpoint, key, list, total, base, page, size, writes } = spec;
  const filters = fields.filter((f) => f.filter);
  const nested = fields.filter((f) => f.path && f.path !== f.name);
  const counts = nested.filter((f) => f.count).map((f) => f.name);
  const root = spec.root === 'root';
  const response = root ? 'result' : 'result.data';
  const rowType = nested.length ? 'ApiRow' : 'Row';
  const pageType = `{ ${list}: ${rowType}[]; ${total}: number }`;
  const nullable = fields.some((f) => f.column && (f.optional || f.nullable));
  const hasDict = fields.some((f) => f.dict && (f.column || f.filter || (writes && f.edit)));
  const edit = writes ? fields.filter((f) => f.edit) : [];
  const messages = Object.fromEntries(
    locales.map((lang) => [
      lang,
      {
        title: spec.title[lang],
        ...Object.fromEntries(fields.map((f) => ['field_' + f.name, f.label[lang]])),
      },
    ]),
  );
  const mockData = {
    root: spec.root,
    paths: Object.fromEntries(nested.map((f) => [f.name, f.path])),
    ...(counts.length && { counts }),
    types: Object.fromEntries(edit.map((f) => [f.name, fieldType(spec, f)])),
    nullable: edit.filter((f) => f.nullable).map((f) => f.name),
    optional: edit.filter((f) => f.optional).map((f) => f.name),
    endpoint,
    key,
    page,
    size,
    base,
    list,
    total,
    rows: spec.rows,
    search: Object.fromEntries(filters.map((f) => [f.name, f.filter])),
    exact: filters
      .filter((f) => f.options.length || f.dict || fieldType(spec, f) !== 'string')
      .map((f) => f.name),
    edit: edit.map((f) => f.name),
    options: Object.fromEntries(
      edit.filter((f) => f.options.length).map((f) => [f.name, f.options]),
    ),
  };
  const module = `export default {
    path: '${slug}',
    permission: '${permission}.view',
    page: () => import('./index.vue'),
    messages: ${json(messages)},
  };
`;
  const api = `${writes || !root ? "import type { ApiResponse } from '@/types/api';" : ''}
import type { ProTableRequestParams, ProTableRequestResult } from '@/types/pro';
import { request } from '@/utils/request';

${rowTypes(spec, nested)}
const endpoint = '${endpoint}';

export async function loadRows(params: ProTableRequestParams): Promise<ProTableRequestResult<Row>> {
  const result = await request.get<${root ? pageType + ' & { success?: boolean }' : 'ApiResponse<' + pageType + '>'}>(endpoint, {
    params: {
      ${page}: (params.current ?? 1) - ${1 - base},
      ${size}: params.pageSize ?? ${spec.pageSize},
${filters.map((f) => '      ' + f.filter + ': params.' + f.name + " === '' ? undefined : params." + f.name + ',').join('\n')}
    },
  });
  if (result.success === false || !Array.isArray(${response}?.${list}) ||
      !Number.isSafeInteger(${response}.${total}) || ${response}.${total} < 0)
    return { data: [], success: false };
  return { data: ${response}.${list}${nested.length ? '.map(mapRow)' : ''}, total: ${response}.${total}, success: true };
}
${
  writes
    ? `
export type Payload = Pick<Row, ${edit.map((f) => "'" + f.name + "'").join(' | ')}>;
export function saveRow(payload: Payload, id?: Row['${key}']): Promise<ApiResponse<${rowType}>> {
  if (id === undefined) return request.post(endpoint, payload);
  return request.put(endpoint + '/' + encodeURIComponent(String(id)), payload);
}
export function removeRow(id: Row['${key}']): Promise<ApiResponse<null>> {
  return request.delete(endpoint + '/' + encodeURIComponent(String(id)));
}
`
    : ''
}`;
  const fieldLabel = (f: Field) => "$t('business." + slug + '.field_' + f.name + "')";
  function fieldOptions(f: Field): string {
    const type = fieldType(spec, f);
    if (type === 'boolean')
      return "[{label:$t('common.yes'),value:true},{label:$t('common.no'),value:false}]";
    if (f.dict) {
      const values = `dict.getDictOptions('${f.dict}')`;
      return type === 'number'
        ? values +
            '.map(o => ({label: o.label, value: Number(o.value)})).filter(o => Number.isFinite(o.value))'
        : values;
    }
    return f.options.length
      ? json(
          f.options.map((label) => ({ value: type === 'number' ? Number(label) : label, label })),
        )
      : '';
  }
  const choices = fields.filter(
    (f) =>
      (f.column || f.filter || (writes && f.edit)) &&
      (f.options.length || f.dict || fieldType(spec, f) === 'boolean'),
  );
  const choiceCode = choices
    .map((f) => `const ${f.name}Options = computed(() => ${fieldOptions(f)});`)
    .join('\n');
  function formField(f: Field, writing: boolean): string {
    const options = choices.includes(f) ? f.name + 'Options.value' : '';
    let control = fieldType(spec, f) === 'number' ? "type: 'number'" : "type: 'input'";
    if (options) control = `type: 'select', options: ${options}, props:{allowClear:true}`;
    if (f.kind === 'date' || (f.kind === 'dateTime' && !writing))
      control = "type: 'datePicker', props:{valueFormat:'YYYY-MM-DD'}";
    const required = writing && !f.optional && !f.nullable;
    return `  { name: '${f.name}', label: ${fieldLabel(f)}, ${control}${required ? ', required:true' : ''} },`;
  }
  function column(f: Field): string {
    const options = choices.includes(f) ? f.name + 'Options.value' : '';
    const display = options
      ? `, valueType: 'tag', options: ${options}`
      : f.kind && f.kind !== 'text'
        ? `, valueType: '${f.kind}'`
        : '';
    return `  { title: ${fieldLabel(f)}, dataIndex: '${f.name}'${display} },`;
  }
  function payloadEntry(f: Field): string {
    const source = `values.${f.name}`;
    const value =
      f.nullable || f.optional
        ? `(${source} === '' || ${source} == null ? ${f.nullable ? 'null' : 'undefined'} : ${source})`
        : source;
    return `      ${f.name}: ${value} as Payload['${f.name}'],`;
  }
  const actions = writes
    ? `
    <template #toolbar-actions>
      <a-button v-if="can('${permission}.create')" type="primary" @click="openCreate()">{{ $t('common.add') }}</a-button>
    </template>
    `
    : '';
  const cells =
    writes || nullable
      ? `
    <template #bodyCell="{ column, ${writes ? 'record, ' : ''}text }">
      ${
        writes
          ? `<a-space v-if="column.key === 'rowActions'">
        <a-button v-if="can('${permission}.edit')" type="link" @click="openEdit(record as Row, record as Row)">{{ $t('common.edit') }}</a-button>
        <a-button v-if="can('${permission}.delete')" type="link" danger @click="confirmDelete(record as Row)">{{ $t('common.delete') }}</a-button>
      </a-space>`
          : ''
      }
      <span ${writes ? 'v-else-if' : 'v-if'}="text == null">—</span>
      <ValueTypeRender v-else :value="text" :type="column.valueType" :enum="resolveValueEnum(column)" />
    </template>`
      : '';
  const view = `<template>
  <div class="page-container">
    <ProTable ${writes ? 'ref="table" ' : ''}row-key="${key}" :columns="columns" :request="loadRows"
      :pagination="{ pageSize: ${spec.pageSize} }"
      :toolbar="{ title: $t('business.${slug}.title') }" ${filters.length ? ':search="{ formItems: search, submitOnly: true }"' : ':search="false"'}>${actions}${cells}
    </ProTable>
    ${
      writes
        ? `<ProFormModal v-model:open="open" :session-key="sessionKey" :initial-values="initialValues"
      :title="record ? $t('common.edit') : $t('common.add')" :form-items="formItems" :confirm-loading="busy"
      :ok-text="$t('common.save')" :closable="{ disabled: busy }"
      @submit="submit" @cancel="close" @closed="finishClose" />`
        : ''
    }
  </div>
</template>
<script setup lang="ts">
import { computed${writes ? ', ref' : ''} } from 'vue';
${writes ? "import { App } from 'antdv-next';" : ''}
import type { ProTableColumn${filters.length || writes ? ', ProFormItem' : ''} } from '@/types/pro';
import { $t } from '@/locales';
import ProTable from '@/components/Pro/ProTable/index.vue';
${
  writes || nullable
    ? `import ValueTypeRender from '@/components/Pro/ProTable/ValueTypeRender.vue';
import { resolveValueEnum } from '@/components/Pro/ProTable/composables/useProTableSearch';`
    : ''
}
import { loadRows${writes ? ', saveRow, removeRow, type Row, type Payload' : ''} } from '@/api/${slug}';
${hasDict ? "import { useDictStore } from '@/stores/dict';" : ''}
${
  writes
    ? `import ProFormModal from '@/components/Pro/ProFormModal/index.vue';
import { useCrudFormSession } from '@/composables/useCrudFormSession';
import { usePermission } from '@/composables/usePermission';`
    : ''
}

${hasDict ? 'const dict = useDictStore();' : ''}
${choiceCode}
${
  writes
    ? `const { can } = usePermission();
const { message, modal } = App.useApp();
const busy = ref(false);
const table = ref<InstanceType<typeof ProTable>>();
const { open, sessionKey, initialValues, record, openCreate, openEdit, close, finishClose } =
  useCrudFormSession<Row, Partial<Payload>>(() => ({}));
const formItems = computed<ProFormItem[]>(()=>[
${edit.map((f) => formField(f, true)).join('\n')}
]);

async function submit(values: Record<string, unknown>): Promise<void> {
  const current = record.value;
  if (!open.value || busy.value || !can(current ? '${permission}.edit' : '${permission}.create')) return;
  const session = sessionKey.value;
  busy.value = true;
  try {
    const payload = {
${edit.map(payloadEntry).join('\n')}
    };
    const result = await saveRow(payload, current?.${key});
    if (!result.success) { message.error(result.message); return; }
    if (session === sessionKey.value) close();
    if (current) await table.value?.refreshWithResult();
    else table.value?.reload();
    message.success($t('common.success'));
  } catch {
    // The request interceptor reports errors. Keep the form open for retry.
    return;
  } finally { busy.value = false; }
}

function confirmDelete(item: Row): void {
  if (!can('${permission}.delete')) return;
  modal.confirm({
    title: $t('common.delete') + ' · ' + item.${key},
    okType: 'danger',
    async onOk() {
      if (!can('${permission}.delete')) return;
      const result = await removeRow(item.${key});
      if (!result.success) { message.error(result.message); return; }
      await table.value?.refreshWithResult();
    },
  });
}
`
    : ''
}
${
  filters.length
    ? `const search = computed<ProFormItem[]>(()=>[
${filters.map((f) => formField(f, false)).join('\n')}
]);`
    : ''
}
const columns = computed<ProTableColumn[]>(()=>[
${fields
  .filter((f) => f.column)
  .map(column)
  .join('\n')}
${writes ? `  ...(can('${permission}.edit') || can('${permission}.delete') ? [{title: $t('common.actions'),key:'rowActions',dataIndex:'rowActions',width:160}] : []),` : ''}
]);
</script>
`;
  const files: Record<string, string> = {
    ['src/views/system/' + slug + '/index.vue']: view,
    ['src/views/system/' + slug + '/module.ts']: module,
    ['src/api/' + slug + '.ts']: api,
    ['tests/unit/' + slug + '-generated.spec.ts']: generateTest(spec, mock),
  };
  if (mock) {
    files['mock/modules/' + slug + '.ts'] = 'export default ' + json(mockData) + ';\n';
    files['mock/handlers/' + slug + '.mock.ts'] =
      `import { defineMock } from 'vite-plugin-mock-dev-server';
import { devBusinessRoutes } from '../business';
import spec from '../modules/${slug}';

export default defineMock(devBusinessRoutes(spec));
`;
  }
  return files;
}

function generateTest(spec: Contract, mock: boolean): string {
  const { slug, endpoint, key, page, size, base, list, total, fields, writes } = spec;
  const fixture = { [list]: [], [total]: 0 };
  function example(field: Field): number | string | boolean {
    switch (fieldType(spec, field)) {
      case 'number':
        return Number(field.options[0] ?? 10);
      case 'boolean':
        return false;
      default:
        return field.options[0] ?? 'example';
    }
  }
  const filters = fields.filter((f) => f.filter);
  const pageQuery = { [page]: base + 1, [size]: 2 };
  const payload = Object.fromEntries(fields.filter((f) => f.edit).map((f) => [f.name, example(f)]));
  const id = typeof spec.rows[0][key] === 'number' ? '9' : "'a/b'";
  return `import { expect, it, vi } from 'vitest';
import { request } from '@/utils/request';
import { loadRows${writes ? ', saveRow, removeRow' : ''} } from '@/api/${slug}';
${
  mock
    ? `import { createBusinessMock } from '../../mock/business';
import spec from '../../mock/modules/${slug}';`
    : ''
}

vi.mock('@/utils/request', () => ({
  request: { get: vi.fn()${writes ? ', post: vi.fn(), put: vi.fn(), delete: vi.fn()' : ''} },
}));

it('maps pagination and filters for ${slug}', async () => {
  ${
    mock
      ? `const api = createBusinessMock(spec);
  vi.mocked(request.get).mockImplementation(async (_url, config) => api.list(config?.params ?? {}));
  expect(await loadRows({ current:1, pageSize:1 })).toEqual({
    data:[spec.rows[0]], total:spec.rows.length, success:true,
  });
  expect(await loadRows({ current:spec.rows.length + 1, pageSize:1 })).toEqual({
    data:[], total:spec.rows.length, success:true,
  });`
      : `vi.mocked(request.get).mockResolvedValue(${json(spec.root === 'root' ? fixture : { data: fixture })});
  expect(await loadRows({ current:1, pageSize:1 })).toEqual({ data:[], total:0, success:true });`
  }
  await loadRows(${json({ current: 2, pageSize: 2, ...Object.fromEntries(filters.map((f) => [f.name, example(f)])) })});
  expect(request.get).toHaveBeenLastCalledWith('${endpoint}', {
    params: ${json({ ...pageQuery, ...Object.fromEntries(filters.map((f) => [f.filter, example(f)])) })},
  });
  vi.mocked(request.get).mockResolvedValueOnce({});
  expect((await loadRows({})).success).toBe(false);
});
${
  writes
    ? `
it('sends the selected ${slug} fields and encodes record identifiers', async () => {
  const payload = ${json(payload)};
  const id = ${id};
  const path = '${endpoint}/' + encodeURIComponent(String(id));
  await saveRow(payload);
  expect(request.post).toHaveBeenCalledWith('${endpoint}', payload);
  await saveRow(payload, id);
  expect(request.put).toHaveBeenCalledWith(path, payload);
  await removeRow(id);
  expect(request.delete).toHaveBeenCalledWith(path);
  ${
    mock
      ? `const api = createBusinessMock(spec);
  expect(api.save(payload).success).toBe(true);
  const existing = String(spec.rows[0].${key});
  expect(api.save(payload, existing).success).toBe(true);
  expect(api.remove(existing).success).toBe(true);
  expect(api.remove(existing).success).toBe(false);`
      : ''
  }
});
`
    : ''
}`;
}
