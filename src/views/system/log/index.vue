<template>
  <div class="page-container">
    <div class="log-container">
      <a-tabs id="system-log-tabs" v-model:activeKey="activeTab">
        <a-tab-pane key="operation" :tab="t('log.operationLog')">
          <ProTable
            view-key="operationLogs"
            ref="operationTableRef"
            :key="'operation-' + operationRefreshKey"
            :columns="operationColumns"
            :request="loadOperationLogs"
            :toolbar="{ title: t('log.operationLog') }"
            :search="{ formItems: operationSearchFormItems, submitOnly: true }"
          >
            <template #toolbar-actions="{ fillSearchFields }">
              <LogFilterAssistant
                v-if="activeTab === 'operation' && can(PERMISSIONS.SYSTEM_LOG_VIEW)"
                @apply="fillSearchFields"
              />
              <SystemActions
                v-if="canClear"
                :remove-label="t('log.clearLog')"
                :remove="() => handleClearLog('operation')"
              />
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'module'">
                {{
                  te(`log.modules.${record.module}`)
                    ? t(`log.modules.${record.module}`)
                    : record.module
                }}
              </template>
              <template v-if="column.key === 'action'">
                <a-tag :color="actionColorMap[record.action] || 'default'">
                  {{ t(`log.actionTypes.${record.action}`) || record.action }}
                </a-tag>
              </template>
              <template v-if="column.key === 'status'">
                <ProStatus :value="record.status" :status-map="logStatusMap" />
              </template>
              <template v-if="column.key === 'duration'">
                <span
                  :style="{
                    color:
                      record.duration > 300
                        ? '#ff4d4f'
                        : record.duration > 100
                          ? '#faad14'
                          : '#52c41a',
                  }"
                >
                  {{ record.duration }}ms
                </span>
              </template>
            </template>
          </ProTable>
        </a-tab-pane>

        <a-tab-pane key="login" :tab="t('log.loginLog')">
          <ProTable
            ref="loginTableRef"
            :key="'login-' + loginRefreshKey"
            :columns="loginColumns"
            :request="loadLoginLogs"
            :toolbar="{ title: t('log.loginLog') }"
            :search="{ formItems: loginSearchFormItems }"
          >
            <template #toolbar-actions>
              <SystemActions
                v-if="canClear"
                :remove-label="t('log.clearLog')"
                :remove="() => handleClearLog('login')"
              />
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'status'">
                <ProStatus :value="record.status" :status-map="logStatusMap" />
              </template>
            </template>
          </ProTable>
        </a-tab-pane>
      </a-tabs>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ProFormItem, ProTableColumn, ProStatusMap } from '@/types/pro';

import { message, Modal } from 'antdv-next';
import dayjs from 'dayjs';
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { getOperationLogList, getLoginLogList, clearOperationLog, clearLoginLog } from '@/api/log';
import SystemActions from '@/components/Common/SystemActions.vue';
import ProStatus from '@/components/Pro/ProStatus/index.vue';
import ProTable from '@/components/Pro/ProTable/index.vue';
import { usePermission } from '@/composables/usePermission';
import { PERMISSIONS } from '@/constants/permissions';
import { LOG_FILTER_VALUES, logFilterLabelKey } from '@/utils/logFilterIntent';

import LogFilterAssistant from './LogFilterAssistant.vue';

const { t, te } = useI18n();
const route = useRoute();
const { can } = usePermission();
const canClear = computed(() => can('system.log.clear'));

const logStatusMap = computed<ProStatusMap>(() => ({
  success: { text: t('log.success'), color: '#52c41a' },
  fail: { text: t('log.fail'), color: '#ff4d4f' },
}));

const activeTab = ref('operation');
const operationRefreshKey = ref(0);
const loginRefreshKey = ref(0);

const actionColorMap: Record<string, string> = {
  login: 'blue',
  logout: 'default',
  create: 'green',
  update: 'orange',
  delete: 'red',
  export: 'purple',
  import: 'cyan',
  other: 'default',
};

// operation log search form items
const operationSearchFormItems = computed<ProFormItem[]>(() => [
  { name: 'username', label: t('log.operationUser'), type: 'input' },
  {
    name: 'module',
    label: t('log.operationModule'),
    type: 'select',
    options: LOG_FILTER_VALUES.module.map((value) => ({
      label: t(logFilterLabelKey('module', value)),
      value,
    })),
  },
  {
    name: 'action',
    label: t('log.operationType'),
    type: 'select',
    options: LOG_FILTER_VALUES.action.map((value) => ({
      label: t(logFilterLabelKey('action', value)),
      value,
    })),
  },
  {
    name: 'status',
    label: t('common.status'),
    type: 'select',
    options: LOG_FILTER_VALUES.status.map((value) => ({
      label: t(logFilterLabelKey('status', value)),
      value,
    })),
  },
  {
    name: 'date',
    label: t('log.operationDate'),
    type: 'datePicker',
    props: { valueFormat: 'YYYY-MM-DD', format: 'YYYY-MM-DD' },
  },
]);

