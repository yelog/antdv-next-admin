<template>
  <a-drawer v-model:open="visible" :title="$t('settings.title')" placement="right" :size="320">
    <div class="settings-drawer">
      <!-- Theme Color -->
      <div class="settings-section">
        <h4>{{ $t('settings.themeColor') }}</h4>
        <div class="color-picker">
          <button
            v-for="color in PRESET_COLORS"
            type="button"
            :aria-label="$t('settings.colors.' + color.value)"
            :aria-pressed="
              settingsStore.primaryColor === color.value && !settingsStore.customPrimaryColor
            "
            :key="color.value"
            :class="[
              'color-item',
              {
                active:
                  settingsStore.primaryColor === color.value && !settingsStore.customPrimaryColor,
              },
            ]"
            :style="{ backgroundColor: color.hex }"
            @click="settingsStore.setPrimaryColor(color.value)"
          >
            <CheckOutlined
              v-if="settingsStore.primaryColor === color.value && !settingsStore.customPrimaryColor"
            />
          </button>
          <a-color-picker
            :value="settingsStore.primaryColorHex"
            value-format="hex"
            :presets="colorPresets"
            @update:value="settingsStore.setCustomPrimaryColor"
          >
            <button
              type="button"
              :aria-label="$t('settings.themeColor')"
              :class="[
                'color-item',
                'color-picker-trigger',
                { active: !!settingsStore.customPrimaryColor },
              ]"
            >
              <CheckOutlined v-if="settingsStore.customPrimaryColor" />
              <span v-else class="picker-icon">+</span>
            </button>
          </a-color-picker>
        </div>
      </div>

      <!-- Sidebar Theme -->
      <div class="settings-section">
        <h4>{{ $t('settings.sidebarTheme') }}</h4>
        <a-radio-group v-model:value="settingsStore.sidebarTheme">
          <a-radio value="light">{{ $t('settings.light') }}</a-radio>
          <a-radio value="dark">{{ $t('settings.dark') }}</a-radio>
        </a-radio-group>
      </div>

      <!-- Layout Mode -->
      <div class="settings-section">
        <h4>{{ $t('settings.layoutMode') }}</h4>
        <a-radio-group v-model:value="settingsStore.layoutMode">
          <a-radio value="vertical">{{ $t('settings.vertical') }}</a-radio>
          <a-radio value="horizontal">{{ $t('settings.horizontal') }}</a-radio>
        </a-radio-group>
      </div>

      <!-- Page Animation -->
      <div class="settings-section">
        <h4>{{ $t('settings.pageAnimation') }}</h4>
        <a-select
          v-model:value="settingsStore.pageAnimation"
          :options="pageAnimationOptions"
          :aria-label="$t('settings.pageAnimation')"
          style="width: 100%"
        />
        <div v-if="settingsStore.prefersReducedMotion" class="hint">
          {{ $t('settings.reducedMotionHint') }}
        </div>
      </div>

      <!-- Gray Mode -->
      <div class="settings-section">
        <h4>{{ $t('settings.grayMode') }}</h4>
        <a-switch v-model:checked="settingsStore.grayMode" />
        <div class="hint">{{ $t('settings.grayModeHint') }}</div>
      </div>

      <!-- Remember Tab State -->
      <div class="settings-section">
        <h4>{{ $t('settings.rememberTabState') }}</h4>
        <a-switch v-model:checked="settingsStore.rememberTabState" />
        <div class="hint">{{ $t('settings.rememberTabStateHint') }}</div>
      </div>

      <!-- AI Chat Split Panel -->
      <div v-if="layoutStore.canUseAiCollab" class="settings-section">
        <h4>{{ $t('settings.aiCollab') }}</h4>
        <a-switch
          :checked="layoutStore.aiEntryVisible"
          :aria-label="$t('settings.aiCollab')"
          @change="handleAiEntryChange"
        />
        <div class="hint">{{ $t('settings.aiCollabHint') }}</div>
      </div>

      <!-- Language Switch -->
      <div class="settings-section">
        <h4>{{ $t('settings.languageSwitch') }}</h4>
        <a-switch
          :checked="settingsStore.showLanguageSwitch"
          @change="handleLanguageSwitchChange"
        />
        <div class="hint">{{ $t('settings.languageSwitchHint') }}</div>
      </div>

      <!-- Actions -->
      <div class="settings-actions">
        <a-button block type="primary" @click="copyPreferences">
          <CopyOutlined /> {{ $t('settings.copyPreferences') }}
        </a-button>
        <p class="copy-hint">{{ $t('settings.copyPreferencesHint') }}</p>
        <a-button block @click="handleReset">
          {{ $t('settings.reset') }}
        </a-button>
      </div>
    </div>
  </a-drawer>
</template>

<script setup lang="ts">
import type { AppPreferences } from '@/settings';
import type { PrimaryColor } from '@/types/layout';

import { CheckOutlined, CopyOutlined } from '@antdv-next/icons';
import { App } from 'antdv-next';
import { computed, watch } from 'vue';

