<template>
  <a-upload :show-upload-list="false" accept=".csv" :before-upload="preview" :disabled="busy">
    <a-button :disabled="busy"><UploadOutlined /> {{ $t('common.import') }}</a-button>
  </a-upload>
  <a-modal
    v-model:open="open"
    :title="$t('user.importPreview')"
    :closable="!busy"
    :keyboard="!busy"
    :mask="{ closable: !busy }"
    width="740px"
    @after-close="entries = []"
  >
    <p>
      {{
        $t('user.importReview', { valid: ready.length, failed: errors.length, saved: savedCount })
      }}
    </p>
    <a-table
      row-key="line"
      size="small"
      :columns="columns"
      :data-source="entries"
      :pagination="{ pageSize: 6, showSizeChanger: false, hideOnSinglePage: true }"
      :scroll="{ x: 590 }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'result'">
          <a-tag :color="record.error ? 'error' : record.saved ? 'success' : 'default'">
            {{ resultText(record as ImportRow) }}
          </a-tag>
        </template>
      </template>
    </a-table>
    <template #footer>
      <a-button v-if="errors.length" :disabled="busy" @click="downloadErrors">{{
        $t('user.errorReport')
      }}</a-button>
      <a-button :disabled="busy" @click="open = false">{{ $t('common.close') }}</a-button>
      <a-button type="primary" :disabled="!ready.length" :loading="busy" @click="submit">
        {{ $t('user.importValid', { count: ready.length }) }}
      </a-button>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import type { ImportRow } from './transfer';

import { UploadOutlined } from '@antdv-next/icons';
import { App } from 'antdv-next';
import { computed, ref } from 'vue';

import { createUser } from '@/api/user';
import { usePermission } from '@/composables/usePermission';
import { $t } from '@/locales';
import { useAuthStore } from '@/stores/auth';
import { exportToCSV, parseCSV } from '@/utils/export';

import { previewUsers } from './transfer';

const emit = defineEmits<{ imported: []; opened: [] }>();
const { message } = App.useApp();
const { can } = usePermission();
const auth = useAuthStore();
const open = ref(false);
const busy = ref(false);
const entries = ref<ImportRow[]>([]);
const ready = computed(() => entries.value.filter((row) => !row.saved && !row.error));
const errors = computed(() => entries.value.filter((row) => row.error));
const savedCount = computed(() => entries.value.filter((row) => row.saved).length);
const columns = computed(() => [
  { title: '#', dataIndex: 'line', width: 48 },
  { title: $t('user.username'), dataIndex: 'username' },
  { title: $t('user.realName'), dataIndex: 'realName' },
  { title: $t('user.email'), dataIndex: 'email' },
  { title: $t('common.status'), dataIndex: 'result', key: 'result' },
]);

function resultText(row: ImportRow): string {
  if (row.error) return $t('user.importErrors.' + row.error);
  return $t(row.saved ? 'common.success' : 'user.importReady');
}

async function preview(file: File): Promise<false> {
  if (busy.value || open.value || !can('system.user.create')) return false;
  busy.value = true;
  try {
    const rows = await parseCSV(file);
    if (rows.length < 2) {
      message.warning($t('user.importEmpty'));
    } else {
      entries.value = previewUsers(rows, {
        username: $t('user.username'),
        realName: $t('user.realName'),
        email: $t('user.email'),
      });
      open.value = true;
      emit('opened');
    }
  } catch {
    message.error($t('user.importFormatError'));
  } finally {
    busy.value = false;
  }
  return false;
}

async function submit(): Promise<void> {
  if (busy.value || !can('system.user.create')) return;
  busy.value = true;
  const session = auth.session.id;
  const pending = ready.value;
  try {
    for (let i = 0; i < pending.length; i += 4) {
      if (auth.session.id !== session || !can('system.user.create')) return;
      // Recheck permissions between batches and keep at most four writes in flight.
      // oxlint-disable-next-line no-await-in-loop
      await Promise.all(
        pending.slice(i, i + 4).map(async (row) => {
          const { username, realName, email } = row;
          try {
            const result = await createUser({ username, realName, email, status: 'active' });
            if (result.success) row.saved = true;
            else row.error = 'rejected';
          } catch {
            row.error = 'rejected';
          }
        }),
      );
    }
    if (savedCount.value && auth.session.id === session) {
      message.success($t('user.importSuccess', { count: savedCount.value }));
      emit('imported');
    }
    if (!errors.value.length) open.value = false;
  } finally {
    busy.value = false;
  }
}

function downloadErrors(): void {
  exportToCSV(
    columns.value,
    errors.value.map((row) => ({ ...row, result: resultText(row) })),
    $t('user.errorReport'),
  );
}
</script>
