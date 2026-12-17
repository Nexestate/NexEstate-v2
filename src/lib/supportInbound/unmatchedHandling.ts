import type { InboundThreadMatch } from './threadMatching';
import type { SenderValidationResult } from './senderMatch';

export type InboundRoutingOutcome =
  | { route: 'matched'; thread: Exclude<InboundThreadMatch, { kind: 'unmatched' }> }
  | { route: 'quarantine'; reason: 'unmatched_thread' | 'sender_mismatch' | 'sender_missing' };

export function resolveInboundRouting(input: {
  thread: InboundThreadMatch;
  sender: SenderValidationResult;
}): InboundRoutingOutcome {
  if (input.sender.ok === false) {
    if (input.sender.reason === 'missing_from') {
      return { route: 'quarantine', reason: 'sender_missing' };
    }
    return { route: 'quarantine', reason: 'sender_mismatch' };
  }

  if (input.thread.kind === 'unmatched') {
    return { route: 'quarantine', reason: 'unmatched_thread' };
  }

  return { route: 'matched', thread: input.thread };
}