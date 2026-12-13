<template>
  <a-space :size="0">
    <a-button v-if="edit" type="link" size="small" @click="edit">
      {{ $t('common.edit') }}
    </a-button>
    <a-button v-if="addChild" type="link" size="small" @click="addChild">
      {{ $t('permission.addChild') }}
    </a-button>
    <a-dropdown
      v-if="remove"
      :menu="{
        items: [{ key: 'remove', label: removeLabel || $t('common.delete'), danger: true }],
      }"
      :trigger="['click']"
      placement="bottomRight"
      auto-focus
      @menu-click="remove"
    >
      <a-button type="text" size="small" aria-haspopup="menu">{{ $t('common.more') }}</a-button>
    </a-dropdown>
  </a-space>
</template>

<script setup lang="ts">
defineProps<{
  edit?: () => void;
  addChild?: () => void;
  remove?: () => void;
  removeLabel?: string;
}>();
</script>
