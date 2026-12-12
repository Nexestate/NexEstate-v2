import { Building2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../../contexts/ToastContext";
import {
  AGENCY_ROLE_LABELS,
  fetchMyAgencyMemberships,
  leaveAgency,
  respondAgencyInvite,
  setMyAgencyDisplay,
  type MyAgencyMembership,
} from "../../lib/services/agencyMembershipService";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card, CardContent, CardTitle } from "../ui/Card";
import { AgencyMembersPanel } from "./AgencyMembersPanel";

export function MyAgencyMembershipsPanel() {
  const { toast } = useToast();
  const [rows, setRows] = useState<MyAgencyMembership[]>([]);
  const [showOnProfile, setShowOnProfile] = useState<Record<string, boolean>>(
    {},
  );
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    void fetchMyAgencyMemberships()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  useEffect(load, [load]);

  const run = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast({ title: success, variant: "success" });
      load();
    } catch (e) {
      toast({
        title: "הפעולה נכשלה",
        description: e instanceof Error ? e.message : "",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  if (rows.length === 0) return null;

  return (
    <>
      <Card>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-primary" />
          המשרדים שלי
        </CardTitle>
        <CardContent className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            הצטרפות למשרד אינה משתפת את הלקוחות, הלידים, הנכסים המנוהלים או
            הכספים שלכם. המשרד יראה רק את הפרופיל הציבורי ואת המודעות המפורסמות
            שלכם.
          </p>
          <ul className="space-y-3" aria-label="הזמנות וחברות במשרדים">
            {rows.map((m) => {
              const display = showOnProfile[m.agencyProfileId] ?? true;
              return (
                <li
                  key={m.agencyProfileId}
                  className="space-y-3 rounded-xl border border-border p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-medium">
                      {m.agencyIsPublished ? (
                        <Link
                          to={`/agency/${m.agencySlug}`}
                          target="_blank"
                          className="hover:text-primary"
                        >
                          {m.agencyName}
                        </Link>
                      ) : (
                        m.agencyName
                      )}
                    </p>
                    <Badge
                      variant={m.status === "active" ? "success" : "warning"}
                    >
                      {m.status === "active" ? "חבר/ה" : "הזמנה ממתינה"}
                    </Badge>
                    <Badge variant="outline">
                      {AGENCY_ROLE_LABELS[m.role]}
                    </Badge>
                  </div>

                  {m.status === "invited" ? (
                    <>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={display}
                          onChange={(e) =>
                            setShowOnProfile((s) => ({
                              ...s,
                              [m.agencyProfileId]: e.target.checked,
                            }))
                          }
                        />
                        הצגת הפרופיל שלי בעמוד המשרד
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                respondAgencyInvite(
                                  m.agencyProfileId,
                                  true,
                                  display,
                                ),
                              "הצטרפת למשרד",
                            )
                          }
                        >
                          אישור הצטרפות
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                respondAgencyInvite(
                                  m.agencyProfileId,
                                  false,
                                  false,
                                ),
                              "ההזמנה נדחתה",
                            )
                          }
                        >
                          דחייה
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={m.displayOnProfile}
                          disabled={busy}
                          onChange={(e) =>
                            void run(
                              () =>
                                setMyAgencyDisplay(
                                  m.agencyProfileId,
                                  e.target.checked,
                                ),
                              e.target.checked
                                ? "מוצג בעמוד המשרד"
                                : "הוסתר מעמוד המשרד",
                            )
                          }
                        />
                        הצגת הפרופיל שלי בעמוד המשרד
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          if (!window.confirm(`לעזוב את ${m.agencyName}?`))
                            return;
                          void run(
                            () => leaveAgency(m.agencyProfileId),
                            "עזבת את המשרד",
                          );
                        }}
                      >
                        עזיבת המשרד
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      {rows
        .filter((m) => m.status === "active" && m.role === "admin")
        .map((m) => (
          <AgencyMembersPanel
            key={`manage-${m.agencyProfileId}`}
            agencyProfileId={m.agencyProfileId}
            agencyName={m.agencyName}
            isOwner={false}
          />
        ))}
    </>
  );
}
