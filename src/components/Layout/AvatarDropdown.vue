<template>
  <a-dropdown :trigger="['click']" placement="bottomRight" :menu="menuProps">
    <div class="avatar-dropdown" aria-label="User menu" role="button" tabindex="0">
      <a-avatar :src="authStore.user?.avatar" :size="32">
        {{ authStore.user?.username?.charAt(0).toUpperCase() }}
      </a-avatar>
      <span class="username desktop-only">{{
        authStore.user?.realName || authStore.user?.username
      }}</span>
      <DownOutlined class="dropdown-icon desktop-only" />
    </div>
  </a-dropdown>
</template>

<script setup lang="ts">
import {
  DownOutlined,
  UserOutlined,
  GithubOutlined,
  BookOutlined,
  LogoutOutlined,
} from '@antdv-next/icons';
import { App } from 'antdv-next';
import { computed, h } from 'vue';
import { useRouter } from 'vue-router';

import { backend } from '@/adapters';
import { logout } from '@/api/auth';
import { isStarter } from '@/constants/environment';
import { $t } from '@/locales';
import { useAuthStore } from '@/stores/auth';
import { clearSessionState } from '@/utils/session';

const currentRouter = useRouter();
const authStore = useAuthStore();
const { modal } = App.useApp();

const handleMenuClick = ({ key }: { key: string }) => {
  switch (key) {
    case 'profile':
      currentRouter.push('/profile');
      break;
    case 'logout':
      modal.confirm({
        title: $t('layout.logout'),
        content: $t('layout.logoutConfirm'),
        okText: $t('common.confirm'),
        cancelText: $t('common.cancel'),
        onOk: async () => {
          const sessionId = authStore.session.id;
          try {
            if (backend.name !== 'default') await logout();
          } finally {
            if (authStore.session.id === sessionId) {
              clearSessionState(currentRouter);
              await currentRouter.push('/login');
            }
          }
        },
      });
      break;
  }
};

const menuProps = computed(() => ({
  items: [
    {
      key: 'profile',
      label: $t('layout.profile'),
      icon: h(UserOutlined),
    },
    ...(isStarter
      ? []
      : [
          {
            key: 'github',
            label: 'GitHub',
            icon: h(GithubOutlined),
            onClick: () => window.open('https://github.com/yelog/antdv-next-admin', '_blank'),
          },
          {
            key: 'docs',
            label: $t('layout.documentation'),
            icon: h(BookOutlined),
            onClick: () => window.open('https://antdv-next-admin-doc.yelog.org', '_blank'),
          },
        ]),
    {
      type: 'divider',
    },
    {
      key: 'logout',
      label: $t('layout.logout'),
      icon: h(LogoutOutlined),
    },
  ],
  onClick: handleMenuClick,
}));
</script>

<style scoped lang="scss">
.avatar-dropdown {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: 0 var(--spacing-sm);
  cursor: pointer;
  transition: all var(--duration-base) var(--ease-out);

  &:hover {
    background: var(--color-bg-layout);
    border-radius: var(--radius-base);
  }

  .username {
    font-size: var(--font-size-sm);
    color: var(--color-text-primary);
  }

  .dropdown-icon {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  // Mobile styles
  @media (max-width: 768px) {
    padding: 0;

    .desktop-only {
      display: none;
    }
  }
}
</style>
