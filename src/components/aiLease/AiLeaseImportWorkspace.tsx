import {
  AlertTriangle,
  Check,
  FileStack,
  FileUp,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import {
  AI_LEASE_EXTENDED_FIELD_LABELS,
  AI_LEASE_RECONCILE_FIELD_LABELS,
  applyApprovedDiffs,
  applyBlockedReasonHe,
  canPreviewApplyToLease,
  reconcileDiff,
  countPendingDecisions,
  listSyntheticFixtureIds,
  resolveSyntheticFixtureId,
  syntheticFixtureLabelHe,
  mergeReconcileDecisions,
  queueStatusLabelHe,
  versionRoleLabelHe,
  type AiLeaseDocumentVersionMeta,
  type AiLeaseExtendedFieldKey,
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
import { loadAiLeaseMatchCatalog, type AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import { uploadAiLeaseSessionJson } from '../../lib/aiLease/aiLeaseStorageUpload';
import { applyIsolatedBusinessActions } from '../../lib/aiLease/isolatedBusinessApply';
import { LeasePdfViewer } from './LeasePdfViewer';
import { confidenceLabelHe } from '../../lib/aiLease/confidence';

const STEPS = [
  { id: 1, label: 'העלאת חוזים' },
  { id: 2, label: 'זיהוי שוכר, נכס ויחידה' },
  { id: 3, label: 'בדיקת הנתונים וההתאמות' },
  { id: 4, label: 'אישור ושמירה' },
] as const;

type Props = {
  userId?: string | null;
  onApplyPreview?: (message: string) => void;
};

export function AiLeaseImportWorkspace({ userId, onApplyPreview }: Props) {
  const {
    items,
    selected,
    selectedFile,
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
  const [highlightPage, setHighlightPage] = useState(1);
  const [matchDraft, setMatchDraft] = useState<Partial<AiLeaseMatchRefs>>({});
  const [processing, setProcessing] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState<Partial<Record<keyof AiLeaseExtractionFields, string>>>({});
  const [isolated, setIsolated] = useState<IsolatedApplyRecord | null>(null);
  const [catalog, setCatalog] = useState<AiLeaseMatchCatalog | null>(null);
  const [step, setStep] = useState(() => {
    const raw = userId ? localStorage.getItem(`nexestate-ai-lease-step:${userId}`) : null;
    const n = raw ? Number(raw) : 1;
    return n >= 1 && n <= 4 ? n : 1;
  });
  const [showRawText, setShowRawText] = useState(false);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(`nexestate-ai-lease-step:${userId}`, String(step));
  }, [step, userId]);

  useEffect(() => {
    void loadAiLeaseMatchCatalog()
      .then(setCatalog)
      .catch(() => setCatalog({ properties: [], units: [], tenants: [], leases: [] }));
  }, []);

  useEffect(() => {
    setDecisions({});
    setExtendedDecisions({});
    setMatchDraft(selected?.matchOverrides ?? {});
    setHighlightPage(1);
    setCorrectionDraft({});
    const leaseId = selected?.match?.refs.lease_id;
    setIsolated(leaseId && userId ? loadIsolatedApplyRecord(userId, leaseId) : null);
    if (selected?.status === 'ready') setStep((cur) => Math.max(cur, 2));
  }, [selectedId, selected?.matchOverrides, selected?.match?.refs.lease_id, selected?.status, userId]);

  const hasQueued = items.some((i) => i.status === 'queued');
  const demo = isDemoMode();

  const persistSession = useCallback(
    async (item: AiLeaseQueueItem) => {
      if (!userId || item.storageStatus !== 'saved') return;
      await uploadAiLeaseSessionJson({
        userId,
        queueItemId: item.id,
        payload: {
          queueItemId: item.id,
          fileName: item.uploadFileName,
          storagePath: item.storagePath,
          extraction: item.extraction,
          match: item.match,
          matchOverrides: item.matchOverrides,
          reconcile: item.reconcile,
          versionMeta: item.versionMeta,
          status: item.status,
          savedAt: new Date().toISOString(),
        },
      });
    },
    [userId],
  );

  const startProcessing = useCallback(async () => {
    setProcessing(true);
    try {
      await runProcessing();
      setStep(2);
    } finally {
      setProcessing(false);
    }
  }, [runProcessing]);

  const effectiveMatch: AiLeaseMatchRefs | null = useMemo(() => {
    if (!selected?.match) return null;
    const base = selected.match.refs;
    const propertyId = matchDraft.property_id ?? base.property_id;
    const unitId = matchDraft.unit_id ?? base.unit_id;
    const tenantId = matchDraft.tenant_id ?? base.tenant_id;
    const leaseId = matchDraft.lease_id ?? base.lease_id;
    return {
      property_id: propertyId,
      property_label: catalog?.properties.find((p) => p.id === propertyId)?.title ?? base.property_label,
      unit_id: unitId,
      unit_label: catalog?.units.find((u) => u.id === unitId)?.label ?? base.unit_label,
      tenant_id: tenantId,
      tenant_label: catalog?.tenants.find((t) => t.id === tenantId)?.full_name ?? base.tenant_label,
      lease_id: leaseId,
      lease_label: catalog?.leases.find((l) => l.id === leaseId)?.label ?? base.lease_label,
      create_tenant: matchDraft.create_tenant ?? base.create_tenant,
      create_unit: matchDraft.create_unit ?? base.create_unit,
    };
  }, [catalog, matchDraft, selected?.match]);

  const mergedItems = useMemo(() => {
    if (!selected?.reconcile) return [];
    return mergeReconcileDecisions(selected.reconcile.items, decisions);
  }, [selected?.reconcile, decisions]);

  const pendingCount = selected?.reconcile ? countPendingDecisions(selected.reconcile.items, decisions) : 0;

  const saveMatchOverrides = useCallback(() => {
    if (!selected) return;
    updateItem(selected.id, { matchOverrides: matchDraft });
    void persistSession({ ...selected, matchOverrides: matchDraft });
    setStep(3);
  }, [matchDraft, persistSession, selected, updateItem]);

  const applyGateMessage = useMemo(
    () => applyBlockedReasonHe(selected?.match?.refs.lease_id ?? null),
    [selected?.match?.refs.lease_id],
  );

  const previewApply = useCallback(() => {
    if (!selected?.match?.existingLease || !selected.reconcile) return;
    if (!canPreviewApplyToLease(selected.match.refs.lease_id)) {
      onApplyPreview?.(applyGateMessage ?? 'השמירה חסומה');
      return;
    }
    const merged = mergeReconcileDecisions(selected.reconcile.items, decisions);
    const preview = applyApprovedDiffs(selected.match.existingLease, merged);
    onApplyPreview?.(
      `תצוגה מקדימה בלבד — החוזים במערכת לא השתנו.\nחוזה ${preview.id}: התחלה ${preview.start_date ?? '—'}, סוף ${preview.end_date ?? '—'}, שכ״ד ${preview.monthly_rent ?? '—'}`,
    );
  }, [applyGateMessage, decisions, onApplyPreview, selected]);

  const applyIsolated = useCallback(() => {
    if (!userId) return;
    const actions = [];
    if (effectiveMatch?.create_tenant && selected?.extraction) {
      actions.push({
        kind: 'tenant' as const,
        label: selected.extraction.tenant_hint.display_name,
        payload: { ...selected.extraction.tenant_hint },
      });
    }
    if (effectiveMatch?.create_unit) {
      actions.push({
        kind: 'unit' as const,
        label: selected?.extraction?.fields.unit_number?.value ?? 'יחידה חדשה',
        payload: {
          unit_number: selected?.extraction?.fields.unit_number?.value ?? null,
          floor: selected?.extraction?.fields.floor?.value ?? null,
        },
      });
    }
    if (selected?.match?.existingLease && selected.reconcile) {
      const merged = mergeReconcileDecisions(selected.reconcile.items, decisions);
      const record = applyIsolatedLeaseDiffs({
        userId,
        lease: selected.match.existingLease,
        items: merged,
      });
      setIsolated(record);
    } else if (selected?.extraction) {
      actions.push({
        kind: 'lease' as const,
        label: selected.extraction.document_meta.title,
        payload: {
          tenant: effectiveMatch?.tenant_label,
          unit: effectiveMatch?.unit_label,
          start_date: selected.extraction.fields.start_date?.value,
          monthly_rent: selected.extraction.fields.monthly_rent?.value,
        },
      });
    }
    if (actions.length > 0) applyIsolatedBusinessActions({ userId, actions });
    onApplyPreview?.(
      'האישור נשמר בסביבה מבודדת. 29 החוזים הקיימים לא השתנו, ולא נוצרו רשומות עסקיות אמיתיות.',
    );
  }, [decisions, effectiveMatch, onApplyPreview, selected, userId]);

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
      onApplyPreview?.('שוחזרה גרסה מבודדת קודמת. החוזה במערכת לא השתנה.');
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
      void persistSession({ ...selected, extraction, reconcile });
    },
    [correctionDraft, persistSession, selected, updateItem],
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
      .filter(Boolean) as Array<{ key: AiLeaseExtendedFieldKey; field: NonNullable<(typeof fields)[AiLeaseExtendedFieldKey]> }>;
  }, [selected?.extraction?.fields]);

  const pageCount = selected?.extraction?.document_meta.page_count ?? 1;

  return (
    <div className="flex flex-col gap-6">
      <ol className="grid gap-2 sm:grid-cols-4">
        {STEPS.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={cn(
                'w-full rounded-xl border px-3 py-2 text-start text-sm',
                step === row.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground',
              )}
              onClick={() => setStep(row.id)}
            >
              <span className="font-semibold">{row.id}.</span> {row.label}
            </button>
          </li>
        ))}
      </ol>

      <Card className="border-border/80 bg-card/80">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{demo ? 'העלאת מסמכים לדוגמה' : 'העלאת חוזים'}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {demo
                ? 'במצב הדגמה מוצגים מסמכי דוגמה בלבד. אין עדכון של חוזים אמיתיים.'
                : 'העלו PDF, Word או סריקה. המערכת קוראת את המסמך במחשב, מציעה שיוך לשוכר וליחידה, ושומרת את הקובץ המקורי באחסון פרטי.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!hasQueued || processing} onClick={() => void startProcessing()}>
              {processing ? <Loader2 className="ms-1 h-4 w-4 animate-spin" /> : <Play className="ms-1 h-4 w-4" />}
              המשך לקריאת המסמך
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={clearQueue}>
              <RefreshCw className="ms-1 h-4 w-4" />
              ניקוי רשימה
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {demo ? (
            <div className="mb-4 space-y-2">
              <p className="text-sm font-medium text-foreground">טעינת מסמכי דוגמה</p>
              <div className="flex flex-wrap gap-2">
                {listSyntheticFixtureIds().map((fixtureId) => (
                  <Button
                    key={fixtureId}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => loadFixturesByName([{ fixtureId, documentKind: 'pdf' }])}
                  >
                    {syntheticFixtureLabelHe(fixtureId)}
                  </Button>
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
                  טען את כל הדוגמאות
                </Button>
              </div>
            </div>
          ) : null}
          <label
            className="flex min-h-[140px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 p-6 text-center transition hover:bg-primary/10"
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(e.dataTransfer.files);
            }}
          >
            <FileUp className="mb-2 h-8 w-8 text-primary" />
            <span className="font-medium text-foreground">גררו לכאן או בחרו קבצים</span>
            <span className="mt-1 text-xs text-muted-foreground">PDF, Word, טקסט או תמונת סריקה — עד 20MB</span>
            <input
              type="file"
              className="hidden"
              multiple
              accept=".json,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/json,application/pdf"
              onChange={(e) => {
                addFiles(e.target.files ?? []);
                e.target.value = '';
              }}
            />
          </label>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(240px,300px)_1fr]">
        <Card className="h-fit border-border/80">
          <CardHeader>
            <CardTitle className="text-base">חוזים שהועלו ({items.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">עדיין לא הועלו חוזים.</p>
            ) : (
              items.map((item) => (
                <QueueRow key={item.id} item={item} active={item.id === selectedId} onSelect={() => setSelectedId(item.id)} />
              ))
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          {!selected ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">בחרו חוזה מהרשימה לאחר ההעלאה.</CardContent>
            </Card>
          ) : selected.status !== 'ready' ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                {selected.status === 'duplicate_blocked'
                  ? 'הקובץ כבר הועלה. בחרו את העותק המקורי.'
                  : selected.errorMessage || 'לחצו על המשך כדי לקרוא את המסמך.'}
              </CardContent>
            </Card>
          ) : (
            <>
              {selected.storageMessageHe ? (
                <Card className={selected.storageStatus === 'failed' ? 'border-destructive/40' : 'border-success/40'}>
                  <CardContent className="py-3 text-sm">{selected.storageMessageHe}</CardContent>
                </Card>
              ) : null}

              {selected.match?.duplicateDetection.possibleDuplicateTenantIds.length ? (
                <Card className="border-warning/50 bg-warning/5">
                  <CardContent className="flex items-start gap-3 py-4">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
                    <div className="text-sm">
                      <p className="font-semibold text-warning">נמצאו שוכרים דומים — יש לבחור ידנית</p>
                      <p className="text-muted-foreground">אין שיוך אוטומטי כדי למנוע כפילות או שיוך שגוי.</p>
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              {selected.status === 'ready' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">זיהוי שוכר, נכס ויחידה</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {selected.match?.reasonHe || 'בחרו שוכר, נכס ויחידה. אין שיוך אוטומטי כשיש כמה אפשרויות דומות.'}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <PartySummary extraction={selected.extraction} />
                    <MatchPanel
                      catalog={catalog}
                      match={effectiveMatch}
                      draft={matchDraft}
                      createTenantProposed={selected.match?.createTenantProposed}
                      createUnitProposed={selected.match?.createUnitProposed}
                      onChange={setMatchDraft}
                      onSave={saveMatchOverrides}
                    />
                  </CardContent>
                </Card>
              )}

              {step >= 3 ? (
                <div className="grid gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">המסמך המקורי</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <LeasePdfViewer
                        file={selectedFile}
                        page={highlightPage}
                        pageCount={pageCount}
                        fallbackText={selected.documentText}
                        onPageChange={setHighlightPage}
                      />
                      <button
                        type="button"
                        className="mt-3 text-sm text-primary underline"
                        onClick={() => setShowRawText((v) => !v)}
                      >
                        {showRawText ? 'הסתרת אזור מתקדם' : 'אזור מתקדם: טקסט שחולץ'}
                      </button>
                      {showRawText ? (
                        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/20 p-3 text-xs">
                          {selected.documentText}
                        </pre>
                      ) : null}
                    </CardContent>
                  </Card>
                  <div className="flex flex-col gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">פרטי השוכר, הנכס ותנאי השכירות</CardTitle>
                      </CardHeader>
                      <CardContent className="grid gap-4">
                        {(
                          [
                            ['start_date', 'תאריך תחילה'],
                            ['end_date', 'תאריך סיום'],
                            ['signature_date', 'תאריך חתימה'],
                            ['monthly_rent', 'שכ״ד'],
                            ['deposit', 'פיקדון'],
                            ['vat_rate', 'שיעור מע״מ'],
                            ['management_fee', 'דמי ניהול'],
                            ['guarantee_amount', 'ערבות'],
                            ['arnona', 'ארנונה'],
                            ['rent_per_sqm', 'מחיר למ״ר'],
                            ['property_address', 'כתובת הנכס'],
                            ['unit_number', 'מספר יחידה'],
                            ['floor', 'קומה'],
                            ['net_area_sqm', 'שטח נטו'],
                            ['gross_area_sqm', 'שטח ברוטו'],
                            ['lease_purpose', 'מטרת השכירות'],
                            ['payment_terms', 'מועדי תשלום'],
                            ['landlord_name', 'משכיר'],
                            ['signatory_name', 'מורשה חתימה'],
                            ['guarantor_name', 'ערב'],
                            ['notice_period_days', 'הודעה מוקדמת'],
                            ['renewal_options', 'אופציית הארכה'],
                          ] as Array<[keyof AiLeaseExtractionFields, string]>
                        ).map(([key, label]) => {
                          const field = selected.extraction?.fields[key];
                          const current =
                            field && typeof field === 'object' && 'value' in field
                              ? key === 'vat_rate' && typeof field.value === 'number'
                                ? `${Math.round(field.value * 100)}%`
                                : String(field.value ?? '')
                              : '';
                          return (
                            <label key={key} className="flex flex-col gap-1 text-sm">
                              <span className="text-muted-foreground">
                                {label}
                                {field && 'source_page' in field ? ` · עמ׳ ${field.source_page}` : ''}
                                {field && 'confidence' in field ? ` · ${confidenceLabelHe(field.confidence)}` : ''}
                              </span>
                              {field && 'source_snippet' in field && field.source_snippet ? (
                                <button
                                  type="button"
                                  className="text-start text-xs text-primary underline"
                                  onClick={() => setHighlightPage(field.source_page)}
                                >
                                  מקור: ״{field.source_snippet}״
                                </button>
                              ) : (
                                <span className="text-xs text-muted-foreground">לא זוהה במסמך</span>
                              )}
                              <div className="flex gap-2">
                                <input
                                  className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-base text-foreground"
                                  value={correctionDraft[key] ?? current}
                                  onChange={(e) => setCorrectionDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                                />
                                <Button type="button" size="sm" variant="outline" onClick={() => saveCorrection(key)}>
                                  תיקון
                                </Button>
                              </div>
                            </label>
                          );
                        })}
                      </CardContent>
                    </Card>

                    {selected.reconcile ? (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-base">התאמה לחוזה קיים</CardTitle>
                          <p className="text-sm text-muted-foreground">ממתין לבדיקה: {pendingCount} שדות</p>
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
                    ) : null}

                    {extendedRows.length > 0 ? (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-base">תנאים נוספים בחוזה</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-3">
                          {extendedRows.map(({ key, field }) => (
                            <ExtendedFieldRow
                              key={key}
                              label={AI_LEASE_EXTENDED_FIELD_LABELS[key]}
                              value={field.value}
                              sourcePage={field.source_page}
                              snippet={field.source_snippet}
                              decision={extendedDecisions[key] ?? 'pending'}
                              onDecision={(d) => setExtendedDecisions((p) => ({ ...p, [key]: d }))}
                              onShowSource={setHighlightPage}
                            />
                          ))}
                        </CardContent>
                      </Card>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {step === 4 ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">בדיקה ואישור</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      אלה הפעולות שיאושרו בסביבה מבודדת בלבד. אין יצירה או עדכון של רשומות אמיתיות בשלב זה.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <ul className="list-disc space-y-1 pe-5">
                      <li>שוכר: {effectiveMatch?.tenant_label ?? (effectiveMatch?.create_tenant ? 'יצירת שוכר חדש מהפרטים שחולצו' : 'לא נבחר')}</li>
                      <li>נכס: {effectiveMatch?.property_label ?? 'לא נבחר'}</li>
                      <li>יחידה: {effectiveMatch?.unit_label ?? (effectiveMatch?.create_unit ? 'הכנת יחידה חדשה' : 'לא נבחרה')}</li>
                      <li>חוזה: {effectiveMatch?.lease_label ?? 'חוזה חדש לאחר אישור'}</li>
                      <li>קובץ מקורי: {selected.storageStatus === 'saved' ? 'נשמר באחסון פרטי' : selected.storageMessageHe}</li>
                    </ul>
                    <VersionMetaPanel meta={selected.versionMeta} items={items} />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={previewApply} disabled={!canPreviewApplyToLease(selected.match?.refs.lease_id ?? null)}>
                        תצוגת השינויים
                      </Button>
                      <Button type="button" onClick={applyIsolated}>
                        שמירת חוזה בסביבה מבודדת
                      </Button>
                      <Button type="button" variant="outline" onClick={restoreIsolated} disabled={!isolated || isolated.versions.length < 2}>
                        שחזור גרסה
                      </Button>
                    </div>
                    {isolated ? (
                      <p className="text-muted-foreground">
                        גרסאות שמורות: {isolated.versions.length}. שכ״ד מבודד {isolated.current.monthly_rent ?? '—'}.
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

              <div className="flex justify-start">
                <Button
                  type="button"
                  onClick={() => setStep((cur) => Math.min(4, cur + 1))}
                  disabled={selected.status !== 'ready' || step >= 4}
                >
                  המשך
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PartySummary({ extraction }: { extraction?: AiLeaseQueueItem['extraction'] }) {
  if (!extraction) return null;
  const hint = extraction.tenant_hint;
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">פרטי השוכר</dt>
        <dd>{hint.display_name}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">חברה / ח.פ. / ת.ז.</dt>
        <dd>
          {[hint.company_name, hint.company_number, hint.id_number || hint.fake_id_number].filter(Boolean).join(' · ') ||
            'לא זוהה'}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">טלפון ודוא״ל</dt>
        <dd>{[hint.phone || hint.fake_phone, hint.email].filter(Boolean).join(' · ') || 'לא זוהה'}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">משכיר / מורשה חתימה / ערב</dt>
        <dd>
          {[
            extraction.fields.landlord_name?.value,
            extraction.fields.signatory_name?.value,
            extraction.fields.guarantor_name?.value,
          ]
            .filter(Boolean)
            .join(' · ') || 'לא זוהה'}
        </dd>
      </div>
    </dl>
  );
}

function queueItemLabelHe(fileName: string): string {
  const fixtureId = resolveSyntheticFixtureId(fileName);
  return fixtureId ? syntheticFixtureLabelHe(fixtureId) : fileName;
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
        <span className="truncate font-medium">{queueItemLabelHe(item.uploadFileName)}</span>
        <Badge variant={variant}>{queueStatusLabelHe(item.status)}</Badge>
      </div>
      {item.errorMessage ? <p className="mt-1 text-xs text-destructive">{item.errorMessage}</p> : null}
    </button>
  );
}

function MatchPanel({
  catalog,
  match,
  draft,
  createTenantProposed,
  createUnitProposed,
  onChange,
  onSave,
}: {
  catalog: AiLeaseMatchCatalog | null;
  match: AiLeaseMatchRefs | null;
  draft: Partial<AiLeaseMatchRefs>;
  createTenantProposed?: boolean;
  createUnitProposed?: boolean;
  onChange: (d: Partial<AiLeaseMatchRefs>) => void;
  onSave: () => void;
}) {
  if (!match) return null;
  const fieldClass = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
  const properties = catalog?.properties ?? [];
  const units = (catalog?.units ?? []).filter((u) => !((draft.property_id ?? match.property_id) || '') || u.property_id === (draft.property_id ?? match.property_id));
  const tenants = catalog?.tenants ?? [];
  const leases = catalog?.leases ?? [];

  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">נכס</span>
        <select
          className={fieldClass}
          value={draft.property_id ?? match.property_id ?? ''}
          onChange={(e) => onChange({ ...draft, property_id: e.target.value || null })}
        >
          <option value="">בחרו נכס</option>
          {properties.map((p) => (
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
          onChange={(e) => onChange({ ...draft, unit_id: e.target.value || null, create_unit: false })}
        >
          <option value="">בחרו יחידה קיימת</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
      {createUnitProposed ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(draft.create_unit)}
            onChange={(e) => onChange({ ...draft, create_unit: e.target.checked, unit_id: e.target.checked ? null : draft.unit_id })}
          />
          לא נמצאה יחידה תואמת — להכין יצירת יחידה חדשה
        </label>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">שוכר</span>
        <select
          className={fieldClass}
          value={draft.tenant_id ?? match.tenant_id ?? ''}
          onChange={(e) => onChange({ ...draft, tenant_id: e.target.value || null, create_tenant: false })}
        >
          <option value="">בחרו שוכר קיים</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name}
            </option>
          ))}
        </select>
      </label>
      {createTenantProposed ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(draft.create_tenant)}
            onChange={(e) =>
              onChange({ ...draft, create_tenant: e.target.checked, tenant_id: e.target.checked ? null : draft.tenant_id })
            }
          />
          לא נמצא שוכר תואם — להכין יצירת שוכר חדש מהפרטים שחולצו
        </label>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">חוזה קיים</span>
        <select
          className={fieldClass}
          value={draft.lease_id ?? match.lease_id ?? ''}
          onChange={(e) => onChange({ ...draft, lease_id: e.target.value || null })}
        >
          <option value="">חוזה חדש / ללא התאמה</option>
          {leases.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <Button type="button" className="self-start" onClick={onSave}>
        המשך לבדיקת הנתונים
      </Button>
    </div>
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
  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        {item.source_page ? (
          <button type="button" className="text-xs text-primary underline" onClick={() => onShowSource(item.source_page!)}>
            מקור עמ׳ {item.source_page}
          </button>
        ) : null}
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
      {item.applyBlocked ? <p className="mt-2 text-xs text-warning">השדה נשמר כהיסטוריה ולא יעודכן אוטומטית.</p> : null}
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
      ) : null}
    </div>
  );
}

function VersionMetaPanel({ meta, items }: { meta: AiLeaseDocumentVersionMeta; items: AiLeaseQueueItem[] }) {
  const parent = meta.parent_queue_item_id ? items.find((i) => i.id === meta.parent_queue_item_id) : null;
  return (
    <div className="rounded-xl border border-border bg-muted/15 p-3 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <GitBranch className="h-4 w-4 text-primary" />
        גרסה ונספחים
      </div>
      <p className="mt-2 text-muted-foreground">
        {versionRoleLabelHe(meta.document_role)} · גרסה {meta.revision} · {queueItemLabelHe(meta.label)}
      </p>
      {parent ? <p className="text-muted-foreground">נספח לחוזה: {parent.uploadFileName}</p> : null}
    </div>
  );
}

function ExtendedFieldRow({
  label,
  value,
  sourcePage,
  snippet,
  decision,
  onDecision,
  onShowSource,
}: {
  label: string;
  value: unknown;
  sourcePage: number;
  snippet?: string;
  decision: AiLeaseFieldDecisionState;
  onDecision: (d: AiLeaseFieldDecisionState) => void;
  onShowSource: (page: number) => void;
}) {
  return (
    <div className="rounded-xl border border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <button type="button" className="text-xs text-primary underline" onClick={() => onShowSource(sourcePage)}>
          עמ׳ {sourcePage}
        </button>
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
          אישור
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
