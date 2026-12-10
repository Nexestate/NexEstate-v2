import { Clock, Gavel, Plus, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { useAsyncData } from '../../hooks/useAsyncData';
import { fetchAuctions } from '../../lib/services';
import { AuctionQuickAddModal } from '../../components/broker/AuctionQuickAddModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatCurrency } from '../../lib/utils';
import { AUCTION_STATUS_LABELS } from '../../types/domain';

const STATUS_VARIANT: Record<string, 'primary' | 'success' | 'warning' | 'outline'> = {
  active: 'success',
  scheduled: 'primary',
  ended: 'outline',
  draft: 'outline',
  cancelled: 'warning',
};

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

  if (loading || !auctions) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="מכירות פומביות"
        description="מכרזים פעילים ומתוכננים"
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            מכרז חדש
          </Button>
        }
      />

      {auctions.length === 0 ? (
        <EmptyState
          icon={Gavel}
          title="עדיין לא יצרתם מכירות פומביות"
          description="צרו מכרז לנכס מתאים, הגדירו את התנאים ואת מועדי המכירה."
          actionLabel="יצירת מכרז חדש"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {auctions.map((auction) => (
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
                  <p className="text-xs text-muted-foreground">מחיר התחלה</p>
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

      <AuctionQuickAddModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={reload}
      />
    </div>
  );
}
