import { invokeEdgeFunction } from './edgeFunctions';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';

export type IntegrationConnectionPublic = {
  id: string;
  provider_slug: string;
  label?: string | null;
  status: string;
  credentials_environment?: string | null;
  last_tested_at?: string | null;
  last_error?: string | null;
};

export type IntegrationTestResult = {
  tested: boolean;
  ok: boolean;
  detail?: string;
  code?: string;
};

export async function testIntegrationConnection(input: {
  providerSlug: string;
  credentials?: Record<string, unknown>;
  environment?: 'sandbox' | 'production';
}): Promise<IntegrationTestResult> {
  if (isDemoMode()) {
    return { tested: true, ok: false, detail: 'מצב הדגמה — אין חיבור לשרת', code: 'DEMO' };
  }
  const data = await invokeEdgeFunction<IntegrationTestResult & { error?: string }>(
    'save-integration-connection',
    {
      provider_slug: input.providerSlug,
      credentials: input.credentials ?? {},
      test_only: true,
      environment: input.environment ?? 'sandbox',
    },
  );
  if (data.error) {
    return { tested: true, ok: false, detail: data.error, code: (data as { code?: string }).code };
  }
  return data;
}

export async function disconnectIntegration(providerSlug: string): Promise<void> {
  if (isDemoMode()) return;
  await invokeEdgeFunction('save-integration-connection', {
    provider_slug: providerSlug,
    disconnect: true,
  });
}

export async function fetchIntegrationConnections(): Promise<IntegrationConnectionPublic[]> {
  if (isDemoMode()) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('business_integration_connections_public')
    .select(
      'id, provider_slug, label, status, credentials_environment, last_tested_at, last_error',
    )
    .order('provider_slug');
  throwIfError(error);
  return (data ?? []) as IntegrationConnectionPublic[];
}

export async function saveIntegrationConnection(input: {
  providerSlug: string;
  credentials: Record<string, unknown>;
  environment?: 'sandbox' | 'production';
  label?: string;
}): Promise<{ success: boolean; connection?: IntegrationConnectionPublic; error?: string; code?: string }> {
  if (isDemoMode()) {
    return { success: false, error: 'מצב הדגמה — אין שמירה', code: 'DEMO' };
  }
  const data = await invokeEdgeFunction<{
    success?: boolean;
    connection?: IntegrationConnectionPublic;
    error?: string;
    code?: string;
  }>('save-integration-connection', {
    provider_slug: input.providerSlug,
    credentials: input.credentials,
    environment: input.environment ?? 'sandbox',
    label: input.label,
  });
  if (data.error) {
    return { success: false, error: data.error, code: data.code };
  }
  return { success: Boolean(data.success), connection: data.connection };
}