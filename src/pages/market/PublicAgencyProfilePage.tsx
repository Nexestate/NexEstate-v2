import { Building2, MessageCircle, Share2, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PublicLeadForm } from '../../components/market/PublicLeadForm';
import { publicCanonicalUrl, setPublicPageMeta } from '../../lib/publicPageMeta';
import { agentJsonLd } from '../../lib/publicStructuredData';
import {
  fetchPublicAgencyProfileBySlug,
  submitAgencyProfileLead,
  type PublicAgencyProfile,
} from '../../lib/services/agencyPublicProfileService';
import { fetchPublicAgencyBrokers, type PublicAgencyBroker } from '../../lib/services/agencyMembershipService';
import { resolveBrokerPublicMediaUrl } from '../../lib/services/publicProfileMediaUrls';

export function PublicAgencyProfilePage() {
  const { slug = '' } = useParams();
  const [profile, setProfile] = useState<PublicAgencyProfile | null | undefined>(undefined);
  const [team, setTeam] = useState<(PublicAgencyBroker & { avatarUrl: string | null })[]>([]);
  useEffect(() => {
    if (!slug) {
      setProfile(null);
      return;
    }
    void fetchPublicAgencyProfileBySlug(slug).then(setProfile).catch(() => setProfile(null));
  }, [slug]);

  useEffect(() => {
    setTeam([]);
    if (!profile) return;
    let cancelled = false;
    void fetchPublicAgencyBrokers(profile.id)
      .then((rows) =>
        Promise.all(
          rows.map(async (b) => ({ ...b, avatarUrl: await resolveBrokerPublicMediaUrl(b.avatarStoragePath) })),
        ),
      )
      .then((rows) => {
        if (!cancelled) setTeam(rows);
      });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    const path = `/agency/${profile.slug}`;
    const imageUrl = profile.logo_url ?? profile.cover_url ?? null;
    return setPublicPageMeta({
      title: profile.seo_title?.trim() || `${profile.agency_name} | NexEstate`,
      description:
        profile.seo_description?.trim() || profile.headline?.trim() || profile.bio?.slice(0, 140) || '',
      canonicalPath: path,
      imageUrl,
      jsonLd: agentJsonLd({
        url: publicCanonicalUrl(path),
        name: profile.agency_name,
        description: profile.headline ?? profile.bio,
        imageUrl,
        telephone: profile.phone_public,
        email: profile.email_public,
        areaServed: profile.service_areas,
        sameAs: profile.website_url,
        isOrganization: true,
      }),
    });
  }, [profile]);

  if (profile === undefined) {
    return (
      <PublicLayout>
        <p className="p-10 text-center text-muted-foreground">טוען…</p>
      </PublicLayout>
    );
  }

  if (!profile) {
    return (
      <PublicLayout>
        <EmptyState icon={Building2} title="משרד התיווך לא נמצא" description="ייתכן שהפרופיל לא פורסם." />
      </PublicLayout>
    );
  }

  const waHref = profile.whatsapp_e164
    ? `https://wa.me/${profile.whatsapp_e164.replace(/\D/g, '')}`
    : null;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        {profile.cover_url ? (
          <img src={profile.cover_url} alt="" className="h-40 w-full rounded-2xl object-cover" />
        ) : null}
        <header className="flex flex-col items-center gap-3 text-center">
          {profile.logo_url ? (
            <img src={profile.logo_url} alt="" className="h-20 w-20 rounded-2xl object-cover" />
          ) : null}
          <h1 className="text-2xl font-bold">{profile.agency_name}</h1>
          {profile.headline ? <p className="text-muted-foreground">{profile.headline}</p> : null}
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
              onClick={() =>
                void navigator.share?.({
                  title: profile.agency_name,
                  url: `${window.location.origin}/agency/${profile.slug}`,
                })
              }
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
            <CardContent className="pt-6 text-sm text-muted-foreground">{profile.bio}</CardContent>
          </Card>
        ) : null}
        {team.length > 0 ? (
          <section aria-labelledby="agency-team-heading" className="space-y-3">
            <h2 id="agency-team-heading" className="font-semibold">
              הצוות
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {team.map((b) => (
                <li key={b.brokerUserId}>
                  <Link
                    to={`/agent/${b.slug}`}
                    className="flex items-center gap-3 rounded-xl border border-border p-3 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {b.avatarUrl ? (
                      <img src={b.avatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <UserRound className="h-5 w-5" aria-hidden />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{b.displayName}</span>
                      {b.headline ? (
                        <span className="block truncate text-xs text-muted-foreground">{b.headline}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <div>
          <Link to="/market">
            <Button type="button" variant="outline">
              נכסים פעילים בשוק
            </Button>
          </Link>
        </div>
        <Card>
          <CardContent className="space-y-3 pt-6">
            <h2 className="font-semibold">פנייה למשרד</h2>
            <PublicLeadForm
              successMessage="הפנייה נשלחה. המשרד יחזור אליכם בהקדם."
              onSubmit={(v) =>
                submitAgencyProfileLead({
                  agencyProfileId: profile.id,
                  name: v.name,
                  phone: v.phone,
                  email: v.email,
                  message: v.message,
                  sourceSlug: profile.slug,
                })
              }
            />
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}