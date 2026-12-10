import { Globe, Eye } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../contexts/ToastContext';
import { slugifyBrokerPublicSlug } from '../../lib/services/brokerPublicProfileService';
import {
  fetchMyBrokerPublicProfile,
  uploadBrokerPublicMedia,
  upsertMyBrokerPublicProfile,
} from '../../lib/services/brokerPublicProfileService';
import { Button } from '../ui/Button';
import { Card, CardContent, CardTitle } from '../ui/Card';
import { Input } from '../ui/Input';

export function BrokerPublicProfilePanel() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    slug: '',
    trade_name: '',
    license_number_public: '',
    website_url: '',
    avatar_storage_path: null as string | null,
    logo_storage_path: null as string | null,
    cover_storage_path: null as string | null,
    headline: '',
    bio: '',
    specialties: '',
    service_areas: '',
    phone_public: '',
    email_public: '',
    whatsapp_e164: '',
    seo_title: '',
    seo_description: '',
    show_active_listings: true,
    show_property_videos: true,
    is_published: false,
  });

  useEffect(() => {
    void fetchMyBrokerPublicProfile()
      .then((row) => {
        if (!row) return;
        setForm({
          slug: row.slug,
          trade_name: row.trade_name ?? '',
          license_number_public: row.license_number_public ?? '',
          website_url: row.website_url ?? '',
          avatar_storage_path: row.avatar_storage_path,
          logo_storage_path: row.logo_storage_path,
          cover_storage_path: row.cover_storage_path,
          headline: row.headline ?? '',
          bio: row.bio ?? '',
          specialties: row.specialties.join(', '),
          service_areas: row.service_areas.join(', '),
          phone_public: row.phone_public ?? '',
          email_public: row.email_public ?? '',
          whatsapp_e164: row.whatsapp_e164 ?? '',
          seo_title: row.seo_title ?? '',
          seo_description: row.seo_description ?? '',
          show_active_listings: row.show_active_listings,
          show_property_videos: row.show_property_videos,
          is_published: row.is_published,
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async (publish: boolean) => {
    setSaving(true);
    try {
      const row = await upsertMyBrokerPublicProfile({
        slug: form.slug,
        trade_name: form.trade_name,
        license_number_public: form.license_number_public,
        website_url: form.website_url,
        avatar_storage_path: form.avatar_storage_path,
        logo_storage_path: form.logo_storage_path,
        cover_storage_path: form.cover_storage_path,
        headline: form.headline,
        bio: form.bio,
        specialties: form.specialties
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        service_areas: form.service_areas
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        phone_public: form.phone_public,
        email_public: form.email_public,
        whatsapp_e164: form.whatsapp_e164,
        seo_title: form.seo_title,
        seo_description: form.seo_description,
        show_active_listings: form.show_active_listings,
        show_property_videos: form.show_property_videos,
        is_published: publish,
        publish,
      });
      setForm((f) => ({ ...f, slug: row.slug, is_published: row.is_published }));
      toast({
        title: publish ? 'הפרופיל פורסם' : 'הטיוטה נשמרה',
        description: publish
          ? `כתובת: /agent/${row.slug}`
          : 'הפרופיל פרטי עד לפרסום מפורש.',
        variant: 'success',
      });
    } catch (e) {
      toast({
        title: 'שמירה נכשלה',
        description: e instanceof Error ? e.message : 'נסו שוב',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">טוען פרופיל ציבורי…</p>;

  const previewSlug = slugifyBrokerPublicSlug(form.slug || 'preview');

  return (
    <Card>
      <CardTitle className="flex items-center gap-2">
        <Globe className="h-5 w-5 text-primary" />
        פרופיל מתווך ציבורי
      </CardTitle>
      <CardContent className="mt-4 space-y-4">
        <p className="text-meta text-xs">
          פרטי חשבון (טלפון/אימייל פרטיים) לא יועתקו אוטומטית. מלאו רק מה שמותר לפרסום.
        </p>
        <Input
          label="שם מסחרי"
          value={form.trade_name}
          onChange={(e) => setForm((f) => ({ ...f, trade_name: e.target.value }))}
        />
        <Input
          label="מספר רישיון (לפרסום)"
          value={form.license_number_public}
          onChange={(e) => setForm((f) => ({ ...f, license_number_public: e.target.value }))}
        />
        <Input
          label="אתר אינטרנט"
          value={form.website_url}
          onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
        />
        <div className="flex flex-wrap gap-4 text-sm">
          <label>
            תמונת פרופיל
            <input
              type="file"
              accept="image/*"
              className="block text-xs"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void uploadBrokerPublicMedia(f, 'avatar').then((path) =>
                  setForm((s) => ({ ...s, avatar_storage_path: path })),
                );
              }}
            />
          </label>
          <label>
            לוגו
            <input
              type="file"
              accept="image/*"
              className="block text-xs"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void uploadBrokerPublicMedia(f, 'logo').then((path) =>
                  setForm((s) => ({ ...s, logo_storage_path: path })),
                );
              }}
            />
          </label>
          <label>
            קאבר
            <input
              type="file"
              accept="image/*"
              className="block text-xs"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                void uploadBrokerPublicMedia(f, 'cover').then((path) =>
                  setForm((s) => ({ ...s, cover_storage_path: path })),
                );
              }}
            />
          </label>
        </div>
        <Input
          label="כתובת פרופיל (באנגלית)"
          value={form.slug}
          placeholder="david-cohen"
          onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
        />
        <Input
          label="כותרת מקצועית"
          value={form.headline}
          onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))}
        />
        <textarea
          className="min-h-28 w-full rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm"
          placeholder="תיאור מקצועי"
          value={form.bio}
          onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
        />
        <Input
          label="תחומי התמחות (מופרדים בפסיק)"
          value={form.specialties}
          onChange={(e) => setForm((f) => ({ ...f, specialties: e.target.value }))}
        />
        <Input
          label="אזורי פעילות (מופרדים בפסיק)"
          value={form.service_areas}
          onChange={(e) => setForm((f) => ({ ...f, service_areas: e.target.value }))}
        />
        <Input
          label="טלפון לפרסום"
          value={form.phone_public}
          onChange={(e) => setForm((f) => ({ ...f, phone_public: e.target.value }))}
        />
        <Input
          label="אימייל לפרסום"
          value={form.email_public}
          onChange={(e) => setForm((f) => ({ ...f, email_public: e.target.value }))}
        />
        <Input
          label="WhatsApp (E.164)"
          value={form.whatsapp_e164}
          onChange={(e) => setForm((f) => ({ ...f, whatsapp_e164: e.target.value }))}
        />
        <Input
          label="כותרת SEO"
          value={form.seo_title}
          onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))}
        />
        <Input
          label="תיאור SEO"
          value={form.seo_description}
          onChange={(e) => setForm((f) => ({ ...f, seo_description: e.target.value }))}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.show_active_listings}
            onChange={(e) => setForm((f) => ({ ...f, show_active_listings: e.target.checked }))}
          />
          הצג קישור לנכסים פעילים
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.show_property_videos}
            onChange={(e) => setForm((f) => ({ ...f, show_property_videos: e.target.checked }))}
          />
          אפשר הצגת סרטוני נכסים בפרופיל (בהמשך)
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => void save(false)}>
            שמירת טיוטה
          </Button>
          <Button type="button" disabled={saving} onClick={() => void save(true)}>
            פרסום פרופיל
          </Button>
          {form.is_published && previewSlug ? (
            <Link to={`/agent/${form.slug}`} target="_blank">
              <Button type="button" variant="outline" className="gap-2">
                <Eye className="h-4 w-4" />
                תצוגה מקדימה
              </Button>
            </Link>
          ) : previewSlug.length >= 3 ? (
            <p className="text-meta self-center text-xs">תצוגה מקדימה זמינה אחרי פרסום</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}