export type ProviderConnectionTestResult =
  | { ok: true; detail?: string }
  | { ok: false; code: 'missing_credentials' | 'unsupported' | 'network' | 'rejected'; detail: string };

export type IntegrationProviderAdapter = {
  slug: string;
  /** No network when credentials absent — safe for UI smoke. */
  testConnection(credentials: Record<string, unknown> | null | undefined): Promise<ProviderConnectionTestResult>;
};