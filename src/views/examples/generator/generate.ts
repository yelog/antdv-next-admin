import type { Contract, Field } from './contract.ts';

import { locales, validateContract } from './contract.ts';

const json = (value: unknown): string => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');

export function generateFiles(spec: Contract): Record<string, string> {
  validateContract(spec);
  const { slug, fields, permission, endpoint, key, list, total, base, page, size, writes } = spec;
  const filters = fields.filter((f) => f.filter);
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
  const mock = {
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
      .filter((f) => f.options.length || typeof spec.rows[0][f.name] !== 'string')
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
  const api = `import type { ApiResponse } from '@/types/api';
import type { ProTableRequestParams, ProTableRequestResult } from '@/types/pro';
import { request } from '@/utils/request';

export type Row = {
${fields.map((f) => '  ' + f.name + ': ' + typeof spec.rows[0][f.name] + ';').join('\n')}
};
const endpoint = '${endpoint}';

export async function loadRows(params: ProTableRequestParams): Promise<ProTableRequestResult<Row>> {
  const result = await request.get<ApiResponse<{ ${list}: Row[]; ${total}: number }>>(endpoint, {
    params: {
      ${page}: (params.current ?? 1) - ${1 - base},
      ${size}: params.pageSize ?? ${spec.pageSize},
${filters.map((f) => '      ' + f.filter + ': params.' + f.name + " === '' ? undefined : params." + f.name + ',').join('\n')}
    },
  });
  return { data: result.data.${list}, total: result.data.${total}, success: result.success };
}
${
  writes
    ? `
export type Payload = Pick<Row, ${edit.map((f) => "'" + f.name + "'").join(' | ')}>;
export function saveRow(payload: Payload, id?: Row['${key}']): Promise<ApiResponse<Row>> {
  if (id === undefined) return request.post(endpoint, payload);
  return request.put(endpoint + '/' + encodeURIComponent(String(id)), payload);
}
export function removeRow(id: Row['${key}']): Promise<ApiResponse<null>> {
  return request.delete(endpoint + '/' + encodeURIComponent(String(id)));
}
`
    : ''
}`;
  const label = (f: Field) => "$t('business." + slug + '.field_' + f.name + "')";
  function formField(f: Field, required: boolean): string {
    const type = typeof spec.rows[0][f.name];
    const options = type === 'boolean' ? [true, false] : f.options;
    const kind = options.length ? 'select' : type === 'number' ? 'number' : 'input';
    const optionCode =
      type === 'boolean'
        ? "[{label:$t('common.yes'),value:true},{label:$t('common.no'),value:false}]"
        : json(options.map((value) => ({ value, label: value })));
    return `  { name: '${f.name}', label: ${label(f)}, type: '${kind}'${options.length ? ', options: ' + optionCode : ''}${required ? ', required:true' : ''} },`;
  }
  const actions = writes
    ? `
    <template #toolbar-actions>
      <a-button v-if="can('${permission}.create')" type="primary" @click="openCreate()">{{ $t('common.add') }}</a-button>
    </template>
    <template #bodyCell="{column,record}">
      <a-space v-if="column.key === 'rowActions'">
        <a-button v-if="can('${permission}.edit')" type="link" @click="openEdit(record as Row, record as Row)">{{ $t('common.edit') }}</a-button>
        <a-button v-if="can('${permission}.delete')" type="link" danger @click="confirmDelete(record as Row)">{{ $t('common.delete') }}</a-button>
      </a-space>
    </template>`
    : '';
  const view = `<template>
  <div class="page-container">
    <ProTable ${writes ? 'ref="table" ' : ''}row-key="${key}" :columns="columns" :request="loadRows"
      :pagination="{ pageSize: ${spec.pageSize} }"
      :toolbar="{ title: $t('business.${slug}.title') }" ${filters.length ? ':search="{ formItems: search, submitOnly: true }"' : ':search="false"'}>${actions}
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
import type { ProTableColumn${filters.length || writes ? ', ProFormItem' : ''} } from '@/types/pro';
import { computed${writes ? ', ref' : ''} } from 'vue';
import { $t } from '@/locales';
import ProTable from '@/components/Pro/ProTable/index.vue';
import { loadRows${writes ? ', saveRow, removeRow, type Row, type Payload' : ''} } from '@/api/${slug}';
${
  writes
    ? `import { App } from 'antdv-next';
import ProFormModal from '@/components/Pro/ProFormModal/index.vue';
import { useCrudFormSession } from '@/composables/useCrudFormSession';
import { usePermission } from '@/composables/usePermission';

const { can } = usePermission();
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
${edit.map((f) => `      ${f.name}: values.${f.name} as Payload['${f.name}'],`).join('\n')}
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
  .map((f) => `  { title: ${label(f)}, dataIndex: '${f.name}' },`)
  .join('\n')}
${writes ? `  ...(can('${permission}.edit') || can('${permission}.delete') ? [{title: $t('common.actions'),key:'rowActions',dataIndex:'rowActions',width:160}] : []),` : ''}
]);
</script>
`;
  const test = `import { expect, it } from 'vitest';
import { createBusinessMock } from '../../mock/business';
import spec from '../../mock/modules/${slug}';

it('paginates ${slug} using the configured response fields', () => {
  const api = createBusinessMock(spec);
  expect(api.list({ ${page}:${base}, ${size}:1 }).data).toEqual({
    ${list}:[spec.rows[0]], ${total}:spec.rows.length,
  });
  expect(api.list({ ${page}:spec.rows.length + ${base}, ${size}:1 }).data).toEqual({
    ${list}:[], ${total}:spec.rows.length,
  });
});
`;
  return {
    ['src/views/system/' + slug + '/index.vue']: view,
    ['src/views/system/' + slug + '/module.ts']: module,
    ['src/api/' + slug + '.ts']: api,
    ['mock/modules/' + slug + '.ts']: 'export default ' + json(mock) + ';\n',
    ['mock/handlers/' + slug + '.mock.ts']:
      `import { defineMock } from 'vite-plugin-mock-dev-server';
import { devBusinessRoutes } from '../business';
import spec from '../modules/${slug}';

export default defineMock(devBusinessRoutes(spec));
`,
    ['tests/unit/' + slug + '-generated.spec.ts']: test,
  };
}
