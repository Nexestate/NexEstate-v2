import { Building2, Eye, MapPin, Pencil, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import { ForwardLinkText } from '../../components/ui/ForwardLinkText';
import { useBuyerSharedProperties } from '../../hooks/useBuyerSharedProperties';
import { EmptyState } from '../../components/ui/EmptyState';

const PERMISSION_LABELS = { view: 'צפייה', edit: 'עריכה', admin: 'מנהל' } as const;
const PERMISSION_VARIANTS = { view: 'primary', edit: 'warning', admin: 'success' } as const;

const PERMISSION_FALLBACK: keyof typeof PERMISSION_LABELS = 'view';

export function SharedPropertiesPage() {
  const { properties, loading, error } = useBuyerSharedProperties();

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title="נכסים ששותפו" description="לא הצלחנו לטעון את הרשימה" />
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }

  const safeCity = (city?: string) => city?.trim() || '—';

  return (
    <div className="space-y-6">
      <PageHeader
        title="נכסים ששותפו"
        description={
          properties.length === 0
            ? 'כשישלחו אליכם שיתוף נכס, הוא יופיע כאן'
            : `${properties.length} נכסים שותפו איתך`
        }
      />

      {properties.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="עדיין לא שותפו איתכם נכסים"
          description="כשמתווך ישלח הזמנה או שיתוף, הנכס יופיע כאן עם הרשאת הצפייה או העריכה שלכם."
        />
      ) : (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((property) => {
          const level =
            property.permissionLevel && property.permissionLevel in PERMISSION_LABELS
              ? property.permissionLevel
              : PERMISSION_FALLBACK;
          return (
          <Card key={property.id} className="transition-colors hover:border-primary/50">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="h-5 w-5" />
                </span>
                <Badge variant={PERMISSION_VARIANTS[level] as 'primary'}>
                  {level === 'view' ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <Pencil className="h-3 w-3" />
                  )}
                  {PERMISSION_LABELS[level]}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <CardTitle className="text-base">{property.title}</CardTitle>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                {safeCity(property.city)}
                {property.address?.trim() ? ` · ${property.address.trim()}` : ''}
              </p>
              {property.sharedByName && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Share2 className="h-3 w-3" />
                  שותף ע&quot;י {property.sharedByName}
                </p>
              )}
              <Link
                to={`/buyer/shared/${property.id}`}
                className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
              >
                <ForwardLinkText>צפייה בנכס</ForwardLinkText>
              </Link>
            </CardContent>
          </Card>
          );
        })}
      </div>
      )}
    </div>
  );
}
