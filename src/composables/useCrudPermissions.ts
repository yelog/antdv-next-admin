import { computed, type ComputedRef } from 'vue';

import { usePermission } from '@/composables/usePermission';

interface CrudPermissions {
  canCreate: ComputedRef<boolean>;
  canEdit: ComputedRef<boolean>;
  canDelete: ComputedRef<boolean>;
}

export function useCrudPermissions(
  resource: 'system.role' | 'system.permission' | 'system.dept' | 'system.config' | 'system.dict',
): CrudPermissions {
  const { can } = usePermission();
  return {
    canCreate: computed(() => can(`${resource}.create`)),
    canEdit: computed(() => can(`${resource}.edit`)),
    canDelete: computed(() => can(`${resource}.delete`)),
  };
}
