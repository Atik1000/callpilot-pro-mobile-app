import { useQuery } from '@tanstack/react-query';
import { SERVICE_MODE } from '../services/config';
import { mobileApi, type Capabilities } from '../services/mobileApi';
import { useAuthStore } from '../store/authStore';

const MOCK: Capabilities = {
  version: 1,
  business_uid: 'mock-business',
  device_uid: 'mock-device',
  can_manage: true,
  role: 'admin',
  mode: 'observe',
  connections: { jobadder: true, ai: true, email: true, timesheet_portal: false },
  features: {},
};

/**
 * Business, role and feature flags for this handset (guide section 11).
 * `can_manage` gates settings/admin actions; `role` gates team/supervision.
 * Null while loading or when the backend has no mobile routes.
 */
export function useCapabilities(): Capabilities | null {
  const signedIn = useAuthStore((s) => s.stage === 'signedIn');
  const { data } = useQuery({
    queryKey: ['mobile-capabilities'],
    queryFn: () => (SERVICE_MODE === 'live' ? mobileApi.capabilities() : Promise.resolve(MOCK)),
    enabled: signedIn,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  return data ?? null;
}

export const canManage = (c: Capabilities | null) => Boolean(c?.can_manage);
export const isManagerOrAdmin = (c: Capabilities | null) => c?.role === 'manager' || c?.role === 'admin' || Boolean(c?.can_manage);