import { $t } from '@/locales';
import { defaultPreferences } from '@/settings';
import { useLayoutStore } from '@/stores/layout';
import { PRIMARY_COLOR_HEX_MAP, useSettingsStore } from '@/stores/settings';
import { useThemeStore } from '@/stores/theme';
import { copyToClipboard } from '@/utils/helpers';

const visible = defineModel<boolean>('open', { default: false });
const settingsStore = useSettingsStore();
const layoutStore = useLayoutStore();
const themeStore = useThemeStore();
const { modal, message } = App.useApp();

const PRESET_COLORS = (Object.keys(PRIMARY_COLOR_HEX_MAP) as PrimaryColor[]).map((value) => ({
  value,
  hex: PRIMARY_COLOR_HEX_MAP[value],
}));

const colorPresets = computed(() => [
  { label: $t('settings.themeColor'), colors: PRESET_COLORS.map((color) => color.hex) },
]);

async function copyPreferences(): Promise<void> {
  const preferences: AppPreferences = {
    themeMode: themeStore.mode,
    primaryColor: settingsStore.primaryColor,
    customPrimaryColor: settingsStore.customPrimaryColor,
    sidebarTheme: settingsStore.sidebarTheme,
    layoutMode: settingsStore.layoutMode,
    pageAnimation: settingsStore.pageAnimation,
    grayMode: settingsStore.grayMode,
    rememberTabState: settingsStore.rememberTabState,
    showLanguageSwitch: settingsStore.showLanguageSwitch,
  };
  const copied = await copyToClipboard(JSON.stringify(preferences, null, 2));
  if (copied) message.success($t('common.copySuccess'));
  else message.error($t('common.copyFailed'));
}

const pageAnimationOptions = computed(() => [
  { label: $t('settings.fade'), value: 'fade' },
  { label: $t('settings.slideLeft'), value: 'slide-left' },
  { label: $t('settings.slideRight'), value: 'slide-right' },
  { label: $t('settings.slideUp'), value: 'slide-up' },
  { label: $t('settings.slideDown'), value: 'slide-down' },
  { label: $t('settings.zoom'), value: 'zoom' },
  { label: $t('settings.zoomBig'), value: 'zoom-big' },
  { label: $t('settings.none'), value: 'none' },
]);

// Watch store changes and save to localStorage
watch(
  () => settingsStore.sidebarTheme,
  (value) => {
    settingsStore.setSidebarTheme(value);
  },
);

watch(
  () => settingsStore.layoutMode,
  (value) => {
    settingsStore.setLayoutMode(value);
  },
);

watch(
  () => settingsStore.pageAnimation,
  (value) => {
    settingsStore.setPageAnimation(value);
  },
);

watch(
  () => settingsStore.grayMode,
  (value) => {
    settingsStore.setGrayMode(value);
  },
);

watch(
  () => settingsStore.rememberTabState,
  (value) => {
    settingsStore.setRememberTabState(value);
  },
);

const handleReset = () => {
  modal.confirm({
    title: $t('settings.confirmReset'),
    onOk: () => {
      settingsStore.resetSettings();
      themeStore.setTheme(defaultPreferences.themeMode, { withTransition: false });
      layoutStore.setAiEntryVisible(true);
      layoutStore.setAiCollabEnabled(false);
    },
  });
};

const handleAiEntryChange = (checked: boolean) => {
  layoutStore.setAiEntryVisible(checked);
};

const handleLanguageSwitchChange = (checked: boolean) => {
  settingsStore.setShowLanguageSwitch(checked);
};
</script>

<style scoped lang="scss">
.settings-drawer {
  .settings-section {
    margin-bottom: var(--spacing-lg);

    h4 {
      margin-bottom: var(--spacing-sm);
      font-weight: var(--font-weight-medium);
      color: var(--color-text-primary);
    }

    .color-picker {
      display: flex;
      gap: var(--spacing-sm);
      flex-wrap: wrap;

      .color-item {
        width: 32px;
        height: 32px;
        border-radius: var(--radius-base);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all var(--duration-slow) var(--ease-out);
        border: 2px solid transparent;
        flex-shrink: 0;

        @media (prefers-reduced-motion: no-preference) {
          &:hover {
            transform: scale(1.1);
          }
        }

        &.active {
          border-color: #fff;
          box-shadow: 0 0 0 2px var(--color-primary);
        }

        .anticon {
          color: #fff;
          font-size: 16px;
        }
      }

      .color-picker-trigger {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        position: relative;

        .picker-icon {
          color: #fff;
          font-size: 20px;
          font-weight: bold;
        }

        &.active {
          background: var(--ant-primary-color);
        }
      }
    }

    .hint {
      margin-top: var(--spacing-xs);
      font-size: var(--font-size-xs);
      color: var(--color-text-muted);
    }
  }

  .copy-hint {
    margin: var(--spacing-sm) 0 var(--spacing-md);
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
    overflow-wrap: anywhere;
  }

  .settings-actions {
    margin-top: var(--spacing-xl);
    padding-top: var(--spacing-lg);
    border-top: 1px solid var(--color-border-secondary);
  }
}
</style>