// operation log columns
const operationColumns = computed<ProTableColumn[]>(() => [
  {
    title: t('log.operationUser'),
    dataIndex: 'username',
    key: 'username',
    width: 100,
  },
  {
    title: t('log.operationModule'),
    dataIndex: 'module',
    key: 'module',
    width: 110,
  },
  {
    title: t('log.operationType'),
    dataIndex: 'action',
    key: 'action',
    width: 90,
  },
  {
    title: t('log.operationDescription'),
    dataIndex: 'description',
    key: 'description',
    ellipsis: true,
  },
  {
    title: t('log.requestMethod'),
    dataIndex: 'method',
    key: 'method',
    width: 90,
  },
  {
    title: t('log.ipAddress'),
    dataIndex: 'ip',
    key: 'ip',
    width: 130,
  },
  {
    title: t('common.status'),
    dataIndex: 'status',
    key: 'status',
    width: 80,
  },
  {
    title: t('log.duration'),
    dataIndex: 'duration',
    key: 'duration',
    width: 80,
  },
  {
    title: t('log.operationTime'),
    dataIndex: 'createTime',
    key: 'createTime',
    width: 170,
  },
]);

// login log search form items
const loginSearchFormItems = computed<ProFormItem[]>(() => [
  { name: 'username', label: t('log.username'), type: 'input' },
  { name: 'ip', label: t('log.ipAddress'), type: 'input' },
  {
    name: 'status',
    label: t('common.status'),
    type: 'select',
    options: [
      { label: t('log.success'), value: 'success' },
      { label: t('log.fail'), value: 'fail' },
    ],
  },
]);

// login log columns
const loginColumns = computed<ProTableColumn[]>(() => [
  {
    title: t('log.username'),
    dataIndex: 'username',
    key: 'username',
    width: 120,
  },
  {
    title: t('log.ipAddress'),
    dataIndex: 'ip',
    key: 'ip',
    width: 140,
  },
  {
    title: t('log.browser'),
    dataIndex: 'browser',
    key: 'browser',
    width: 130,
  },
  {
    title: t('log.os'),
    dataIndex: 'os',
    key: 'os',
    width: 130,
  },
  {
    title: t('common.status'),
    dataIndex: 'status',
    key: 'status',
    width: 80,
  },
  {
    title: t('log.message'),
    dataIndex: 'message',
    key: 'message',
    ellipsis: true,
  },
  {
    title: t('log.loginTime'),
    dataIndex: 'createTime',
    key: 'createTime',
    width: 170,
  },
]);

watch(
  () => route.fullPath,
  () => {
    const { view, date, status, module, action } = route.query;
    if (route.path === '/system/log' && (view || date || status || module || action)) {
      activeTab.value = 'operation';
    }
  },
);

const loadOperationLogs = async (params: Record<string, unknown>) => {
  try {
    const { date } = params;
    const hasDate = typeof date === 'string' && dayjs(date).format('YYYY-MM-DD') === date;
    const response = await getOperationLogList({
      startTime: hasDate ? `${date} 00:00:00` : undefined,
      endTime: hasDate ? `${date} 23:59:59` : undefined,
      username: params.username as string,
      module: params.module as string,
      action: params.action as string,
      status: params.status as string,
      page: params.current as number,
      pageSize: params.pageSize as number,
    });
    if (response.code === 200) {
      return {
        data: response.data.list,
        total: response.data.total,
        success: true,
      };
    }
  } catch (error: unknown) {
    console.error(t('log.loadOperationLogFailed'), (error as Error).message);
  }
  return { data: [], total: 0, success: false };
};

const loadLoginLogs = async (params: Record<string, unknown>) => {
  try {
    const response = await getLoginLogList({
      username: params.username as string,
      ip: params.ip as string,
      status: params.status as string,
      page: params.current as number,
      pageSize: params.pageSize as number,
    });
    if (response.code === 200) {
      return {
        data: response.data.list,
        total: response.data.total,
        success: true,
      };
    }
  } catch (error: unknown) {
    console.error(t('log.loadLoginLogFailed'), (error as Error).message);
  }
  return { data: [], total: 0, success: false };
};

function handleClearLog(tab: 'operation' | 'login'): void {
  if (!canClear.value) return;
  const isOperation = tab === 'operation';
  Modal.confirm({
    title: t('log.confirmClear'),
    content: t(isOperation ? 'log.confirmClearOperation' : 'log.confirmClearLogin'),
    okText: t('log.clearLog'),
    cancelText: t('common.cancel'),
    okButtonProps: { danger: true },
    autoFocusButton: 'cancel',
    onOk: async () => {
      if (!canClear.value) return;
      try {
        const response = await (isOperation ? clearOperationLog() : clearLoginLog());
        if (response.code === 200) {
          message.success(t('log.clearSuccess'));
          if (isOperation) operationRefreshKey.value++;
          else loginRefreshKey.value++;
        } else {
          message.error(response.message || t('log.clearFailed'));
        }
      } catch {
        message.error(t('log.clearFailed'));
      }
    },
  });
}
</script>

<style scoped lang="scss">
.log-container {
  background: var(--color-bg-container);
  border-radius: 8px;
  padding: 16px 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.ant-tabs) {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  :deep(.ant-tabs-body-holder) {
    flex: 1;
    min-height: 0;
  }

  :deep(.ant-tabs-body) {
    height: 100%;
  }

  :deep(.ant-tabs-tabpane) {
    height: 100%;
  }

  :deep(.ant-tabs-nav) {
    margin-bottom: 8px;
  }

  :deep(.ant-table-thead > tr > th),
  :deep(.ant-table-thead > tr > td) {
    background: var(--color-fill-quaternary);
  }
}
</style>
