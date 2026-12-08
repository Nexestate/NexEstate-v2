import { Megaphone, Pause, Play, Trash2 } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { MARKETING_LISTING_LIFECYCLE_LABELS } from '../../lib/marketingListingLabels';
import type { MarketingListingRow } from '../../lib/marketingListingsSchema';
import { formatCurrency } from '../../lib/utils';

type Props = {
  listings: MarketingListingRow[];
  propertyTitles: Record<string, string>;
  onPublish?: (id: string) => void;
  onPause?: (id: string) => void;
  onRemove?: (id: string) => void;
};

export function MarketingListingsTable({
  listings,
  propertyTitles,
  onPublish,
  onPause,
  onRemove,
}: Props) {
  if (listings.length === 0) return null;

  return (
    <section className="dashboard-section elevation-card space-y-3 rounded-2xl border border-border/80 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Megaphone className="h-5 w-5 text-primary" aria-hidden />
        <h3 className="text-base font-semibold">מודעות שיווק (מערכת)</h3>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>כותרת</TableHead>
            <TableHead>נכס</TableHead>
            <TableHead>מחיר מבקש</TableHead>
            <TableHead>סטטוס</TableHead>
            <TableHead className="text-end">פעולות</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listings.map((l) => (
            <TableRow key={l.id}>
              <TableCell className="font-medium">{l.title}</TableCell>
              <TableCell className="text-muted-foreground">
                {propertyTitles[l.property_id] ?? l.property_id}
                {l.unit_id ? ` · יחידה` : ''}
              </TableCell>
              <TableCell>{l.asking_price != null ? formatCurrency(l.asking_price) : '—'}</TableCell>
              <TableCell>
                <Badge variant="outline">{MARKETING_LISTING_LIFECYCLE_LABELS[l.lifecycle_status]}</Badge>
              </TableCell>
              <TableCell className="text-end">
                <div className="flex flex-wrap justify-end gap-1">
                  {l.lifecycle_status === 'ready' || l.lifecycle_status === 'draft' ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => onPublish?.(l.id)}>
                      <Play className="h-3.5 w-3.5" />
                      פרסום (QA)
                    </Button>
                  ) : null}
                  {l.lifecycle_status === 'published' ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => onPause?.(l.id)}>
                      <Pause className="h-3.5 w-3.5" />
                      השהה
                    </Button>
                  ) : null}
                  {l.lifecycle_status !== 'removed' ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onRemove?.(l.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      הסר
                    </Button>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}