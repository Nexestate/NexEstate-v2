import { getDashboardPath } from './roles';
import { SIGNUP_ROLES, type SignupRole } from './authErrors';
import type { Profile, UserRole } from '../types';

export const REGISTER_PUBLISH_PATH = '/register?role=owner&intent=publish';

const BROKER_PUBLISH_ROLES: UserRole[] = [
  'broker',
  'admin',
  'superadmin',
  'owner',
  'manager',
  'partner',
];

export function getPublishAdPath(user: Profile | null): string {
  if (!user) return REGISTER_PUBLISH_PATH;
  if (BROKER_PUBLISH_ROLES.includes(user.role)) {
    return '/broker/marketing-listings';
  }
  return getDashboardPath(user.role);
}

export function parseRegisterRoleParam(role: string | null, intent: string | null): UserRole {
  if (role && SIGNUP_ROLES.includes(role as SignupRole)) {
    return role as SignupRole;
  }
  if (intent === 'publish') return 'owner';
  return 'broker';
}
