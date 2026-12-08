import { Megaphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { hasExplicitMarketingIntent } from '../../lib/marketingListings';
import { updateProperty } from '../../lib/services';
import type { PropertyStatus } from '../../types';
import type { PropertyWithUnits } from '../../types/domain';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { useToast } from '../../contexts/ToastContext';
import { useState } from 'react';

type PropertyMarketingCardProps = {
  property: PropertyWithUnits;
  onUpdated: () => void;
};

export function PropertyMarketingCard({ property, onUpdated }: PropertyMarketingCardProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const listed = hasExplicitMarketingIntent(property);
  const marketingStatus: PropertyStatus =
    property.status === 'for_sale' || property.status === 'for_rent'
      ? (property.status as PropertyStatus)
      : 'for_rent';

  const publish = async () => {
    setSaving(true);
    try {
      await updateProperty(property.id, {
        featured: true,
        status: marketingStatus,
      });
      toast({ variant: 'success', title: 'המודעה פורסמה לאזור השיווק' });
      onUpdated();
    } catch {
      toast({ variant: 'error', title: 'לא הצלחנו לפרסם את המודעה' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="dashboard-section border-border/80 elevation-card">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="h-4 w-4 text-primary" aria-hidden />
          שיווק ופרסום
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        {listed ? (
          <>
            <p>
              הנכס מופיע ב<strong className="text-foreground">נכסים לשיווק</strong> לאחר פרסום מפורש.
            </p>
            <Link to="/broker/marketing-listings" className="text-primary hover:underline">
              צפייה במודעות השיווק
            </Link>
          </>
        ) : (
          <>
            <p>
              נכס מנוהל אינו מוצג לשיווק עד פרסום מפורש (סימון מודעה פעילה — ללא הסתמכות על נראות קיימת).
            </p>
            <Button type="button" size="sm" onClick={() => void publish()} disabled={saving}>
              פרסום לשיווק
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}