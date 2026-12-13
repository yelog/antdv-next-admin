import { describe, expect, it } from 'vitest';

import * as menuIcons from '@/components/Icon/menuIcons';
import { basicRoutes, asyncRoutes } from '@/router/routes';
import { flattenRoutes } from '@/router/utils';
import { parseIconName } from '@/utils/iconName';

describe('route icon protocol', () => {
  it('renders built-in Antdv menu icons without fetching the complete catalogue', () => {
    for (const route of flattenRoutes([...basicRoutes, ...asyncRoutes])) {
      const icon = parseIconName(route.meta?.icon);
      if (icon?.kind === 'antdv-next') {
        expect(Object.hasOwn(menuIcons, icon.value), route.path).toBe(true);
      }
    }
  });

  it('keeps legacy bare Antdv icon names compatible', () => {
    expect(parseIconName('DashboardOutlined')).toEqual({
      kind: 'antdv-next',
      value: 'DashboardOutlined',
    });
    expect(parseIconName('StarFilled')).toEqual({
      kind: 'antdv-next',
      value: 'StarFilled',
    });
    expect(parseIconName('SmileTwoTone')).toEqual({
      kind: 'antdv-next',
      value: 'SmileTwoTone',
    });
  });

  it('normalizes explicit Antdv, Iconify and SVG prefixes', () => {
    expect(parseIconName('antdv-next:HomeOutlined')).toEqual({
      kind: 'antdv-next',
      value: 'HomeOutlined',
    });
    expect(parseIconName('antd:SettingOutlined')).toEqual({
      kind: 'antdv-next',
      value: 'SettingOutlined',
    });
    expect(parseIconName('iconify:ion:apps-outline')).toEqual({
      kind: 'iconify',
      value: 'ion:apps-outline',
    });
    expect(parseIconName('mdi:account-circle-outline')).toEqual({
      kind: 'iconify',
      value: 'mdi:account-circle-outline',
    });
    expect(parseIconName('svg:custom-menu-icon')).toEqual({
      kind: 'svg',
      value: 'custom-menu-icon',
    });
  });

  it('rejects empty icon values', () => {
    expect(parseIconName()).toBeUndefined();
    expect(parseIconName('   ')).toBeUndefined();
    expect(parseIconName('svg:')).toBeUndefined();
    expect(parseIconName('antdv-next:')).toBeUndefined();
  });
});
