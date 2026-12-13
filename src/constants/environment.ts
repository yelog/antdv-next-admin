export const isStarter = import.meta.env.MODE === 'starter';
export const isDemoBuild = !isStarter && import.meta.env.VITE_DEMO_MODE === 'true';
export const usesMockData =
  isDemoBuild || (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true');
