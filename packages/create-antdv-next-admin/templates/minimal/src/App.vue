<template>
  <a-config-provider :locale="zhCN">
    <a-app>
      <a-layout class="shell">
        <a-layout-header class="header">
          <RouterLink to="/"><img src="/logo.png" width="28" alt="" />{{ title }}</RouterLink>
        </a-layout-header>
        <a-layout-content class="content"><RouterView /></a-layout-content>
      </a-layout>
    </a-app>
  </a-config-provider>
</template>

<script setup lang="ts">
import zhCN from 'antdv-next/dist/locale/zh_CN';

const title = import.meta.env.VITE_APP_TITLE;
</script>

<style scoped>
.shell {
  min-height: 100dvh;
}
.header {
  background: white;
  border-bottom: 1px solid #e8e8e8;
}
.header a {
  display: inline-flex;
  gap: 12px;
  align-items: center;
  color: #182235;
  font-size: 18px;
  font-weight: 600;
}
.header,
.content {
  padding-inline: clamp(16px, 4vw, 60px);
}
.content {
  padding-block: 24px;
}
</style>
