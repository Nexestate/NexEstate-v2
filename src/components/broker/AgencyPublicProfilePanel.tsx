import { Building2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../../contexts/ToastContext";
import {
  fetchMyAgencyPublicProfile,
  uploadAgencyPublicMedia,
  upsertMyAgencyPublicProfile,
} from "../../lib/services/agencyPublicProfileService";
import { slugifyBrokerPublicSlug } from "../../lib/services/brokerPublicProfileService";
import { Button } from "../ui/Button";
import { Card, CardContent, CardTitle } from "../ui/Card";
import { FileInputButton } from "../ui/FileInputButton";
import { Input } from "../ui/Input";
import { AgencyMembersPanel } from "./AgencyMembersPanel";

export function AgencyPublicProfilePanel() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [form, setForm] = useState({
    slug: "",
    agency_name: "",
    headline: "",
    bio: "",
    specialties: "",
    service_areas: "",
    phone_public: "",
    email_public: "",
    whatsapp_e164: "",
    website_url: "",
    seo_title: "",
    seo_description: "",
    is_published: false,
    logo_storage_path: null as string | null,
    cover_storage_path: null as string | null,
  });

  useEffect(() => {
    void fetchMyAgencyPublicProfile()
      .then((row) => {
        if (!row) return;
        setAgencyId(row.id);
        setForm({
          slug: row.slug,
          agency_name: row.agency_name,
          headline: row.headline ?? "",
          bio: row.bio ?? "",
          specialties: row.specialties.join(", "),
          service_areas: row.service_areas.join(", "),
          phone_public: row.phone_public ?? "",
          email_public: row.email_public ?? "",
          whatsapp_e164: row.whatsapp_e164 ?? "",
          website_url: row.website_url ?? "",
          seo_title: row.seo_title ?? "",
          seo_description: row.seo_description ?? "",
          is_published: row.is_published,
          logo_storage_path: row.logo_storage_path,
          cover_storage_path: row.cover_storage_path,
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async (publish: boolean) => {
    setSaving(true);
    try {
      const row = await upsertMyAgencyPublicProfile({
        slug: form.slug,
        agency_name: form.agency_name,
        headline: form.headline,
        bio: form.bio,
        specialties: form.specialties
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        service_areas: form.service_areas
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        phone_public: form.phone_public,
        email_public: form.email_public,
        whatsapp_e164: form.whatsapp_e164,
        website_url: form.website_url,
        seo_title: form.seo_title,
        seo_description: form.seo_description,
        logo_storage_path: form.logo_storage_path,
        cover_storage_path: form.cover_storage_path,
        is_published: publish,
        publish,
      });
      setAgencyId(row.id);
      setForm((f) => ({
        ...f,
        slug: row.slug,
        is_published: row.is_published,
      }));
      toast({
        title: publish ? "פרופיל המשרד פורסם" : "טיוטה נשמרה",
        variant: "success",
      });
    } catch (e) {
      toast({
        title: "שמירה נכשלה",
        description: e instanceof Error ? e.message : "",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const onImage = async (file: File, kind: "logo" | "cover") => {
    const path = await uploadAgencyPublicMedia(file, kind);
    setForm((f) => ({
      ...f,
      logo_storage_path: kind === "logo" ? path : f.logo_storage_path,
      cover_storage_path: kind === "cover" ? path : f.cover_storage_path,
    }));
  };

  if (loading) return null;

  return (
    <>
      <Card>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-primary" />
          פרופיל משרד תיווך
        </CardTitle>
        <CardContent className="mt-4 space-y-3">
          <Input
            label="שם המשרד"
            value={form.agency_name}
            onChange={(e) => setForm({ ...form, agency_name: e.target.value })}
          />
          <Input
            label="כתובת (slug)"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
          <Input
            label="כותרת"
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
          />
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium">תיאור המשרד</span>
            <textarea
              className="min-h-24 w-full rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <FileInputButton
              label="לוגו המשרד"
              accept="image/*"
              hasExisting={Boolean(form.logo_storage_path)}
              onSelect={(f) => onImage(f, "logo")}
            />
            <FileInputButton
              label="תמונת כיסוי"
              accept="image/*"
              hasExisting={Boolean(form.cover_storage_path)}
              onSelect={(f) => onImage(f, "cover")}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => void save(false)}
            >
              שמירת טיוטה
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void save(true)}
            >
              פרסום
            </Button>
            {form.is_published &&
            slugifyBrokerPublicSlug(form.slug).length >= 3 ? (
              <Link to={`/agency/${form.slug}`} target="_blank">
                <Button type="button" variant="outline" size="sm">
                  צפייה ציבורית
                </Button>
              </Link>
            ) : null}
          </div>
        </CardContent>
      </Card>
      {agencyId ? (
        <AgencyMembersPanel
          agencyProfileId={agencyId}
          agencyName={form.agency_name}
          isOwner
        />
      ) : null}
    </>
  );
}
