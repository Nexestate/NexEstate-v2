/** SUMIT — placeholder test until official sandbox credentials are available. */
export async function sumitAdapterTest(credentials: Record<string, unknown>) {
  const apiKey = String(credentials?.api_key ?? '').trim();
  if (!apiKey) {
    return {
      ok: false as const,
      code: 'missing_credentials' as const,
      detail: 'נדרש מפתח API מ-SUMIT.',
    };
  }
  return {
    ok: false as const,
    code: 'not_implemented' as const,
    detail: 'אימות SUMIT טרם הוגדר — נדרש חשבון Sandbox רשמי. המפתח לא נשמר כמחובר.',
  };
}

export const sumitAdapter = { testConnection: sumitAdapterTest };