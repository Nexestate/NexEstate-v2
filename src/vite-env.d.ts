/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  /** Production app URL — set to https://nexestate.co on Vercel */
  readonly VITE_APP_URL?: string;
  readonly VITE_QA_DEMO?: string;
  readonly VITE_ENABLE_MARKETING_LISTING_DRAFT?: string;
  readonly VITE_ENABLE_TENANT_CARD_SHARE?: string;
  readonly VITE_ENABLE_TENANT_MESSAGING?: string;
  readonly VITE_ENABLE_TENANT_PORTAL?: string;
  readonly VITE_ENABLE_TENANT_DOCUMENTS?: string;
  /** Finance Phase B ledger — requires finance draft migrations; off in production. */
  readonly VITE_ENABLE_FINANCE_LEDGER?: string;
  readonly VITE_ENABLE_MARKETING_VIDEO?: string;
  readonly VITE_ENABLE_PROPERTY_REELS?: string;
  readonly VITE_ENABLE_LEASE_RENEWAL_ATOMIC?: string;
  readonly VITE_ENABLE_AI_LEASE_IMPORT?: string;
  readonly VITE_ENABLE_AI_LEASE_STORAGE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
