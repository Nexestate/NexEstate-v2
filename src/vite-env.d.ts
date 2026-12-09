/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  /** Production app URL — set to https://nexestate.co on Vercel */
  readonly VITE_APP_URL?: string;
  readonly VITE_QA_DEMO?: string;
  readonly VITE_ENABLE_MARKETING_LISTING_DRAFT?: string;
  /** Finance Phase B ledger — requires finance draft migrations; off in production. */
  readonly VITE_ENABLE_FINANCE_LEDGER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
