<template>
  <a-popover
    v-model:open="open"
    trigger="click"
    placement="bottomRight"
    :title="$t('tableViews.title')"
  >
    <template #content>
      <div class="table-views" @keydown.esc="open = false">
        <div v-if="views.length" class="view-list">
          <div v-for="view in views" :key="view.id" class="view-entry">
            <a-button type="text" class="view-name" @click="openView(view.id)">
              <span>{{ view.name }}</span>
            </a-button>
            <a-button
              type="text"
              danger
              size="small"
              :aria-label="$t('tableViews.remove', { name: view.name })"
              @click="removeView(view)"
            >
              <DeleteOutlined />
            </a-button>
          </div>
        </div>
        <div class="view-entry">
          <a-input
            v-model:value="name"
            :maxlength="48"
            :placeholder="$t('tableViews.name')"
            :aria-label="$t('tableViews.name')"
            @press-enter="save"
          />
          <a-button type="primary" :disabled="!name.trim() || !ready" @click="save">{{
            $t('common.save')
          }}</a-button>
        </div>
        <a-checkbox v-if="filters.date === today" v-model:checked="relativeToday">
          {{ $t('tableViews.relativeToday') }}
        </a-checkbox>
        <p v-if="params?.username || params?.email" role="status" class="private-fields">
          {{ $t('tableViews.private') }}
        </p>
        <p>{{ $t('tableViews.description') }}</p>
        <div class="view-entry">
          <a-button size="small" :disabled="!ready || !Object.keys(filters).length" @click="share">
            <LinkOutlined /> {{ $t('tableViews.share') }}
          </a-button>
          <a-button type="link" size="small" @click="reset">{{ $t('tableViews.reset') }}</a-button>
        </div>
      </div>
    </template>
    <a-button type="text" size="small" :aria-label="$t('tableViews.title')" :aria-expanded="open">
      <TableOutlined /> {{ $t('tableViews.trigger') }} <DownOutlined />
    </a-button>
  </a-popover>
</template>

<script setup lang="ts">
import type { ProTableRequestParams } from '@/types/pro';
import type { TableLayout, TableView, TableViewKey } from '@/utils/tableViews';

import { DeleteOutlined, DownOutlined, LinkOutlined, TableOutlined } from '@antdv-next/icons';
import { App } from 'antdv-next';
import dayjs from 'dayjs';
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { $t } from '@/locales';
import { copyToClipboard } from '@/utils/helpers';
import {
  loadTablePreferences,
  saveTablePreferences,
  shareableFilters,
  TABLE_VIEW_PATHS,
} from '@/utils/tableViews';

const props = defineProps<{
  userId: string;
  viewKey: TableViewKey;
  params?: ProTableRequestParams;
  loading: boolean;
  captureLayout: () => TableLayout;
}>();
const emit = defineEmits<{ apply: [id: string]; reset: []; detach: [] }>();

const { message, modal } = App.useApp();
const route = useRoute();
const router = useRouter();
const open = ref(false);
const name = ref('');
const views = shallowRef<TableView[]>([]);
const today = ref('');
const relativeToday = ref(false);
const ready = computed(() => !!props.params && !props.loading);
const filters = computed(() => shareableFilters(props.viewKey, props.params ?? {}));

function readViews(): TableView[] {
  return loadTablePreferences(props.userId, props.viewKey).views;
}

watch(open, (value) => {
  if (!value) return;
  views.value = readViews();
  today.value = dayjs().format('YYYY-MM-DD');
  relativeToday.value = false;
});

function writeViews(next: TableView[]): boolean {
  if (!saveTablePreferences(props.userId, props.viewKey, { views: next })) {
    message.error($t('tableViews.storageError'));
    return false;
  }
  views.value = next;
  return true;
}

function save(): void {
  const label = name.value.trim();
  if (!label || !ready.value) return;
  const current = readViews();
  if (current.some((view) => view.name === label)) {
    message.warning($t('tableViews.duplicate'));
    return;
  }
  const selected = { ...filters.value };
  if (relativeToday.value && selected.date === today.value) selected.date = 'today';
  const view = {
    id: crypto.getRandomValues(new Uint32Array(2)).join('-'),
    name: label,
    filters: selected,
    layout: props.captureLayout(),
  };
  if (writeViews([view, ...current])) {
    name.value = '';
    message.success($t('tableViews.saved'));
  }
}

function removeView(view: TableView): void {
  modal.confirm({
    title: $t('tableViews.remove', { name: view.name }),
    okText: $t('common.delete'),
    okButtonProps: { danger: true },
    onOk() {
      if (
        writeViews(readViews().filter((item) => item.id !== view.id)) &&
        route.query.view === view.id
      ) {
        emit('detach');
      }
    },
  });
}

function openView(id: string): void {
  open.value = false;
  emit('apply', id);
}

function reset(): void {
  open.value = false;
  emit('reset');
}

async function share(): Promise<void> {
  const { href } = router.resolve({ path: TABLE_VIEW_PATHS[props.viewKey], query: filters.value });
  const copied = await copyToClipboard(new URL(href, window.location.href).href);
  if (copied) message.success($t('common.copySuccess'));
  else message.error($t('common.copyFailed'));
}
</script>

<style scoped>
.table-views {
  display: grid;
  width: min(304px, calc(100vw - 52px));
  gap: 10px;
}

.table-views p {
  font-size: 12px;
  line-height: 1.55;
  color: var(--color-text-secondary);
  margin: 0;
}

.table-views .private-fields {
  padding-inline-start: 8px;
  border-inline-start: 3px solid var(--color-warning);
  color: var(--color-text-primary);
}

.view-list {
  max-height: min(28vh, 220px);
  overflow-y: auto;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border-secondary);
}

.view-entry {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.view-name {
  flex: 1;
  min-width: 0;
  justify-content: flex-start;
}

.view-name span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
