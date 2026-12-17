import type { PublicSiteInquiry } from './services/publicSiteInquiryService';
import type {
  SupportTicket,
  SupportTicketPriority,
  SupportTicketStatus,
} from './services/supportTicketsService';

/** FE-only source discriminator — never merge DB tables. */
export type SupportItemSource = 'registered' | 'public';

/** Unified bucket for header counters (mapped from existing statuses only). */
export type SupportBucket = 'new' | 'active' | 'done';

export type SupportViewMode = 'all' | 'public' | 'registered';

export type SupportSortKey = 'newest' | 'oldest' | 'status' | 'name';

export type UnifiedSupportItem = {
  /** Stable FE key: `registered:<id>` | `public:<id>` */
  key: string;
  source: SupportItemSource;
  id: string;
  subject: string;
  preview: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string | null;
  createdAt: string;
  updatedAt?: string;
  bucket: SupportBucket;
  statusLabel: string;
  statusRaw: string;
  priority?: SupportTicketPriority;
  typeLabel: string;
  ticket?: SupportTicket;
  inquiry?: PublicSiteInquiry;
};

export const SUPPORT_PAGE_SIZE = 25;

const TICKET_STATUS_HE: Record<SupportTicketStatus, string> = {
  open: 'פתוח',
  in_progress: 'בטיפול',
  resolved: 'נפתר',
};

const INQUIRY_STATUS_HE: Record<PublicSiteInquiry['status'], string> = {
  new: 'חדש',
  reviewed: 'נבדק',
  closed: 'סגור',
};

export function ticketBucket(status: SupportTicketStatus): SupportBucket {
  if (status === 'open') return 'new';
  if (status === 'in_progress') return 'active';
  return 'done';
}

export function inquiryBucket(status: PublicSiteInquiry['status']): SupportBucket {
  if (status === 'new') return 'new';
  if (status === 'reviewed') return 'active';
  return 'done';
}

export function ticketStatusLabel(status: SupportTicketStatus): string {
  return TICKET_STATUS_HE[status] ?? status;
}

export function inquiryStatusLabel(status: PublicSiteInquiry['status']): string {
  return INQUIRY_STATUS_HE[status] ?? status;
}

function previewText(text: string | null | undefined, max = 120): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return '—';
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

export function mapTicketToUnified(ticket: SupportTicket): UnifiedSupportItem {
  return {
    key: `registered:${ticket.id}`,
    source: 'registered',
    id: ticket.id,
    subject: ticket.subject,
    preview: previewText(ticket.message),
    requesterName: ticket.user_name?.trim() || 'משתמש',
    requesterEmail: ticket.user_email?.trim() || '—',
    requesterPhone: null,
    createdAt: ticket.created_at,
    updatedAt: ticket.updated_at,
    bucket: ticketBucket(ticket.status),
    statusLabel: ticketStatusLabel(ticket.status),
    statusRaw: ticket.status,
    priority: ticket.priority,
    typeLabel: 'כרטיס תמיכה',
    ticket,
  };
}

export function mapInquiryToUnified(
  inquiry: PublicSiteInquiry,
  typeLabel: string,
): UnifiedSupportItem {
  return {
    key: `public:${inquiry.id}`,
    source: 'public',
    id: inquiry.id,
    subject: inquiry.subject,
    preview: previewText(inquiry.message),
    requesterName: inquiry.full_name?.trim() || 'פונה',
    requesterEmail: inquiry.email?.trim() || '—',
    requesterPhone: inquiry.phone?.trim() || null,
    createdAt: inquiry.created_at,
    bucket: inquiryBucket(inquiry.status),
    statusLabel: inquiryStatusLabel(inquiry.status),
    statusRaw: inquiry.status,
    typeLabel,
    inquiry,
  };
}

export type SupportCounts = {
  total: number;
  new: number;
  active: number;
  done: number;
  registered: number;
  public: number;
  /** True when a source hit its fetch ceiling — do not present counts as exhaustive. */
  possiblyTruncated: boolean;
};

export function computeSupportCounts(
  items: UnifiedSupportItem[],
  opts?: { ticketsFetchLimit?: number; inquiriesFetchLimit?: number; ticketRawCount?: number; inquiryRawCount?: number },
): SupportCounts {
  const ticketsFetchLimit = opts?.ticketsFetchLimit ?? 500;
  const inquiriesFetchLimit = opts?.inquiriesFetchLimit ?? 200;
  const ticketRaw = opts?.ticketRawCount ?? items.filter((i) => i.source === 'registered').length;
  const inquiryRaw = opts?.inquiryRawCount ?? items.filter((i) => i.source === 'public').length;
  return {
    total: items.length,
    new: items.filter((i) => i.bucket === 'new').length,
    active: items.filter((i) => i.bucket === 'active').length,
    done: items.filter((i) => i.bucket === 'done').length,
    registered: items.filter((i) => i.source === 'registered').length,
    public: items.filter((i) => i.source === 'public').length,
    possiblyTruncated: ticketRaw >= ticketsFetchLimit || inquiryRaw >= inquiriesFetchLimit,
  };
}

export function filterSupportItems(
  items: UnifiedSupportItem[],
  opts: {
    view: SupportViewMode;
    query: string;
    bucket: 'all' | SupportBucket;
    sort: SupportSortKey;
  },
): UnifiedSupportItem[] {
  const q = opts.query.trim().toLowerCase();
  let list = items.filter((item) => {
    if (opts.view === 'public' && item.source !== 'public') return false;
    if (opts.view === 'registered' && item.source !== 'registered') return false;
    if (opts.bucket !== 'all' && item.bucket !== opts.bucket) return false;
    if (!q) return true;
    return (
      item.subject.toLowerCase().includes(q) ||
      item.preview.toLowerCase().includes(q) ||
      item.requesterName.toLowerCase().includes(q) ||
      item.requesterEmail.toLowerCase().includes(q) ||
      item.typeLabel.toLowerCase().includes(q) ||
      item.statusLabel.toLowerCase().includes(q) ||
      (item.requesterPhone ?? '').toLowerCase().includes(q)
    );
  });

  list = [...list].sort((a, b) => {
    if (opts.sort === 'oldest') {
      return Date.parse(a.createdAt) - Date.parse(b.createdAt);
    }
    if (opts.sort === 'name') {
      return a.requesterName.localeCompare(b.requesterName, 'he');
    }
    if (opts.sort === 'status') {
      const order = { new: 0, active: 1, done: 2 } as const;
      const d = order[a.bucket] - order[b.bucket];
      if (d !== 0) return d;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    }
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  return list;
}

export function paginateSupportItems<T>(items: T[], page: number, pageSize = SUPPORT_PAGE_SIZE): {
  pageItems: T[];
  page: number;
  totalPages: number;
  from: number;
  to: number;
  total: number;
} {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);
  return {
    pageItems,
    page: safePage,
    totalPages,
    from: total === 0 ? 0 : start + 1,
    to: start + pageItems.length,
    total,
  };
}

export function formatSupportDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
