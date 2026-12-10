import { Clock, Gavel, Plus, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { KpiSection } from '../../components/dashboard/KpiSection';
import { StatCard } from '../../components/dashboard/StatCard';
import { useAsyncData } from '../../hooks/useAsyncData';
import { fetchAuctions } from '../../lib/services';
import { AuctionQuickAddModal } from '../../components/broker/AuctionQuickAddModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatCurrency } from '../../lib/utils';
import { AUCTION_STATUS_LABELS, type AuctionStatus } from '../../types/domain';

const STATUS_VARIANT: Record<string, 'primary' | 'success' | 'warning' | 'outline'> = {
  active: 'success',
  scheduled: 'primary',
  ended: 'outline',
  draft: 'outline',
  cancelled: 'warning',
};

type StatusFilter = AuctionStatus | 'all';

function timeLeft(endsAt: string) {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (diff <= 0) return 'הסתיים';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  return `${days} ימים ${hours} שעות`;
}

export function AuctionsPage() {
  const { data: auctions, loading, reload } = useAsyncData(() => fetchAuctions(), []);
  const [createOpen, setCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const list = auctions ?? [];
    return {
      all: list.length,
      draft: list.filter((a) => a.status === 'draft').length,
      scheduled: list.filter((a) => a.status === 'scheduled').length,
      active: list.filter((a) => a.status === 'active').length,
      ended: list.filter((a) => a.status === 'ended').length,
    };
  }, [auctions]);

  const filtered = useMemo(() => {
    let list = auctions ?? [];
    if (statusFilter !== 'all') list = list.filter((a) => a.status === statusFilter);
    const q = search.trim();
    if (q) {
      list = list.filter(
        (a) => a.title.includes(q) || (a.property_title ?? '').includes(q),
      );
    }
    return list;
  }, [auctions, statusFilter, search]);

  if (loading || !auctions) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="מכירות פומביות"
        description="מכרזים לפי סטטוס — מכירה או השכרה פומבית בלבד לנכסים שאושרו במפורש"
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            מכרז חדש
          </Button>
        }
      />

      <KpiSection>
        <StatCard
          label="סך מכרזים"
          value={counts.all}
          icon={Gavel}
          color="#3b82f6"
          onClick={() => setStatusFilter('all')}
          active={statusFilter === 'all'}
        />
        <StatCard
          label="טיוטות"
          value={counts.draft}
          icon={Gavel}
          color="#64748b"
          onClick={() => setStatusFilter('draft')}
          active={statusFilter === 'draft'}
        />
        <StatCard
          label="מתוכננים"
          value={counts.scheduled}
          icon={Clock}
          color="#8b5cf6"
          onClick={() => setStatusFilter('scheduled')}
          active={statusFilter === 'scheduled'}
        />
        <StatCard
          label="פעילים"
          value={counts.active}
          icon={TrendingUp}
          color="#10b981"
          onClick={() => setStatusFilter('active')}
          active={statusFilter === 'active'}
        />
        <StatCard
          label="הסתיימו"
          value={counts.ended}
          icon={Gavel}
          color="#94a3b8"
          onClick={() => setStatusFilter('ended')}
          active={statusFilter === 'ended'}
        />
      </KpiSection>

      <Input
        label="חיפוש מכרזים"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="כותרת או שם נכס…"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Gavel}
          title={auctions.length === 0 ? 'עדיין לא יצרתם מכירות פומביות' : 'אין תוצאות לסינון הנוכחי'}
          description={
            auctions.length === 0
              ? 'צרו מכרז לנכס מתאים, הגדירו את התנאים ואת מועדי המכירה.'
              : 'שנו את הסינון או את מילות החיפוש.'
          }
          actionLabel={auctions.length === 0 ? 'יצירת מכרז חדש' : undefined}
          onAction={auctions.length === 0 ? () => setCreateOpen(true) : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((auction) => (
            <Card key={auction.id} className="overflow-hidden">
              <div className="flex h-32 items-center justify-center bg-gradient-to-br from-primary/20 to-accent/20">
                <Gavel className="h-12 w-12 text-primary/50" />
              </div>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold">{auction.title}</h3>
                  <Badge variant={STATUS_VARIANT[auction.status] ?? 'outline'}>
                    {AUCTION_STATUS_LABELS[auction.status]}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{auction.property_title}</p>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">מחיר פתיחה</p>
                    <p className="font-bold text-primary">{formatCurrency(auction.start_price)}</p>
                  </div>
                  {auction.current_bid != null && (
                    <div className="text-end">
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <TrendingUp className="h-3 w-3" /> הצעה נוכחית
                      </p>
                      <p className="font-bold text-success">{formatCurrency(auction.current_bid)}</p>
                    </div>
                  )}
                </div>
                {auction.status === 'active' && (
                  <p className="flex items-center gap-1 text-xs text-warning">
                    <Clock className="h-3 w-3" />
                    נותר: {timeLeft(auction.ends_at)}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AuctionQuickAddModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={reload} />
    </div>
  );
}