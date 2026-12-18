import {
  AlertTriangle,
  Check,
  FileStack,
  FileUp,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  ScanLine,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import {
  AI_LEASE_DEFAULT_MIN_BULK_APPROVE,
  AI_LEASE_DEMO_CATALOG,
  AI_LEASE_EXTENDED_FIELD_LABELS,
  AI_LEASE_RECONCILE_FIELD_LABELS,
  applyApprovedDiffs,
  applyBlockedReasonHe,
  canPreviewApplyToLease,
  reconcileDiff,
  getAiLeaseProcessingProvider,
  confidencePercent,
  countPendingDecisions,
  documentKindLabelHe,
  listSyntheticFixtureIds,
  mergeReconcileDecisions,
  queueStatusLabelHe,
  tierFromConfidence,
  versionRoleLabelHe,
  type AiLeaseDocumentVersionMeta,
  type AiLeaseExtendedFieldKey,
  type AiLeaseUploadDocumentKind,
  type AiLeaseFieldDecisionState,
  type AiLeaseMatchRefs,
  type AiLeaseReconcileDecisions,
} from '../../lib/aiLease';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { useAiLeaseImportQueue } from '../../hooks/useAiLeaseImportQueue';
import { formatAiLeaseDisplayValue } from './formatAiLeaseValues';
import { cn } from '../../lib/utils';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { correctExtractedField } from '../../lib/aiLease/correctExtractedField';
import {
  applyIsolatedLeaseDiffs,
  loadIsolatedApplyRecord,
  restoreIsolatedLeaseVersion,
  type IsolatedApplyRecord,
} from '../../lib/aiLease/isolatedApplyStore';
import type { AiLeaseExtractionFields } from '../../lib/aiLease/types';

function tierBadgeVariant(tier: ReturnType<typeof tierFromConfidence>): 'success' | 'warning' | 'destructive' {
  if (tier === 'high') return 'success';
  if (tier === 'medium') return 'warning';
  return 'destructive';
}

function ConfidenceBadge({ confidence }: { confidence?: number }) {
  const tier = tierFromConfidence(confidence);
  return (
    <Badge variant={tierBadgeVariant(tier)} title="רמת ביטחון בחילוץ">
      {confidencePercent(confidence)}
    </Badge>
  );
}

type Props = {
  userId?: string | null;
  onApplyPreview?: (message: string) => void;
};

export function AiLeaseImportWorkspace({ userId, onApplyPreview }: Props) {
  const {
    items,
    selected,
    selectedId,
    setSelectedId,
    addFiles,
    loadFixturesByName,
    runProcessing,
    updateItem,
    clearQueue,
  } = useAiLeaseImportQueue(userId);

  const [decisions, setDecisions] = useState<AiLeaseReconcileDecisions>({});
  const [extendedDecisions, setExtendedDecisions] = useState<
    Partial<Record<AiLeaseExtendedFieldKey, AiLeaseFieldDecisionState>>
  >({});
  const [minConfidence, setMinConfidence] = useState(AI_LEASE_DEFAULT_MIN_BULK_APPROVE);
  const [highlightPage, setHighlightPage] = useState<number | null>(null);
  const [matchDraft, setMatchDraft] = useState<Partial<AiLeaseMatchRefs>>({});
  const [processing, setProcessing] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState<Partial<Record<keyof AiLeaseExtractionFields, string>>>({});
  const [isolated, setIsolated] = useState<IsolatedApplyRecord | null>(null);

  useEffect(() => {
    setDecisions({});
    setExtendedDecisions({});
    setMatchDraft(selected?.matchOverrides ?? {});
    setHighlightPage(null);
    setCorrectionDraft({});
    const leaseId = selected?.match?.refs.lease_id;
    setIsolated(leaseId && userId ? loadIsolatedApplyRecord(userId, leaseId) : null);
  }, [selectedId, selected?.matchOverrides, selected?.match?.refs.lease_id, userId]);

  const hasQueued = items.some((i) => i.status === 'queued');

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList) return;
      addFiles(fileList);
    },
    [addFiles],
  );

  const startProcessing = useCallback(async () => {
    setProcessing(true);
    try {
      await runProcessing();
    } finally {
      setProcessing(false);
    }
  }, [runProcessing]);

  const effectiveMatch: AiLeaseMatchRefs | null = useMemo(() => {
    if (!selected?.match) return null;
    const base = selected.match.refs;
    return {
      property_id: matchDraft.property_id ?? base.property_id,
      property_label:
        matchDraft.property_id != null
          ? AI_LEASE_DEMO_CATALOG.properties.find((p) => p.id === matchDraft.property_id)?.title ?? null
          : base.property_label,
      unit_id: matchDraft.unit_id ?? base.unit_id,
      unit_label:
        matchDraft.unit_id != null
          ? AI_LEASE_DEMO_CATALOG.units.find((u) => u.id === matchDraft.unit_id)?.label ?? null
          : base.unit_label,
      tenant_id: matchDraft.tenant_id ?? base.tenant_id,
      tenant_label:
        matchDraft.tenant_id != null
          ? AI_LEASE_DEMO_CATALOG.tenants.find((t) => t.id === matchDraft.tenant_id)?.full_name ?? null
          : base.tenant_label,
      lease_id: matchDraft.lease_id ?? base.lease_id,
      lease_label:
        matchDraft.lease_id != null
          ? AI_LEASE_DEMO_CATALOG.leases.find((l) => l.id === matchDraft.lease_id)?.label ?? null
          : base.lease_label,
    };
  }, [matchDraft, selected?.match]);

  const mergedItems = useMemo(() => {
    if (!selected?.reconcile) return [];
    return mergeReconcileDecisions(selected.reconcile.items, decisions);
  }, [selected?.reconcile, decisions]);

  const pendingCount = selected?.reconcile ? countPendingDecisions(selected.reconcile.items, decisions) : 0;

  const bulkApproveSafe = useCallback(() => {
    if (!selected?.reconcile) return;
    const next: AiLeaseReconcileDecisions = { ...decisions };
    for (const item of selected.reconcile.items) {
      if (item.status === 'unchanged' || item.status === 'missing_in_extraction' || item.applyBlocked) continue;
      if (item.confidence !== undefined && item.confidence < minConfidence) continue;
      next[item.field] = 'approved';
    }
    setDecisions(next);
  }, [decisions, minConfidence, selected?.reconcile]);

  const saveMatchOverrides = useCallback(() => {
    if (!selected) return;
    updateItem(selected.id, { matchOverrides: matchDraft });
  }, [matchDraft, selected, updateItem]);

  const applyGateMessage = useMemo(
    () => applyBlockedReasonHe(selected?.match?.refs.lease_id ?? null),
    [selected?.match?.refs.lease_id],
  );

  const previewApply = useCallback(() => {
    if (!selected?.match?.existingLease || !selected.reconcile) return;
    if (!canPreviewApplyToLease(selected.match.refs.lease_id)) {
      onApplyPreview?.(applyGateMessage ?? 'יישום חסום');
      return;
    }
    const merged = mergeReconcileDecisions(selected.reconcile.items, decisions);
    const preview = applyApprovedDiffs(selected.match.existingLease, merged);
    onApplyPreview?.(
      `תצוגה מקדימה בלבד — לא נשמר ל-DB.\nחוזה ${preview.id}: התחלה ${preview.start_date ?? '—'}, סוף ${preview.end_date ?? '—'}, שכ״ד ${preview.monthly_rent ?? '—'}`,
    );
  }, [applyGateMessage, decisions, onApplyPreview, selected]);

  const applyIsolated = useCallback(() => {
    if (!selected?.match?.existingLease || !selected.reconcile || !userId) return;
    const merged = mergeReconcileDecisions(selected.reconcile.items, decisions);
    const record = applyIsolatedLeaseDiffs({
      userId,
      lease: selected.match.existingLease,
      items: merged,
    });
    setIsolated(record);
    onApplyPreview?.(
      `יישום מבודד נשמר בדפדפן בלבד. החוזים הקיימים לא השתנו.\nגרסאות: ${record.versions.length} · שכ״ד מבודד ${record.current.monthly_rent ?? '—'}`,
    );
  }, [decisions, onApplyPreview, selected, userId]);

  const restoreIsolated = useCallback(() => {
    const leaseId = selected?.match?.refs.lease_id;
    if (!userId || !leaseId || !isolated || isolated.versions.length < 2) return;
    const restored = restoreIsolatedLeaseVersion({
      userId,
      leaseId,
      versionIndex: isolated.versions.length - 2,
    });
    if (restored) {
      setIsolated(restored);
      onApplyPreview?.(`שוחזרה גרסה מבודדת קודמת. החוזה במערכת לא השתנה.`);
    }
  }, [isolated, onApplyPreview, selected?.match?.refs.lease_id, userId]);

  const saveCorrection = useCallback(
    (key: keyof AiLeaseExtractionFields) => {
      if (!selected?.extraction) return;
      const raw = correctionDraft[key];
      if (raw == null) return;
      const extraction = correctExtractedField(selected.extraction, key, raw);
      const reconcile =
        selected.match?.existingLease != null
          ? reconcileDiff(selected.match.existingLease, extraction)
          : selected.reconcile;
      updateItem(selected.id, { extraction, reconcile });
    },
    [correctionDraft, selected, updateItem],
  );

  const extendedRows = useMemo(() => {
    const fields = selected?.extraction?.fields;
    if (!fields) return [];
    const keys = Object.keys(AI_LEASE_EXTENDED_FIELD_LABELS) as AiLeaseExtendedFieldKey[];
    return keys
      .filter((key) => key in fields)
      .map((key) => {
        const field = fields[key];
        if (!field) return null;
        return { key, field };
      })
      .filter(Boolean) as Array<{ key: AiLeaseExtendedFieldKey; field: NonNullable<typeof fields[AiLeaseExtendedFieldKey]> }>;
  }, [selected?.extraction?.fields]);

  const demo = isDemoMode();

  return (
    <div className="flex flex-col gap-6">
      <Card className="border-border/80 bg-card/80">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{demo ? 'העלאת מסמכים (סינתטי)' : 'העלאת מסמכי חוזה'}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {demo
                ? 'PDF/DOCX/JSON עם מזהה synthetic-lease-* — ללא ספק AI וללא חוזים אמיתיים.'
                : 'PDF דיגיטלי, DOCX או סריקה. החילוץ מקומי בעברית ובאנגלית. אין שליחה לספק חיצוני ואין עדכון אוטומטי של החוזים הקיימים.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!hasQueued || processing}
              onClick={() => void startProcessing()}
            >
              {processing ? <Loader2 className="ms-1 h-4 w-4 animate-spin" /> : <Play className="ms-1 h-4 w-4" />}
              הפעלת תור עיבוד
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={clearQueue}>
              <RefreshCw className="ms-1 h-4 w-4" />
              ניקוי תור
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {demo ? (
          <div className="mb-4 space-y-2">
            <p className="text-sm font-medium text-foreground">טעינה מהירה לפי שם פיקסציה</p>
            <div className="flex flex-wrap gap-2">
              {listSyntheticFixtureIds().map((fixtureId) => (
                <div
                  key={fixtureId}
                  className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/20 px-2 py-1"
                >
                  <span className="max-w-[11rem] truncate text-xs text-muted-foreground">{fixtureId}</span>
                  {(['pdf', 'docx', 'scan'] as const satisfies readonly AiLeaseUploadDocumentKind[]).map((kind) => (
                    <Button
                      key={kind}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => loadFixturesByName([{ fixtureId, documentKind: kind }])}
                    >
                      {documentKindLabelHe(kind)}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    title="נספח לפי אותה פיקסציה"
                    onClick={() =>
                      loadFixturesByName([{ fixtureId, documentKind: 'pdf', asAddendum: true }])
                    }
                  >
                    <GitBranch className="ms-1 h-3 w-3" />
                    נספח
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  loadFixturesByName(
                    listSyntheticFixtureIds().map((fixtureId) => ({ fixtureId, documentKind: 'pdf' as const })),
                  )
                }
              >
                <FileStack className="ms-1 h-4 w-4" />
                טען את שלושת הפיילוט
              </Button>
            </div>
          </div>
          ) : null}
          <label
            className={cn(
              'flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-6 text-center transition hover:bg-primary/10',
            )}
          >
            <FileUp className="mb-2 h-8 w-8 text-primary" />
            <span className="font-medium text-foreground">גררו לכאן או בחרו קבצים מרובים</span>
            <span className="mt-1 text-xs text-muted-foreground">
              {demo ? '3 הקבצים הסינתטיים של הפיילוט נתמכים מהשם' : 'PDF, DOCX, TXT או תמונת סריקה — עד 20MB'}
            </span>
            <input
              type="file"
              className="hidden"
              multiple
              accept=".json,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/json,application/pdf"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(240px,300px)_1fr]">
        <Card className="h-fit border-border/80">
          <CardHeader>
            <CardTitle className="text-base">תור עיבוד ({items.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">אין מסמכים בתור.</p>
            ) : (
              items.map((item) => (
                <QueueRow
                  key={item.id}
                  item={item}
                  active={item.id === selectedId}
                  onSelect={() => setSelectedId(item.id)}
                />
              ))
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          {!selected ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                בחרו מסמך מהתור לאחר העלאה ועיבוד.
              </CardContent>
            </Card>
          ) : selected.status !== 'ready' ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                {selected.status === 'duplicate_blocked'
                  ? 'מסמך כפול — בחרו את העותק המקורי בתור.'
                  : 'המתינו לסיום עיבוד או הפעילו את התור.'}
              </CardContent>
            </Card>
          ) : (
            <>
              {selected.match?.duplicateDetection.possibleDuplicateTenantIds.length ? (
                <Card className="border-warning/50 bg-warning/5">
                  <CardContent className="flex items-start gap-3 py-4">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                    <div className="text-sm">
                      <p className="font-semibold text-warning">זוהו שוכרים דומים — נדרש אישור ידני</p>
                      <p className="text-muted-foreground">
                        מזהים אפשריים: {selected.match.duplicateDetection.possibleDuplicateTenantIds.join(', ')} (
                        {selected.match.duplicateDetection.matchedOn.join(' · ') || 'ללא התאמה'})
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{selected.extraction?.document_meta.title}</CardTitle>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="primary">{selected.extraction?.synthetic ? 'סינתטי' : 'חילוץ מקומי'}</Badge>
                      <Badge variant="outline">{documentKindLabelHe(selected.documentKind)}</Badge>
                      <Badge variant="outline">{versionRoleLabelHe(selected.versionMeta.document_role)}</Badge>
                      <Badge variant="outline">גרסה {selected.versionMeta.revision}</Badge>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={previewApply}
                    disabled={!canPreviewApplyToLease(selected.match?.refs.lease_id ?? null)}
                    title={applyGateMessage ?? undefined}
                  >
                    תצוגת יישום (מקומית)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={applyIsolated}
                    disabled={!canPreviewApplyToLease(selected.match?.refs.lease_id ?? null)}
                  >
                    יישום מבודד
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={restoreIsolated}
                    disabled={!isolated || isolated.versions.length < 2}
                  >
                    שחזור גרסה
                  </Button>
                </CardHeader>
                <CardContent className="grid gap-4 lg:grid-cols-2">
                  <div className="flex flex-col gap-4">
                    <VersionMetaPanel meta={selected.versionMeta} items={items} />
                    <ProviderTracePanel
                      providerName={getAiLeaseProcessingProvider(selected.processingProviderId).displayNameHe}
                      trace={selected.providerTrace ?? []}
                    />
                    {selected.storagePath ? (
                      <p className="text-xs text-muted-foreground">
                        נתיב אחסון: <span className="font-mono">{selected.storagePath}</span>
                      </p>
                    ) : null}
                    <MatchPanel
                      match={effectiveMatch}
                      draft={matchDraft}
                      onChange={setMatchDraft}
                      onSave={saveMatchOverrides}
                    />
                  </div>
                  <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3 text-sm">
                    <span className="font-medium">ניהול ביטחון</span>
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">סף לאישור קבוצתי</span>
                      <input
                        type="range"
                        min={0.5}
                        max={0.99}
                        step={0.01}
                        value={minConfidence}
                        onChange={(e) => setMinConfidence(Number(e.target.value))}
                      />
                      <span>{Math.round(minConfidence * 100)}%</span>
                    </label>
                    <Button type="button" size="sm" variant="secondary" onClick={bulkApproveSafe}>
                      אישור בטוח (מעל הסף, ללא שדות חסומים)
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      שדות מע״מ/שכ״ד היסטוריים נשארים חסומים — ללא מוטציה פיננסית אוטומטית.
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 xl:grid-cols-2">
                <DocumentPane
                  text={selected.documentText ?? ''}
                  highlightPage={highlightPage}
                  pageCount={selected.extraction?.document_meta.page_count ?? 1}
                />
                <div className="flex flex-col gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">השוואה לחוזה קיים</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        ממתין לאישור: {pendingCount} שדות · אין עדכון אוטומטי ל-Supabase
                      </p>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      {mergedItems.map((item) => (
                        <ReconcileFieldRow
                          key={item.field}
                          label={AI_LEASE_RECONCILE_FIELD_LABELS[item.field]}
                          item={item}
                          decision={decisions[item.field] ?? 'pending'}
                          onDecision={(d) => setDecisions((prev) => ({ ...prev, [item.field]: d }))}
                          onShowSource={setHighlightPage}
                        />
                      ))}
                    </CardContent>
                  </Card>

                  {extendedRows.length > 0 ? (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">תנאים מורחבים (תצוגה + אישור)</CardTitle>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-3">
                        {extendedRows.map(({ key, field }) => (
                          <ExtendedFieldRow
                            key={key}
                            label={AI_LEASE_EXTENDED_FIELD_LABELS[key]}
                            value={field.value}
                            sourcePage={field.source_page}
                            snippet={field.source_snippet}
                            confidence={field.confidence}
                            decision={extendedDecisions[key] ?? 'pending'}
                            onDecision={(d) => setExtendedDecisions((p) => ({ ...p, [key]: d }))}
                            onShowSource={setHighlightPage}
                          />
                        ))}
                      </CardContent>
                    </Card>
                  ) : null}

                  {selected.extraction ? (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">תיקון ידני לפי שדה</CardTitle>
                        <p className="text-sm text-muted-foreground">
                          התיקון נשמר על החילוץ במסך זה בלבד. אין כתיבה לחוזה הקיים.
                        </p>
                      </CardHeader>
                      <CardContent className="grid gap-3 sm:grid-cols-2">
                        {(
                          [
                            ['start_date', 'תאריך תחילה'],
                            ['end_date', 'תאריך סיום'],
                            ['monthly_rent', 'שכ״ד'],
                            ['deposit', 'פיקדון'],
                            ['vat_rate', 'שיעור מע״מ'],
                            ['management_fee', 'דמי ניהול'],
                            ['guarantee_amount', 'ערבות'],
                            ['notice_period_days', 'הודעה מוקדמת'],
                            ['renewal_options', 'אופציית הארכה'],
                            ['rent_schedule', 'תקופות מחיר'],
                            ['addenda_notes', 'נספחים'],
                          ] as Array<[keyof AiLeaseExtractionFields, string]>
                        ).map(([key, label]) => {
                          const field = selected.extraction?.fields[key];
                          const current =
                            field && typeof field === 'object' && 'value' in field
                              ? String(field.value ?? '')
                              : '';
                          return (
                            <label key={key} className="flex flex-col gap-1 text-sm">
                              <span className="text-muted-foreground">
                                {label}
                                {field && 'confidence' in field
                                  ? ` · ${Math.round((field.confidence ?? 0) * 100)}%`
                                  : ''}
                                {field && 'source_page' in field ? ` · עמ׳ ${field.source_page}` : ''}
                              </span>
                              {field && 'source_snippet' in field && field.source_snippet ? (
                                <span className="text-xs text-muted-foreground">״{field.source_snippet}״</span>
                              ) : null}
                              <div className="flex gap-2">
                                <input
                                  className="h-10 flex-1 rounded-lg border border-border bg-background px-2"
                                  value={correctionDraft[key] ?? current}
                                  onChange={(e) =>
                                    setCorrectionDraft((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                />
                                <Button type="button" size="sm" variant="outline" onClick={() => saveCorrection(key)}>
                                  שמירה
                                </Button>
                              </div>
                            </label>
                          );
                        })}
                      </CardContent>
                    </Card>
                  ) : null}

                  {isolated ? (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">גרסאות יישום מבודד</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 text-sm">
                        <p>
                          לפני: שכ״ד {isolated.productionSnapshot.monthly_rent ?? '—'} · אחרי:{' '}
                          {isolated.current.monthly_rent ?? '—'}
                        </p>
                        <ul className="space-y-1 text-muted-foreground">
                          {isolated.audit.slice(-5).map((event) => (
                            <li key={`${event.at}-${event.action}`}>{event.detail}</li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function QueueRow({
  item,
  active,
  onSelect,
}: {
  item: AiLeaseQueueItem;
  active: boolean;
  onSelect: () => void;
}) {
  const variant =
    item.status === 'ready'
      ? 'success'
      : item.status === 'error' || item.status === 'duplicate_blocked'
        ? 'destructive'
        : item.status === 'processing'
          ? 'primary'
          : 'outline';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'rounded-lg border px-3 py-2 text-start text-sm transition',
        active ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{item.uploadFileName}</span>
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="outline" className="text-[10px]">
            {documentKindLabelHe(item.documentKind)}
          </Badge>
          <Badge variant={variant}>{queueStatusLabelHe(item.status)}</Badge>
        </div>
      </div>
      {item.status === 'duplicate_blocked' && item.duplicateOfQueueId ? (
        <p className="mt-1 text-xs text-warning">
          כפילות — מקור בתור: {item.duplicateOfQueueId.slice(0, 8)}…
        </p>
      ) : null}
      {item.status === 'processing' || item.status === 'queued' ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
        </div>
      ) : null}
      {item.errorMessage ? <p className="mt-1 text-xs text-destructive">{item.errorMessage}</p> : null}
    </button>
  );
}

function MatchPanel({
  match,
  draft,
  onChange,
  onSave,
}: {
  match: AiLeaseMatchRefs | null;
  draft: Partial<AiLeaseMatchRefs>;
  onChange: (d: Partial<AiLeaseMatchRefs>) => void;
  onSave: () => void;
}) {
  if (!match) return null;
  const fieldClass =
    'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';

  return (
    <div className="flex flex-col gap-2 text-sm">
      <span className="font-medium">התאמה לנכס / יחידה / שוכר / חוזה</span>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">נכס</span>
        <select
          className={fieldClass}
          value={draft.property_id ?? match.property_id ?? ''}
          onChange={(e) => onChange({ ...draft, property_id: e.target.value || null })}
        >
          <option value="">—</option>
          {AI_LEASE_DEMO_CATALOG.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">יחידה</span>
        <select
          className={fieldClass}
          value={draft.unit_id ?? match.unit_id ?? ''}
          onChange={(e) => onChange({ ...draft, unit_id: e.target.value || null })}
        >
          <option value="">—</option>
          {AI_LEASE_DEMO_CATALOG.units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">שוכר</span>
        <select
          className={fieldClass}
          value={draft.tenant_id ?? match.tenant_id ?? ''}
          onChange={(e) => onChange({ ...draft, tenant_id: e.target.value || null })}
        >
          <option value="">—</option>
          {AI_LEASE_DEMO_CATALOG.tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">חוזה קיים</span>
        <select
          className={fieldClass}
          value={draft.lease_id ?? match.lease_id ?? ''}
          onChange={(e) => onChange({ ...draft, lease_id: e.target.value || null })}
        >
          <option value="">חדש / ללא התאמה</option>
          {AI_LEASE_DEMO_CATALOG.leases.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <Button type="button" size="sm" variant="secondary" className="self-start" onClick={onSave}>
        שמירת התאמה (מקומית)
      </Button>
    </div>
  );
}

function DocumentPane({
  text,
  highlightPage,
  pageCount,
}: {
  text: string;
  highlightPage: number | null;
  pageCount: number;
}) {
  const pages = useMemo(() => {
    const chunks = text.split(/(?=---\s*עמוד\s+\d+\s*---)/i);
    if (chunks.length > 1) return chunks;
    return Array.from({ length: pageCount }, (_, i) => {
      if (pageCount === 1) return text;
      return `--- עמוד ${i + 1} ---\n${text}`;
    });
  }, [text, pageCount]);

  return (
    <Card className="flex max-h-[520px] flex-col overflow-hidden">
      <CardHeader>
        <CardTitle className="text-base">מסמך מקור</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto font-mono text-xs leading-relaxed text-muted-foreground">
        {pages.map((block, idx) => {
          const pageNum = idx + 1;
          const active = highlightPage === pageNum;
          return (
            <div
              key={pageNum}
              className={cn(
                'mb-4 rounded-lg border border-transparent p-3 whitespace-pre-wrap',
                active && 'border-primary/50 bg-primary/10 text-foreground',
              )}
            >
              {block.trim()}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function ReconcileFieldRow({
  label,
  item,
  decision,
  onDecision,
  onShowSource,
}: {
  label: string;
  item: ReturnType<typeof mergeReconcileDecisions>[number];
  decision: AiLeaseFieldDecisionState;
  onDecision: (d: AiLeaseFieldDecisionState) => void;
  onShowSource: (page: number) => void;
}) {
  const disabled = item.status === 'unchanged' || item.status === 'missing_in_extraction';
  const decisionBorder =
    decision === 'approved'
      ? 'border-success/40 bg-success/5'
      : decision === 'rejected'
        ? 'border-destructive/40 bg-destructive/5'
        : 'border-border bg-muted/10';
  return (
    <div className={cn('rounded-xl border p-3', decisionBorder)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <div className="flex items-center gap-2">
          <ConfidenceBadge confidence={item.confidence} />
          {item.source_page ? (
            <button
              type="button"
              className="text-xs text-primary underline"
              onClick={() => onShowSource(item.source_page!)}
            >
              מקור עמ׳ {item.source_page}
            </button>
          ) : null}
        </div>
      </div>
      <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <span className="text-xs text-muted-foreground">במערכת</span>
          <p>{formatAiLeaseDisplayValue(item.existingValue)}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">מהמסמך</span>
          <p>{formatAiLeaseDisplayValue(item.extractedValue)}</p>
        </div>
      </div>
      {item.applyBlocked ? (
        <p className="mt-2 text-xs text-warning">חסום ליישום אוטומטי ({item.applyBlockedReason ?? 'מדיניות'})</p>
      ) : null}
      {!disabled ? (
        <div className="mt-3 flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={decision === 'approved' ? 'success' : 'outline'}
            disabled={item.applyBlocked}
            onClick={() => onDecision(decision === 'approved' ? 'pending' : 'approved')}
          >
            <Check className="ms-1 h-3 w-3" />
            אישור
          </Button>
          <Button
            type="button"
            size="sm"
            variant={decision === 'rejected' ? 'destructive' : 'outline'}
            onClick={() => onDecision(decision === 'rejected' ? 'pending' : 'rejected')}
          >
            <X className="ms-1 h-3 w-3" />
            דחייה
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">ללא פעולה נדרשת</p>
      )}
    </div>
  );
}

function VersionMetaPanel({
  meta,
  items,
}: {
  meta: AiLeaseDocumentVersionMeta;
  items: AiLeaseQueueItem[];
}) {
  const parent = meta.parent_queue_item_id
    ? items.find((i) => i.id === meta.parent_queue_item_id)
    : null;
  return (
    <div className="rounded-xl border border-border bg-muted/15 p-3 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <GitBranch className="h-4 w-4 text-primary" />
        מטא-נתוני גרסה / נספח
      </div>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">תפקיד מסמך</dt>
          <dd>{versionRoleLabelHe(meta.document_role)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">מספר גרסה</dt>
          <dd>{meta.revision}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">תווית</dt>
          <dd className="font-mono">{meta.label}</dd>
        </div>
        {parent ? (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">מסמך אב בתור</dt>
            <dd>{parent.uploadFileName}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function ProviderTracePanel({ providerName, trace }: { providerName: string; trace: string[] }) {
  if (trace.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
        <ScanLine className="mb-1 inline h-3.5 w-3.5" /> ספק עיבוד: {providerName} — יופיעו כאן שלבי OCR/חילוץ מדומים לאחר העיבוד.
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-muted/10 p-3 text-xs">
      <p className="mb-2 font-medium text-foreground">ממשק ספק (stub): {providerName}</p>
      <ul className="list-inside list-disc space-y-1 text-muted-foreground">
        {trace.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function ExtendedFieldRow({
  label,
  value,
  sourcePage,
  snippet,
  confidence,
  decision,
  onDecision,
  onShowSource,
}: {
  label: string;
  value: unknown;
  sourcePage: number;
  snippet?: string;
  confidence: number;
  decision: AiLeaseFieldDecisionState;
  onDecision: (d: AiLeaseFieldDecisionState) => void;
  onShowSource: (page: number) => void;
}) {
  return (
    <div className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <div className="flex items-center gap-2">
          <ConfidenceBadge confidence={confidence} />
          <button type="button" className="text-xs text-primary underline" onClick={() => onShowSource(sourcePage)}>
            עמ׳ {sourcePage}
          </button>
        </div>
      </div>
      <p className="mt-2">{formatAiLeaseDisplayValue(value)}</p>
      {snippet ? <p className="mt-1 text-xs text-muted-foreground">״{snippet}״</p> : null}
      <div className="mt-2 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={decision === 'approved' ? 'success' : 'outline'}
          onClick={() => onDecision(decision === 'approved' ? 'pending' : 'approved')}
        >
          אישור תיעוד
        </Button>
        <Button
          type="button"
          size="sm"
          variant={decision === 'rejected' ? 'destructive' : 'outline'}
          onClick={() => onDecision(decision === 'rejected' ? 'pending' : 'rejected')}
        >
          דחייה
        </Button>
      </div>
    </div>
  );
}