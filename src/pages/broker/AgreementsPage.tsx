import { ChevronLeft, Copy, ExternalLink, FileCheck, FileDown, FileSignature, MoreHorizontal, Plus, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { propertySigningHref } from '../../lib/propertyNav';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { filterSigningLinksPending } from '../../lib/listFilterEngine';
import { AgreementLinkActionsMenu } from '../../components/broker/AgreementLinkActionsMenu';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageLoader } from '../../components/ui/PageLoader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { useSigningLinks } from '../../hooks/useSigningLinks';
import type { SigningLink } from '../../types/domain';
import { presentSigningLink } from '../../lib/signingLinkPresentation';
import { AGREEMENT_TYPE_LABELS } from '../../lib/constants';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { isBrokerageDraftLink } from '../../lib/services/brokerageAgreementDraftService';
import { KpiActiveFilterBar } from '../../components/dashboard/KpiActiveFilterBar';
import { useToast } from '../../contexts/ToastContext';
import { SigningLinkManageModal } from '../../components/signing/SigningLinkManageModal';
import { Input } from '../../components/ui/Input';

export function AgreementsPage() {
  const { toast } = useToast();
  const { openQuickAdd } = useQuickAdd();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const propertyFilter = searchParams.get('property');

  useEffect(() => {
    if (propertyFilter) {
      navigate(propertySigningHref(propertyFilter), { replace: true });
    }
  }, [propertyFilter, navigate]);
  const statusFilter = searchParams.get('status');
  const pendingOnly = statusFilter === 'pending';
  const signedOnly = statusFilter === 'signed';
  const { links, loading, fetchLinks, cancelLink, deleteLink, markAsSent, emailSigningLink } =
    useSigningLinks();
  const scopedLinks = useMemo(() => {
    const base = propertyFilter ? links.filter((l) => l.property_id === propertyFilter) : links;
    return base.filter((l) => !isBrokerageDraftLink(l));
  }, [links, propertyFilter]);

  const draftLinks = useMemo(
    () =>
      links.filter(
        (l) =>
          isBrokerageDraftLink(l) && (!propertyFilter || l.property_id === propertyFilter),
      ),
    [links, propertyFilter],
  );

  const pendingLinks = useMemo(() => filterSigningLinksPending(scopedLinks), [scopedLinks]);

  const signedLinks = useMemo(() => scopedLinks.filter((l) => l.status === 'signed'), [scopedLinks]);

  const filteredLinks = useMemo(() => {
    if (pendingOnly) return pendingLinks;
    if (signedOnly) return signedLinks;
    return scopedLinks;
  }, [pendingOnly, signedOnly, pendingLinks, signedLinks, scopedLinks]);

  const agreementStatusKpi: 'all' | 'pending' | 'signed' = pendingOnly
    ? 'pending'
    : signedOnly
      ? 'signed'
      : 'all';

  const setAgreementStatusFilter = (status: 'all' | 'pending' | 'signed') => {
    applyKpiFilter(() => {
      const next = new URLSearchParams(searchParams);
      if (status === 'all') next.delete('status');
      else next.set('status', status);
      setSearchParams(next, { replace: true });
    });
  };
  const [copied, setCopied] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [manageLink, setManageLink] = useState<SigningLink | null>(null);
  const openMenuLink = menuOpen ? filteredLinks.find((l) => l.id === menuOpen) : undefined;

  const searchedLinks = useMemo(() => {
    const q = search.trim();
    if (!q) return filteredLinks;
    return filteredLinks.filter(
      (l) =>
        l.client_name.includes(q) ||
        (l.client_email?.includes(q) ?? false) ||
        (l.property_description?.includes(q) ?? false) ||
        (l.document_title?.includes(q) ?? false),
    );
  }, [filteredLinks, search]);

  useEntityCreated('agreement', fetchLinks);

  const copyLink = (token: string) => {
    const url = `${window.location.origin}/sign/${token}`;
    void navigator.clipboard.writeText(url);
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  };

  const runAction = async (id: string, action: () => Promise<boolean>) => {
    setActionLoading(id);
    await action();
    setActionLoading(null);
    setMenuOpen(null);
  };

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      {scopedLinks.length > 0 ? (
        <StatCardGrid className="mb-4 sm:grid-cols-3">
          <StatCard
            label="סה״כ קישורים"
            value={scopedLinks.length}
            icon={FileSignature}
            color="#8b5cf6"
            loading={loading}
            active={!pendingOnly && !signedOnly}
            onClick={() => setAgreementStatusFilter('all')}
          />
          <StatCard
            label="ממתינים לחתימה"
            value={pendingLinks.length}
            icon={Timer}
            color="#f59e0b"
            loading={loading}
            active={pendingOnly}
            onClick={() => toggleKpiFilter(agreementStatusKpi, 'pending', 'all', setAgreementStatusFilter)}
          />
          <StatCard
            label="חתומים"
            value={signedLinks.length}
            icon={FileCheck}
            color="#10b981"
            loading={loading}
            active={signedOnly}
            onClick={() => toggleKpiFilter(agreementStatusKpi, 'signed', 'all', setAgreementStatusFilter)}
          />
        </StatCardGrid>
      ) : null}

      {draftLinks.length > 0 ? (
        <section className="rounded-2xl border border-border/80 bg-card/40 p-4">
          <h2 className="mb-2 text-base font-semibold">טיוטות הסכם תיווך ({draftLinks.length})</h2>
          <p className="text-muted-foreground mb-3 text-xs">
            טיוטות נשמרות בשרת. לאחר יצירת קישור לחתימה הטיוטה תוחלף בהסכם פעיל.
          </p>
          <ul className="space-y-2">
            {draftLinks.slice(0, 12).map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-medium">{d.client_name || 'טיוטה ללא שם'}</p>
                  <p className="text-muted-foreground text-xs">
                    נשמר {d.created_at ? formatBusinessDate(d.created_at) : '—'}
                    {d.deal_type ? ` · ${d.deal_type}` : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openQuickAdd('agreement', { brokerageDraftId: d.id, propertyId: d.property_id ?? undefined })}
                >
                  המשך עריכה
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pendingOnly ? (
        <KpiActiveFilterBar label="ממתינים לחתימה" onClear={() => setAgreementStatusFilter('all')} />
      ) : signedOnly ? (
        <KpiActiveFilterBar label="הסכמים חתומים" onClear={() => setAgreementStatusFilter('all')} />
      ) : null}

      <PageHeader
        title="הסכמי תיווך וחתימות"
        description="יצירה וניהול קישורי חתימה לעסקי תיווך — נפרד ממסמכי החתימה בתוך נכס מנוהל ומחוזי השכירות."
        action={
          <Button onClick={() => openQuickAdd('agreement', undefined)}>
            <Plus className="h-4 w-4" />
            קישור חדש
          </Button>
        }
      />

      <Input
        label="חיפוש הסכם"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="שם לקוח, אימייל או תיאור נכס"
        className="max-w-md"
      />

      {searchedLinks.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="אין קישורי חתימה"
          description="השתמשו בכפתור «קישור חדש» למעלה כדי ליצור קישור ולשלוח ללקוח לחתימה דיגיטלית."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>לקוח</TableHead>
              <TableHead>נכס</TableHead>
              <TableHead>סוג</TableHead>
              <TableHead>עמלה</TableHead>
              <TableHead>מצב</TableHead>
              <TableHead>פעולות</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {searchedLinks.map((link: SigningLink) => (
              <TableRow
                key={link.id}
                tabIndex={0}
                className="cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                onClick={() => setManageLink(link)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setManageLink(link);
                  }
                }}
              >
                <TableCell>
                  <p className="font-medium">{link.document_title ?? link.client_name}</p>
                  <p className="text-xs text-muted-foreground">{link.client_name}</p>
                  <p className="text-xs text-muted-foreground">{link.client_phone}</p>
                  {link.client_email && (
                    <p className="text-xs text-muted-foreground">{link.client_email}</p>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {link.property_title ?? link.property_description ?? '—'}
                </TableCell>
                <TableCell>
                  {AGREEMENT_TYPE_LABELS[link.agreement_type] ?? link.agreement_type}
                </TableCell>
                <TableCell>
                  {link.commission_percent != null ? `${link.commission_percent}%` : '—'}
                </TableCell>
                <TableCell>
                  {(() => {
                    const p = presentSigningLink(link);
                    return (
                      <div className="space-y-1">
                        <Badge variant={p.lifecycleVariant}>{p.lifecycleLabel}</Badge>
                        {p.inviteDeliveryLabel && !p.isSigned ? (
                          <p className="text-xs text-muted-foreground">{p.inviteDeliveryLabel}</p>
                        ) : null}
                        {p.signedCopyDeliveryLabel ? (
                          <p className="text-xs text-muted-foreground">{p.signedCopyDeliveryLabel}</p>
                        ) : null}
                        {p.pdfLabel ? (
                          <p className="text-xs text-muted-foreground">{p.pdfLabel}</p>
                        ) : null}
                        {link.signed_at ? (
                          <p className="text-xs text-muted-foreground">
                            חתום: {formatBusinessDate(link.signed_at)}
                          </p>
                        ) : null}
                      </div>
                    );
                  })()}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => setManageLink(link)}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden />
                      ניהול הסכם
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => copyLink(link.token)}
                      title="העתק קישור"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <a href={`/sign/${link.token}`} target="_blank" rel="noreferrer">
                      <Button variant="ghost" size="icon" title="פתח">
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </a>
                    {link.pdf_url && (
                      <a href={link.pdf_url} target="_blank" rel="noreferrer">
                        <Button variant="ghost" size="icon" title="הורד PDF">
                          <FileDown className="h-4 w-4" />
                        </Button>
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="פעולות נוספות להסכם"
                      title="פעולות נוספות"
                      onClick={(e) => {
                        if (menuOpen === link.id) {
                          setMenuOpen(null);
                          setMenuAnchor(null);
                        } else {
                          setMenuOpen(link.id);
                          setMenuAnchor(e.currentTarget);
                        }
                      }}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </div>
                  {copied === link.token && <span className="text-xs text-success">הועתק!</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <SigningLinkManageModal
        open={Boolean(manageLink)}
        link={manageLink}
        onClose={() => setManageLink(null)}
        onSendEmail={(l) => emailSigningLink(l)}
        onDeliveryUpdated={() => void fetchLinks()}
        onEditAgreement={(l) => {
          setManageLink(null);
          openQuickAdd('agreement', {
            editSigningLinkId: l.id,
            propertyId: l.property_id ?? undefined,
          });
        }}
      />

      {openMenuLink && (
        <AgreementLinkActionsMenu
          link={openMenuLink}
          open={Boolean(menuOpen)}
          anchorEl={menuAnchor}
          onClose={() => {
            setMenuOpen(null);
            setMenuAnchor(null);
          }}
          loading={actionLoading === openMenuLink.id}
          onMarkSent={() => void runAction(openMenuLink.id, () => markAsSent(openMenuLink.id))}
          onSendEmail={() =>
            void (async () => {
              setActionLoading(openMenuLink.id);
              const result = await emailSigningLink(openMenuLink);
              setActionLoading(null);
              setMenuOpen(null);
              setMenuAnchor(null);
              if (!result.sent) {
                toast({
                  variant: 'error',
                  title: 'שליחת המייל נכשלה',
                  description: result.error ?? 'הקישור עדיין תקף — העתיקו או השתמשו ב-WhatsApp',
                });
              } else {
                toast({
                  variant: 'success',
                  title: 'המייל נמסר לספק',
                  description: 'הספק קיבל את ההודעה. אין כאן אישור הגעה לתיבת הדואר.',
                });
              }
            })()
          }
          onCancel={() => void runAction(openMenuLink.id, () => cancelLink(openMenuLink.id))}
          onDelete={() => {
            if (!window.confirm('למחוק את קישור החתימה?')) return;
            void runAction(openMenuLink.id, () => deleteLink(openMenuLink.id));
          }}
        />
      )}
    </div>
  );
}
