/**
 * Sprint C1 UAT recipient allowlist (server-side gate helpers).
 * Fail-closed: missing/empty/invalid allowlist or parse error → deny send.
 * Keep in sync with supabase/functions/_shared/supportReplyUatAllowlist.ts
 */

export type UatAllowlistDecision = {
  allowed: boolean;
  reason:
    | 'allowed'
    | 'allowlist_missing'
    | 'allowlist_empty'
    | 'allowlist_invalid'
    | 'recipient_not_allowlisted'
    | 'budget_exhausted'
    | 'config_error';
  normalizedRecipient: string | null;
  allowlist: string[];
};

/** Normalize email for exact allowlist compare (trim + lower-case). */
export function normalizeAllowlistEmail(value: string | null | undefined): string | null {
  if (value == null) return null;
  const v = String(value).trim().toLowerCase();
  if (!v) return null;
  // Minimal shape check — reject values that cannot be a single email.
  if (v.includes(',') || v.includes(';') || v.includes(' ') || !v.includes('@')) return null;
  const at = v.indexOf('@');
  if (at <= 0 || at === v.length - 1) return null;
  return v;
}

/**
 * Parse server-configured allowlist.
 * Accepts a single email or comma/semicolon/newline-separated list.
 * Invalid tokens are dropped; if none remain → empty (deny).
 */
export function parseUatAllowlist(raw: string | null | undefined): {
  emails: string[];
  error?: boolean;
} {
  try {
    if (raw == null) return { emails: [] };
    const text = String(raw).trim();
    if (!text) return { emails: [] };
    const parts = text.split(/[,;\n\r]+/);
    const emails: string[] = [];
    for (const part of parts) {
      const n = normalizeAllowlistEmail(part);
      if (n && !emails.includes(n)) emails.push(n);
    }
    return { emails };
  } catch {
    return { emails: [], error: true };
  }
}

export function parseUatMaxSends(raw: string | null | undefined): {
  max: number;
  error?: boolean;
} {
  try {
    if (raw == null || String(raw).trim() === '') {
      // Default budget for controlled UAT: exactly one successful provider accept.
      return { max: 1 };
    }
    const n = Number.parseInt(String(raw).trim(), 10);
    if (!Number.isFinite(n) || n < 0) return { max: 0, error: true };
    return { max: n };
  } catch {
    return { max: 0, error: true };
  }
}

/**
 * Decide whether a recipient may receive a staff reply during UAT.
 * Always fail-closed when allowlist is missing/empty/invalid or budget is exhausted.
 */
export function decideUatRecipientSend(input: {
  recipientEmail: string | null | undefined;
  allowlistRaw: string | null | undefined;
  allowlistMissing?: boolean;
  allowlistError?: boolean;
  maxSendsRaw?: string | null;
  successfulSendCount?: number;
}): UatAllowlistDecision {
  if (input.allowlistError) {
    return {
      allowed: false,
      reason: 'config_error',
      normalizedRecipient: normalizeAllowlistEmail(input.recipientEmail),
      allowlist: [],
    };
  }
  if (input.allowlistMissing) {
    return {
      allowed: false,
      reason: 'allowlist_missing',
      normalizedRecipient: normalizeAllowlistEmail(input.recipientEmail),
      allowlist: [],
    };
  }

  const parsed = parseUatAllowlist(input.allowlistRaw);
  if (parsed.error) {
    return {
      allowed: false,
      reason: 'config_error',
      normalizedRecipient: normalizeAllowlistEmail(input.recipientEmail),
      allowlist: [],
    };
  }
  if (parsed.emails.length === 0) {
    return {
      allowed: false,
      reason: 'allowlist_empty',
      normalizedRecipient: normalizeAllowlistEmail(input.recipientEmail),
      allowlist: [],
    };
  }

  const recipient = normalizeAllowlistEmail(input.recipientEmail);
  if (!recipient) {
    return {
      allowed: false,
      reason: 'allowlist_invalid',
      normalizedRecipient: null,
      allowlist: parsed.emails,
    };
  }
  if (!parsed.emails.includes(recipient)) {
    return {
      allowed: false,
      reason: 'recipient_not_allowlisted',
      normalizedRecipient: recipient,
      allowlist: parsed.emails,
    };
  }

  const budget = parseUatMaxSends(input.maxSendsRaw);
  if (budget.error) {
    return {
      allowed: false,
      reason: 'config_error',
      normalizedRecipient: recipient,
      allowlist: parsed.emails,
    };
  }
  const used = Math.max(0, input.successfulSendCount ?? 0);
  if (used >= budget.max) {
    return {
      allowed: false,
      reason: 'budget_exhausted',
      normalizedRecipient: recipient,
      allowlist: parsed.emails,
    };
  }

  return {
    allowed: true,
    reason: 'allowed',
    normalizedRecipient: recipient,
    allowlist: parsed.emails,
  };
}
