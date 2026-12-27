import { usesMockData } from '@/constants/environment';

import { selectBackend } from './registry';

export const backend = selectBackend(
  usesMockData ? 'default' : import.meta.env.VITE_BACKEND_ADAPTER,
  import.meta.env.VITE_API_BASE_URL,
);
