/** Heuristics to drop auto-replies / mailer loops before thread ingest (C2). */

const AUTO_SUBMITTED_BLOCK = /^(auto-replied|auto-generated)$/i;

export type LoopCheckResult = { allow: true } | { allow: false; reason: string };

function headerValue(headers: Record<string, string>, name: string): string | null {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return null;
}

export function isLikelyAutoresponse(headers: Record<string, string>): boolean {
  const autoSubmitted = headerValue(headers, 'auto-submitted')?.trim();
  if (autoSubmitted && AUTO_SUBMITTED_BLOCK.test(autoSubmitted)) return true;

  const precedence = headerValue(headers, 'precedence')?.toLowerCase();
  if (precedence === 'bulk' || precedence === 'junk') return true;

  const xAuto = headerValue(headers, 'x-auto-response-suppress')?.toLowerCase();
  if (xAuto?.includes('all') || xAuto?.includes('oof') || xAuto?.includes('autoreply')) return true;

  return false;
}

export function isMailerDaemonAddress(from: string | null | undefined): boolean {
  if (!from) return false;
  const lower = from.toLowerCase();
  return (
    lower.includes('mailer-daemon') ||
    lower.includes('postmaster@') ||
    lower.includes('noreply@') ||
    lower.includes('no-reply@')
  );
}

export function referencesDepth(references: string | null | undefined | string[]): number {
  if (!references) return 0;
  if (Array.isArray(references)) return references.length;
  return references.split(/\s+/).filter(Boolean).length;
}

export function evaluateInboundLoopRisk(input: {
  headers?: Record<string, string>;
  from?: string | null;
  references?: string | null | string[];
  maxReferencesDepth?: number;
  ownedFromDomains?: string[];
}): LoopCheckResult {
  const headers = input.headers ?? {};
  if (isLikelyAutoresponse(headers)) {
    return { allow: false, reason: 'autoresponse_header' };
  }
  if (isMailerDaemonAddress(input.from)) {
    return { allow: false, reason: 'mailer_daemon_from' };
  }

  const depth = referencesDepth(input.references);
  const maxDepth = input.maxReferencesDepth ?? 50;
  if (depth > maxDepth) {
    return { allow: false, reason: 'references_depth' };
  }

  const from = input.from?.toLowerCase() ?? '';
  for (const domain of input.ownedFromDomains ?? []) {
    if (domain && from.includes(`@${domain.toLowerCase()}`)) {
      return { allow: false, reason: 'owned_domain_echo' };
    }
  }

  return { allow: true };
}