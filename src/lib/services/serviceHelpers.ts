/**
 * Shared helpers for Supabase service layer.
 * Demo data is returned ONLY when Supabase is not configured.
 */

import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../supabase';

export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

/** True when running without Supabase env vars (local demo). */
export function isDemoMode(): boolean {
  return !isSupabaseConfigured;
}

/** Returns the Supabase client or null if not configured. */
export function getSupabaseClient(): SupabaseClient | null {
  return supabase;
}

/** Returns client or throws — use inside live Supabase code paths. */
export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new ServiceError('החיבור למערכת אינו זמין כרגע.', 'SUPABASE_NOT_CONFIGURED');
  }
  return supabase;
}

/** Relation or column missing in API schema (migration not applied yet). */
export function isMissingRelation(error: Pick<PostgrestError, 'code' | 'message'> | null): boolean {
  if (!error) return false;
  const msg = error.message ?? '';
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    error.code === 'PGRST204' ||
    /could not find the table/i.test(msg) ||
    /schema cache/i.test(msg)
  );
}

/** RPC missing from API schema (held SQL not applied yet). */
export function isMissingRpc(error: Pick<PostgrestError, 'code' | 'message'> | null): boolean {
  if (!error) return false;
  const msg = error.message ?? '';
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    /could not find the function/i.test(msg) ||
    /function .* does not exist/i.test(msg)
  );
}

/** Normalize Supabase errors into ServiceError. */
export function throwIfError(error: { message: string; code?: string } | null): void {
  if (!error) return;
  const msg = error.message ?? '';
  if (
    error.code === '42501' ||
    (/permission denied/i.test(msg) && /marketing_listing/i.test(msg))
  ) {
    throw new ServiceError(
      'אין הרשאה לגשת למודעות השיווק. אם הבעיה נמשכת אחרי רענון, פנו לתמיכה.',
      'PERMISSION',
    );
  }
  throw new ServiceError(msg, error.code);
}
