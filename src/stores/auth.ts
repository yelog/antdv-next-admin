import type { User, Role, Permission } from '@/types/auth';

import { defineStore } from 'pinia';
import { ref, computed, shallowRef } from 'vue';

import { backend } from '@/adapters';
import avatarImg from '@/assets/images/avatar-256.png';
import { usesMockData } from '@/constants/environment';
import { ALL_PERMISSION } from '@/constants/permissions';

const BACKEND_KEY = 'auth_backend';
const TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'user_info';
const TOKEN_EXPIRES_KEY = 'token_expires_at';
const USER_DATA_VERSION_KEY = 'user_data_version';

/**
 * Increment this version when the user data schema changes
 * (e.g. avatar format migration). Stale cached data from older
 * versions will be discarded so the next login / getUserInfo
 * call repopulates it with the current format.
 */
const CURRENT_USER_DATA_VERSION = 1;

const LEGACY_ASSET_AVATAR_PATTERN = /^\/assets\/avatar-[\w-]+\.png$/;

/**
 * Additional legacy patterns that should be migrated to DiceBear.
 * Covers common faker.image.avatar() output formats and old
 * asset paths that may be cached in localStorage.
 */
const LEGACY_AVATAR_PATTERNS = [
  // Old static asset paths
  /^\/assets\/images\/avatar\.png$/,
  /^\/assets\/avatar\.(png|jpg|jpeg|webp)$/,
  // faker.image.avatar() legacy formats (picsum, loremflickr, etc.)
  /^https?:\/\/picsum\.photos\/.*/,
  /^https?:\/\/loremflickr\.com\/.*/,
  // GitHub avatars (faker avatarGitHub)
  /^https?:\/\/avatars\.githubusercontent\.com\/u\/\d+.*/,
  // cloudflare-ipfs (old faker image provider)
  /^https?:\/\/cloudflare-ipfs\.com\/.*/,
];

const DEFAULT_TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join(''),
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

function isLegacyAvatar(avatar: string): boolean {
  if (LEGACY_ASSET_AVATAR_PATTERN.test(avatar)) {
    return true;
  }
  return LEGACY_AVATAR_PATTERNS.some((pattern) => pattern.test(avatar));
}

function normalizeUserInfo(userInfo: User): User {
  if (!isLegacyAvatar(userInfo.avatar)) {
    return userInfo;
  }

  return {
    ...userInfo,
    avatar: avatarImg,
  };
}

