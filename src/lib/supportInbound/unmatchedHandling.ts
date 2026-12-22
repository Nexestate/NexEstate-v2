import type { InboundThreadMatch } from './threadMatching.ts';
import type { SenderValidationResult } from './senderMatch.ts';
import type { InboundTicketMapping } from './ticketMapping.ts';

export type InboundRoutingOutcome =
  | { route: 'matched'; thread: Exclude<InboundThreadMatch, { kind: 'unmatched' }> }
  | {
      route: 'quarantine';
      reason:
        | 'unmatched_thread'
        | 'sender_mismatch'
        | 'sender_missing'
        | 'sender_context_missing'
        | 'ticket_unmapped';
    };

export function resolveInboundRouting(input: {
  thread: InboundThreadMatch;
  sender: SenderValidationResult;
  ticketMap?: InboundTicketMapping | null;
}): InboundRoutingOutcome {
  if (input.sender.ok === false) {
    if (input.sender.reason === 'missing_from') {
      return { route: 'quarantine', reason: 'sender_missing' };
    }
    if (input.sender.reason === 'sender_context_missing') {
      return { route: 'quarantine', reason: 'sender_context_missing' };
    }
    return { route: 'quarantine', reason: 'sender_mismatch' };
  }

  if (input.sender.ok === 'skipped' || input.thread.kind === 'unmatched') {
    return { route: 'quarantine', reason: 'unmatched_thread' };
  }

  if (input.ticketMap && !input.ticketMap.mapped) {
    return { route: 'quarantine', reason: 'ticket_unmapped' };
  }

  return { route: 'matched', thread: input.thread };
}
