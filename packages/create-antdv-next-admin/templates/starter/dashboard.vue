<template>
  <div class="page-container">
    <a-card :title="t('dashboard.workspaceTitle')">
      <p>{{ t('dashboard.welcomeUser', { name: auth.user?.realName || auth.user?.username }) }}</p>
      <a-space wrap>
        <RouterLink v-for="link in links" :key="link.path" :to="link.path">
          <a-button>{{ link.leafTitle }}</a-button>
        </RouterLink>
      </a-space>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useMenuDestinations } from '@/composables/useMenuDestinations';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const auth = useAuthStore();
const destinations = useMenuDestinations();
const links = computed(() =>
  destinations.value.filter((item) => item.path.startsWith('/') && item.path !== '/dashboard'),
);
</script>
