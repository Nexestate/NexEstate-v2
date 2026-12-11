import { Building2, CheckCircle, Clock, Info, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';

interface PropertyReviewListProps {
  title: string;
  description: string;
}

/**
 * The platform has no property approval queue: `property_status` has no pending/approved/rejected
 * values and brokers publish through `marketing_listings`. This view states that honestly instead
 * of showing fixtures with actions that persist nothing.
 */
export function PropertyReviewList({ title, description }: PropertyReviewListProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />

      <Card>
        <CardContent className="flex flex-col items-center gap-4 px-6 py-12 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <Info className="h-7 w-7" />
          </div>
          <div className="max-w-lg space-y-2">
            <p className="text-base font-semibold">תור אישור נכסים אינו פעיל</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              נכסים ומודעות נוצרים ומפורסמים ישירות על ידי המתווכים, ואין כרגע שלב אישור ידני של צוות
              הניהול. לכן אין כאן נכסים להצגה. ניתן לצפות בכל הנכסים במערכת דרך ניהול הנכסים.
            </p>
          </div>
          <Link to="/admin/properties">
            <Button className="gap-2">
              <Building2 className="h-4 w-4" />
              מעבר לניהול נכסים
            </Button>
          </Link>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link to="/admin/pending">
          <Button variant="outline" size="sm" className="gap-2">
            <Clock className="h-4 w-4" />
            ממתינים לאישור
          </Button>
        </Link>
        <Link to="/admin/approved">
          <Button variant="outline" size="sm" className="gap-2">
            <CheckCircle className="h-4 w-4" />
            מאושרים היום
          </Button>
        </Link>
        <Link to="/admin/rejected">
          <Button variant="outline" size="sm" className="gap-2">
            <XCircle className="h-4 w-4" />
            דחויים היום
          </Button>
        </Link>
      </div>
    </div>
  );
}