export const useAuthStore = defineStore('auth', () => {
  // The same origin can switch between demo, local Mock and different API contracts.
  const scope = JSON.stringify([usesMockData, backend.name, import.meta.env.VITE_API_BASE_URL]);
  function readSession(key: string): string | null {
    return localStorage.getItem(BACKEND_KEY) === scope ? localStorage.getItem(key) : null;
  }

  const token = ref(readSession(TOKEN_KEY));
  const refreshTokenValue = ref(readSession(REFRESH_TOKEN_KEY));
  const tokenExpiresAt = ref<number | null>(null);
  const user = ref<User | null>(null);
  const roles = ref<Role[]>([]);
  const permissions = ref<Permission[]>([]);
  const session = shallowRef({ id: 0, tokenRevision: 0 });
  let refreshPromise: Promise<string> | undefined;

  const savedExpires = readSession(TOKEN_EXPIRES_KEY);
  if (savedExpires) {
    tokenExpiresAt.value = parseInt(savedExpires, 10);
  }

  const isTokenExpired = computed(() => {
    if (!token.value) return true;
    if (!tokenExpiresAt.value) return false;
    return Date.now() >= tokenExpiresAt.value;
  });

  const isLoggedIn = computed(() => !!token.value && !!user.value && !isTokenExpired.value);
  const userRoles = computed(() => roles.value.map((role) => role.code));
  const userPermissions = computed(() => permissions.value.map((perm) => perm.code));

  const writeToken = (
    newToken: string | null,
    newRefreshToken?: string | null,
    expiresIn?: number,
  ) => {
    token.value = newToken;
    if (newToken) {
      localStorage.setItem(BACKEND_KEY, scope);
      localStorage.setItem(TOKEN_KEY, newToken);

      let expiresAt: number;
      if (expiresIn !== undefined && expiresIn > 0) {
        expiresAt = Date.now() + expiresIn * 1000;
      } else {
        const payload = decodeJwtPayload(newToken);
        if (payload?.exp && typeof payload.exp === 'number') {
          expiresAt = payload.exp * 1000;
        } else {
          expiresAt = Date.now() + DEFAULT_TOKEN_EXPIRY_MS;
        }
      }
      tokenExpiresAt.value = expiresAt;
      localStorage.setItem(TOKEN_EXPIRES_KEY, expiresAt.toString());
    } else {
      localStorage.removeItem(BACKEND_KEY);
      localStorage.removeItem(TOKEN_KEY);
      tokenExpiresAt.value = null;
      localStorage.removeItem(TOKEN_EXPIRES_KEY);
    }

    if (newRefreshToken !== undefined) {
      refreshTokenValue.value = newRefreshToken;
      if (newRefreshToken) {
        localStorage.setItem(REFRESH_TOKEN_KEY, newRefreshToken);
      } else {
        localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
    }
  };

  const setToken = (
    newToken: string | null,
    newRefreshToken?: string | null,
    expiresIn?: number,
  ): void => {
    refreshPromise = undefined;
    session.value = { id: session.value.id + 1, tokenRevision: 0 };
    writeToken(newToken, newRefreshToken, expiresIn);
  };

  const setUserInfo = (userInfo: User | null) => {
    const normalizedUserInfo = userInfo ? normalizeUserInfo(userInfo) : null;
    user.value = normalizedUserInfo;
    if (normalizedUserInfo) {
      roles.value = normalizedUserInfo.roles || [];
      permissions.value = normalizedUserInfo.permissions || [];
      localStorage.setItem(USER_KEY, JSON.stringify(normalizedUserInfo));
      localStorage.setItem(USER_DATA_VERSION_KEY, String(CURRENT_USER_DATA_VERSION));
    } else {
      roles.value = [];
      permissions.value = [];
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_DATA_VERSION_KEY);
    }
  };

  const login = async (username: string, password: string): Promise<void> => {
    const { login: loginApi, getUserInfo } = await import('@/api/auth');

    if (token.value || user.value) {
      logout();
    }

    const loginResult = await loginApi({ username, password });
    setToken(
      loginResult.data.token,
      loginResult.data.refreshToken ?? null,
      loginResult.data.expiresIn,
    );

    const loginSession = session.value.id;
    try {
      const userInfo = await getUserInfo();
      if (loginSession !== session.value.id) throw new Error('Session changed during login');
      setUserInfo(userInfo.data);
    } catch (error) {
      if (loginSession === session.value.id) logout();
      throw error;
    }
  };

  const logout = () => {
    setToken(null, null);
    setUserInfo(null);
  };

  const refreshToken = (observedRevision = session.value.tokenRevision): Promise<string> => {
    if (refreshPromise) {
      return refreshPromise;
    }

    const currentSession = session.value;
    if (observedRevision !== currentSession.tokenRevision && token.value) {
      return Promise.resolve(token.value);
    }

    const currentRefreshToken = refreshTokenValue.value;
    if (!backend.auth.refresh || (!currentRefreshToken && !backend.auth.refreshViaCookie)) {
      return Promise.reject(new Error('No refresh token available'));
    }

    const pending = (async () => {
      const { refreshToken: refreshTokenApi } = await import('@/api/auth');
      if (currentSession.id !== session.value.id) {
        throw new Error('Session changed before token refresh');
      }

      const result = await refreshTokenApi(currentRefreshToken ?? undefined);
      if (currentSession.id !== session.value.id) {
        throw new Error('Session changed during token refresh');
      }

      writeToken(result.data.token, result.data.refreshToken, result.data.expiresIn);
      session.value = { id: currentSession.id, tokenRevision: currentSession.tokenRevision + 1 };
      return result.data.token;
    })();

    refreshPromise = pending;
    const clearRefresh = () => {
      if (refreshPromise === pending) {
        refreshPromise = undefined;
      }
    };
    void pending.then(clearRefresh, clearRefresh);
    return pending;
  };

  const hasRole = (role: string): boolean => {
    return userRoles.value.includes(role);
  };

  const hasAnyRole = (roleList: string[]): boolean => {
    return roleList.some((role) => hasRole(role));
  };

  const hasAllRoles = (roleList: string[]): boolean => {
    return roleList.every((role) => hasRole(role));
  };

  const hasPermission = (permission: string): boolean => {
    return (
      userPermissions.value.includes(ALL_PERMISSION) || userPermissions.value.includes(permission)
    );
  };

  const hasAnyPermission = (permissionList: string[]): boolean => {
    return permissionList.some((perm) => hasPermission(perm));
  };

  const hasAllPermissions = (permissionList: string[]): boolean => {
    return permissionList.every((perm) => hasPermission(perm));
  };

  const initAuth = () => {
    if (isTokenExpired.value && token.value) {
      logout();
      return;
    }

    // Discard cached user data written by an older version of the app
    const cachedVersion = readSession(USER_DATA_VERSION_KEY);
    if (cachedVersion !== null && parseInt(cachedVersion, 10) !== CURRENT_USER_DATA_VERSION) {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(USER_DATA_VERSION_KEY);
    }

    const savedUser = readSession(USER_KEY);
    if (savedUser) {
      try {
        const userInfo = JSON.parse(savedUser);
        // Re-normalise on every boot — catches legacy avatar URLs
        // that were stored before the current patterns were added.
        setUserInfo(userInfo);
      } catch (error) {
        console.error('Failed to parse saved user info:', error);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(USER_DATA_VERSION_KEY);
      }
    }
  };

  return {
    token,
    refreshTokenValue,
    tokenExpiresAt,
    user,
    roles,
    permissions,
    session,
    isTokenExpired,
    isLoggedIn,
    userRoles,
    userPermissions,
    setToken,
    setUserInfo,
    login,
    logout,
    refreshToken,
    hasRole,
    hasAnyRole,
    hasAllRoles,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    initAuth,
  };
});
