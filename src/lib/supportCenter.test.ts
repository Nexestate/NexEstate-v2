import { describe, expect, it } from 'vitest';
import {
  computeSupportCounts,
  filterSupportItems,
  inquiryBucket,
  mapInquiryToUnified,
  mapTicketToUnified,
  paginateSupportItems,
  ticketBucket,
} from './supportCenter';
import type { PublicSiteInquiry } from './services/publicSiteInquiryService';
import type { SupportTicket } from './services/supportTicketsService';

const ticket = (partial: Partial<SupportTicket> & Pick<SupportTicket, 'id' | 'status'>): SupportTicket => ({
  user_id: 'u1',
  subject: 'נושא',
  message: 'הודעה',
  priority: 'medium',
  admin_notes: null,
  created_at: '2026-12-17T10:00:00.000Z',
  updated_at: '2026-12-17T10:00:00.000Z',
  user_name: 'דנה',
  user_email: 'dana@example.com',
  ...partial,
});

const inquiry = (
  partial: Partial<PublicSiteInquiry> & Pick<PublicSiteInquiry, 'id' | 'status'>,
): PublicSiteInquiry => ({
  inquiry_type: 'general',
  full_name: 'נועה',
  email: 'noa@example.com',
  phone: null,
  subject: 'פנייה',
  message: 'תוכן',
  source_path: '/contact',
  created_at: '2026-12-16T10:00:00.000Z',
  ...partial,
});

describe('supportCenter buckets', () => {
  it('maps existing ticket statuses only', () => {
    expect(ticketBucket('open')).toBe('new');
    expect(ticketBucket('in_progress')).toBe('active');
    expect(ticketBucket('resolved')).toBe('done');
  });

  it('maps existing inquiry statuses only', () => {
    expect(inquiryBucket('new')).toBe('new');
    expect(inquiryBucket('reviewed')).toBe('active');
    expect(inquiryBucket('closed')).toBe('done');
  });
});

describe('supportCenter unify + filter', () => {
  it('keeps source identity on mapped items', () => {
    const t = mapTicketToUnified(ticket({ id: 't1', status: 'open' }));
    const p = mapInquiryToUnified(inquiry({ id: 'p1', status: 'new' }), 'פנייה כללית');
    expect(t.key).toBe('registered:t1');
    expect(t.source).toBe('registered');
    expect(p.key).toBe('public:p1');
    expect(p.source).toBe('public');
  });

  it('filters by view, bucket and query across sources', () => {
    const items = [
      mapTicketToUnified(ticket({ id: 't1', status: 'open', user_name: 'אלון' })),
      mapTicketToUnified(ticket({ id: 't2', status: 'resolved', subject: 'חשבונית' })),
      mapInquiryToUnified(inquiry({ id: 'p1', status: 'reviewed', full_name: 'נועה' }), 'כללי'),
    ];
    expect(filterSupportItems(items, { view: 'public', query: '', bucket: 'all', sort: 'newest' })).toHaveLength(1);
    expect(filterSupportItems(items, { view: 'registered', query: '', bucket: 'new', sort: 'newest' })).toHaveLength(1);
    expect(
      filterSupportItems(items, { view: 'all', query: 'נועה', bucket: 'all', sort: 'newest' })[0]?.id,
    ).toBe('p1');
  });

  it('paginates without pretending counts cover unloaded rows', () => {
    const items = Array.from({ length: 30 }, (_, i) =>
      mapTicketToUnified(
        ticket({
          id: `t${i}`,
          status: 'open',
          created_at: new Date(Date.UTC(2026, 11, 1, i)).toISOString(),
        }),
      ),
    );
    const page1 = paginateSupportItems(items, 1, 25);
    expect(page1.pageItems).toHaveLength(25);
    expect(page1.totalPages).toBe(2);
    expect(page1.to).toBe(25);

    const counts = computeSupportCounts(items, {
      ticketRawCount: 500,
      ticketsFetchLimit: 500,
      inquiryRawCount: 0,
    });
    expect(counts.possiblyTruncated).toBe(true);
    expect(counts.total).toBe(30);
  });
});
