import { ExternalLink, Megaphone, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { MARKETING_LISTING_LIFECYCLE_LABELS } from '../../lib/marketingListingLabels';
import type { MarketingListingRow } from '../../lib/marketingListingsSchema';
import { formatCurrency } from '../../lib/utils';

type Props = {
  listings: MarketingListingRow[];
  propertyTitles: Record<string, string>;
  unitLabels?: Record<string, string>;
  onEdit?: (row: MarketingListingRow) => void;
  onPublish?: (id: string) => void;
  onPause?: (id: string) => void;
  onRemove?: (id: string) => void;
};

const STATUS_VARIANT: Partial<Record<MarketingListingRow['lifecycle_status'], 'success' | 'warning' | 'outline'>> = {
  published: 'success',
  paused: 'warning',
};

export function MarketingListingsTable({
  listings,
  propertyTitles,
  unitLabels = {},
  onEdit,
  onPublish,
  onPause,
  onRemove,
}: Props) {
  const visible = listings.filter((l) => l.lifecycle_status !== 'removed');
  if (visible.length === 0) return null;

  return (
    <section
      className="dashboard-section elevation-card space-y-3 rounded-2xl border border-border/80 p-4 sm:p-5"
      data-testid="marketing-listings-table"
    >
      <div className="flex items-center gap-2">
        <Megaphone className="h-5 w-5 text-primary" aria-hidden />
        <h3 className="text-base font-semibold">מודעות יחידות</h3>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>כותרת</TableHead>
            <TableHead>נכס · יחידה</TableHead>
            <TableHead>מחיר מבקש</TableHead>
            <TableHead>סטטוס</TableHead>
            <TableHead className="text-end">פעולות</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((l) => (
            <TableRow key={l.id} data-listing-id={l.id}>
              <TableCell className="font-medium">{l.title}</TableCell>
              <TableCell className="text-muted-foreground">
                {propertyTitles[l.property_id] ?? '—'}
                {l.unit_id ? ` · ${unitLabels[l.unit_id] ?? 'יחידה'}` : ''}
              </TableCell>
              <TableCell>{l.asking_price != null ? formatCurrency(l.asking_price) : '—'}</TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[l.lifecycle_status] ?? 'outline'}>
                  {MARKETING_LISTING_LIFECYCLE_LABELS[l.lifecycle_status]}
                </Badge>
              </TableCell>
              <TableCell className="text-end">
                <div className="flex flex-wrap justify-end gap-1">
                  {onEdit ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => onEdit(l)}>
                      <Pencil className="h-3.5 w-3.5" />
                      עריכה
                    </Button>
                  ) : null}
                  {l.lifecycle_status === 'ready' || l.lifecycle_status === 'draft' || l.lifecycle_status === 'paused' ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => onPublish?.(l.id)}>
                      <Play className="h-3.5 w-3.5" />
                      {l.lifecycle_status === 'paused' ? 'פרסום מחדש' : 'פרסום'}
                    </Button>
                  ) : null}
                  {l.lifecycle_status === 'published' ? (
                    <>
                      <Link to={`/listings/${l.id}`} target="_blank" rel="noreferrer">
                        <Button type="button" size="sm" variant="ghost">
                          <ExternalLink className="h-3.5 w-3.5" />
                          צפייה
                        </Button>
                      </Link>
                      <Button type="button" size="sm" variant="outline" onClick={() => onPause?.(l.id)}>
                        <Pause className="h-3.5 w-3.5" />
                        השהה
                      </Button>
                    </>
                  ) : null}
                  <Button type="button" size="sm" variant="ghost" onClick={() => onRemove?.(l.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    הסר
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
