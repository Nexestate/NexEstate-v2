import { invokeEdgeFunction } from './edgeFunctions';
import { isDemoMode } from './serviceHelpers';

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