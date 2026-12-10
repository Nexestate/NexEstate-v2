import { MessageCircle, Share2, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import {
  fetchPublicBrokerListings,
  fetchPublicBrokerProfileBySlug,
  submitBrokerProfileLead,
  type PublicBrokerProfile,
} from '../../lib/services/brokerPublicProfileService';
import { formatListingPrice } from '../../lib/utils';

export function PublicBrokerProfilePage() {
  const { slug = '' } = useParams();
  const [profile, setProfile] = useState<PublicBrokerProfile | null | undefined>(undefined);
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [listings, setListings] = useState<
    Awaited<ReturnType<typeof fetchPublicBrokerListings>>
  >([]);

  useEffect(() => {
    if (!slug) {
      setProfile(null);
      return;
    }
    void fetchPublicBrokerProfileBySlug(slug)
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [slug]);

  useEffect(() => {
    if (!profile) return;
    const title = profile.seo_title?.trim() || `${profile.display_name ?? 'מתווך'} | NexEstate`;
  const description =
      profile.seo_description?.trim() ||
      profile.headline?.trim() ||
      profile.bio?.slice(0, 140) ||
      'פרופיל מתווך ב-NexEstate';
    if (profile.show_active_listings) {
      void fetchPublicBrokerListings(profile.broker_user_id, 12).then(setListings);
    } else {
      setListings([]);
    }
    return setPublicPageMeta({
      title,
      description,
      canonicalPath: `/agent/${profile.slug}`,
      imageUrl: profile.avatar_url ?? profile.logo_url ?? profile.cover_url ?? null,
    });
  }, [profile]);

  const onSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError('');
    try {
      await submitBrokerProfileLead({
        brokerUserId: profile.broker_user_id,
        name: form.name,
        phone: form.phone,
        email: form.email,
        message: form.message,
        sourceSlug: profile.slug,
      });
      setSent(true);
    } catch {
      setError('שליחת הפנייה נכשלה. נסו שוב.');
    }
  };

  if (profile === undefined) {
    return (
      <PublicLayout>
        <p className="p-10 text-center text-muted-foreground">טוען פרופיל…</p>
      </PublicLayout>
    );
  }

  if (!profile) {
    return (
      <PublicLayout>
        <EmptyState
          icon={UserRound}
          title="הפרופיל לא נמצא"
          description="ייתכן שהפרופיל לא פורסם או שהכתובת שגויה."
        />
      </PublicLayout>
    );
  }

  const displayName = profile.display_name ?? 'מתווך';
  const waHref = profile.whatsapp_e164
    ? `https://wa.me/${profile.whatsapp_e164.replace(/\D/g, '')}`
    : null;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        {profile.cover_url ? (
          <img src={profile.cover_url} alt="" className="h-40 w-full rounded-2xl object-cover" />
        ) : null}
        <header className="space-y-2 text-center">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="mx-auto h-24 w-24 rounded-full border-4 border-background object-cover"
            />
          ) : null}
          <p className="text-meta text-xs">פרופיל מתווך</p>
          <h1 className="text-2xl font-bold">{displayName}</h1>
          {profile.license_number_public ? (
            <p className="text-meta text-xs">רישיון תיווך: {profile.license_number_public}</p>
          ) : null}
          {profile.headline ? <p className="text-muted-foreground">{profile.headline}</p> : null}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {profile.specialties.map((s) => (
              <span key={s} className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                {s}
              </span>
            ))}
          </div>
          {profile.service_areas.length ? (
            <p className="text-sm text-muted-foreground">
              אזורי פעילות: {profile.service_areas.join(' · ')}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-center gap-2">
            {waHref ? (
              <a href={waHref} target="_blank" rel="noreferrer">
                <Button type="button" className="gap-2">
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </Button>
              </a>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => {
                void navigator.share?.({
                  title: displayName,
                  url: `${window.location.origin}/agent/${profile.slug}`,
                });
              }}
            >
              <Share2 className="h-4 w-4" />
              שיתוף
            </Button>
            {profile.website_url ? (
              <a href={profile.website_url} target="_blank" rel="noreferrer">
                <Button type="button" variant="outline" size="sm">
                  אתר
                </Button>
              </a>
            ) : null}
          </div>
        </header>

        {profile.bio ? (
          <Card>
            <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
              {profile.bio}
            </CardContent>
          </Card>
        ) : null}

        {(profile.phone_public || profile.email_public) && (
          <Card>
            <CardContent className="space-y-1 pt-6 text-sm">
              {profile.phone_public ? <p>טלפון: {profile.phone_public}</p> : null}
              {profile.email_public ? <p>אימייל: {profile.email_public}</p> : null}
            </CardContent>
          </Card>
        )}

        {profile.show_active_listings ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">נכסים פעילים</h2>
            {listings.length === 0 ? (
              <p className="text-sm text-muted-foreground">אין מודעות מפורסמות כרגע.</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {listings.map((l) => (
                  <li key={l.id}>
                    <Link
                      to={`/market/listing/${l.id}`}
                      className="block rounded-xl border border-border/80 p-3 hover:bg-muted/40"
                    >
                      <p className="font-medium">{l.title}</p>
                      <p className="text-meta text-xs">{l.city}</p>
                      <p className="text-sm font-semibold text-primary">
                        {formatListingPrice(l.asking_price, { perMonth: l.listing_type === 'rent' })}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        <Card>
          <CardContent className="space-y-4 pt-6">
            <h2 className="font-semibold">פנייה למתווך</h2>
            {sent ? (
              <p className="text-sm text-success">הפנייה נשלחה. המתווך יחזור אליכם בהקדם.</p>
            ) : (
              <form className="space-y-3" onSubmit={(e) => void onSubmitLead(e)}>
                <Input
                  required
                  placeholder="שם מלא"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
                <Input
                  placeholder="טלפון"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                />
                <Input
                  type="email"
                  placeholder="אימייל"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
                <textarea
                  className="min-h-24 w-full rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm"
                  placeholder="הודעה"
                  value={form.message}
                  onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                />
                {error ? <p className="text-sm text-destructive">{error}</p> : null}
                <Button type="submit">שליחה</Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}