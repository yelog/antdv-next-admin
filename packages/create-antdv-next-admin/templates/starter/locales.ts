import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { createI18n } from 'vue-i18n';

import { businessMessages } from '@/router/modules';

import zhCN from './zh-CN';

export const SUPPORTED_LOCALES = ['zh-CN'];
export const LOCALE_NATIVE_LABELS: Record<string, string> = {
  'zh-CN': '简体中文',
  'en-US': 'English',
  'ja-JP': '日本語',
  'ko-KR': '한국어',
};

dayjs.locale('zh-cn');
const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: { 'zh-CN': { ...zhCN, business: businessMessages('zh-CN') } },
});

export function getLocale(): string {
  return i18n.global.locale.value;
}

export function $t(key: string, ...args: unknown[]): string {
  return (i18n.global.t as (key: string, ...args: unknown[]) => string)(key, ...args);
}

export default i18n;
