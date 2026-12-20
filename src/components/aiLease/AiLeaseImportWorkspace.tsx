import {
  AlertTriangle,
  Check,
  FileUp,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { SearchableSelect } from '../ui/SearchableSelect';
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
  versionRoleLabelHe,
  type AiLeaseDocumentVersionMeta,
  type AiLeaseExtendedFieldKey,
  type AiLeaseFieldDecisionState,
  type AiLeaseMatchRefs,
  type AiLeaseReconcileDecisions,
} from '../../lib/aiLease';
import { humanExtractErrorHe, type AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { useAiLeaseImportQueue } from '../../hooks/useAiLeaseImportQueue';
import { formatAiLeaseDisplayValue } from './formatAiLeaseValues';
import { cn } from '../../lib/utils';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import { correctExtractedField, correctTenantHint, type TenantHintKey } from '../../lib/aiLease/correctExtractedField';
import {
  applyIsolatedLeaseDiffs,
  loadIsolatedApplyRecord,
  restoreIsolatedLeaseVersion,
  type IsolatedApplyRecord,
} from '../../lib/aiLease/isolatedApplyStore';
import type { AiLeaseExtractionFields } from '../../lib/aiLease/types';
import { loadAiLeaseMatchCatalog, suggestMatchFromCatalog, type AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import { uploadAiLeaseSessionJson } from '../../lib/aiLease/aiLeaseStorageUpload';
import { ImportDraftActions } from './ImportDraftActions';
import { applyIsolatedBusinessActions } from '../../lib/aiLease/isolatedBusinessApply';
import {
  buildIsolatedLeasePayload,
  buildIsolatedTenantCard,
  compareTenantContacts,
} from '../../lib/aiLease/isolatedTenantLease';
import { LeaseImportApprovalSummary } from './LeaseImportApprovalSummary';
import { LeasePdfFullscreenModal } from './LeasePdfFullscreenModal';
import { LeasePdfViewer } from './LeasePdfViewer';
import { inferTenantEntityKind, tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { confidenceLabelHe } from '../../lib/aiLease/confidence';
import { reparseLeaseQueueItemFields } from '../../lib/aiLease/documentIntelligence';
import {
  assessExtractionQuality,
  extractionGroupLabelHe,
} from '../../lib/aiLease/extractionQuality';
import {
  classifyLeaseDocumentText,
  leaseDocumentClassificationLabelHe,
  type LeaseDocumentClassification,
} from '../../lib/aiLease/classifyLeaseDocument';
import { annexStatusLabelHe, compareAnnexToLease } from '../../lib/aiLease/annexCompare';
import { canActivateFutureTerms } from '../../lib/aiLease/leaseEffectiveDating';
import { canEnterImportStep, reconcileLeaseImportItem } from '../../lib/aiLease/leaseImportState';
import { resolveCatalogLeaseSnapshot } from '../../lib/aiLease/resolveCatalogLeaseSnapshot';
import { buildCommercialRentBreakdown } from '../../lib/aiLease/commercialRentBreakdown';
import { RentChangeCalculator } from '../broker/RentChangeCalculator';
import { businessTodayYmd } from '../../lib/datetimeIl';
const STEPS = [
  { id: 1, label: 'העלאת מסמך' },
  { id: 2, label: 'סריקה וזיהוי שוכר ונכס' },
  { id: 3, label: 'בדיקת הנתונים והשוואה' },
  { id: 4, label: 'אישור ושמירה' },
] as const;

type Props = {
  userId?: string | null;
  onApplyPreview?: (message: string) => void;
  mode?: 'single' | 'bulk';
};

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes < 0) return 'גודל לא ידוע';
  if (bytes < 1024) return `${bytes} בתים`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ק״ב`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} מ״ב`;
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function AiLeaseImportWorkspace({ userId, onApplyPreview, mode = 'single' }: Props) {
  const {
    items,
    selected,
    selectedFile,
    selectedId,
    setSelectedId,
    addFiles,
    loadFixturesByName,
    runProcessing,
    cancelProcessing,
    retryItem,
    retryStorageSave,
    updateItem,
    draftPending,
    acceptDraft,
    beginFreshImport,
    resumeItem,
    duplicateConflict,
    resolveDuplicate,
    reattachFile,
    removeDraft,
    fileAvailability,
  } = useAiLeaseImportQueue(userId);

  const [decisions, setDecisions] = useState<AiLeaseReconcileDecisions>({});
  const [extendedDecisions, setExtendedDecisions] = useState<
    Partial<Record<AiLeaseExtendedFieldKey, AiLeaseFieldDecisionState>>
  >({});
  const [highlightPage, setHighlightPage] = useState(1);
  const [matchDraft, setMatchDraft] = useState<Partial<AiLeaseMatchRefs>>({});
  const [processing, setProcessing] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState<Partial<Record<keyof AiLeaseExtractionFields, string>>>({});
  const [tenantHintDraft, setTenantHintDraft] = useState<Partial<Record<TenantHintKey, string>>>({});
  const [rawTextDraft, setRawTextDraft] = useState('');
  const [isolated, setIsolated] = useState<IsolatedApplyRecord | null>(null);
  const [catalog, setCatalog] = useState<AiLeaseMatchCatalog | null>(null);
  const [step, setStep] = useState(1);
  const [rawQuery, setRawQuery] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [rawPage, setRawPage] = useState(1);
  const [showMissingFields, setShowMissingFields] = useState(false);
  const [reviewNeedsAttentionOnly, setReviewNeedsAttentionOnly] = useState(true);
  const [approvedContacts, setApprovedContacts] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const autoStartedRef = useRef<string | null>(null);
  const [searchParams] = useSearchParams();
  const annexLeaseId = searchParams.get('annexFor');
  const contextPropertyId = searchParams.get('property');
  const contextUnitId = searchParams.get('unit');
  const contextTenantId = searchParams.get('tenant');
  const [pdfFullscreen, setPdfFullscreen] = useState(false);
  const [classificationOverride, setClassificationOverride] = useState<LeaseDocumentClassification | null>(null);
  const [stepBlockHe, setStepBlockHe] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'new' | 'delete' | 'replace' | null>(null);
  const [deleteDraftId, setDeleteDraftId] = useState<string | null>(null);
  const [reattachDraftId, setReattachDraftId] = useState<string | null>(null);
  const reattachInputRef = useRef<HTMLInputElement | null>(null);
  const draftReattachInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selected) setStep(1);
  }, [selected]);

  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [step]);

  useEffect(() => {
    void loadAiLeaseMatchCatalog()
      .then(setCatalog)
      .catch(() => setCatalog({ properties: [], units: [], tenants: [], leases: [] }));
  }, []);

  useEffect(() => {
    if (!catalog || selected?.matchOverrides) return;
    const patch: Partial<AiLeaseMatchRefs> = {};
    if (contextPropertyId && catalog.properties.some((p) => p.id === contextPropertyId)) {
      patch.property_id = contextPropertyId;
      patch.property_label = catalog.properties.find((p) => p.id === contextPropertyId)?.title;
    }
    if (contextTenantId && catalog.tenants.some((t) => t.id === contextTenantId)) {
      const tenant = catalog.tenants.find((t) => t.id === contextTenantId)!;
      patch.tenant_id = tenant.id;
      patch.tenant_label = tenant.full_name;
      if (!patch.property_id && tenant.property_id) {
        patch.property_id = tenant.property_id;
        patch.property_label = catalog.properties.find((p) => p.id === tenant.property_id)?.title;
      }
    }
    if (contextUnitId && catalog.units.some((u) => u.id === contextUnitId)) {
      const unit = catalog.units.find((u) => u.id === contextUnitId)!;
      patch.unit_id = unit.id;
      patch.unit_label = unit.label;
      if (!patch.property_id) {
        patch.property_id = unit.property_id;
        patch.property_label = catalog.properties.find((p) => p.id === unit.property_id)?.title;
      }
    }
    if (Object.keys(patch).length > 0) {
      setMatchDraft((prev) => ({ ...patch, ...prev }));
    }
  }, [catalog, contextPropertyId, contextTenantId, contextUnitId, selected?.matchOverrides]);

  useEffect(() => {
    setDecisions({});
    setExtendedDecisions({});
    setMatchDraft(selected?.matchOverrides ?? {});
    setHighlightPage(1);
    setCorrectionDraft({});
    const leaseId = selected?.match?.refs.lease_id;
    setIsolated(leaseId && userId ? loadIsolatedApplyRecord(userId, leaseId) : null);
  }, [selectedId, selected?.matchOverrides, selected?.match?.refs.lease_id, selected?.status, userId]);

  useEffect(() => {
    if (!selected) return;
    const reconciled = reconcileLeaseImportItem(selected, {
      fileAvailable: fileAvailability[selected.id] === true || Boolean(selectedFile),
      wizardStep: selected.wizardStep,
    });
    setStep(reconciled.resumeStep);
    setStepBlockHe(null);
    setTenantHintDraft({});
    setRawTextDraft('');
    // Resume only when the selected draft identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const startNewImport = useCallback(() => {
    cancelProcessing();
    setProcessing(false);
    beginFreshImport();
    setStep(1);
    setShowRawText(false);
    setRawPage(1);
    setHighlightPage(1);
    setMatchDraft({});
    setDecisions({});
    setExtendedDecisions({});
    setCorrectionDraft({});
    setTenantHintDraft({});
    setRawTextDraft('');
    autoStartedRef.current = null;
    setStepBlockHe(null);
    setConfirmAction(null);
  }, [beginFreshImport, cancelProcessing]);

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
    } finally {
      setProcessing(false);
    }
  }, [runProcessing]);

  const continueManually = useCallback(() => {
    if (!selected) return;
    cancelProcessing();
    const { extraction } = reparseLeaseQueueItemFields({
      fileName: selected.uploadFileName,
      text: selected.documentText ?? '',
      pageCount: selected.pageCount ?? selected.extraction?.document_meta.page_count ?? 1,
      storageStatus: selected.storageStatus,
      queueStatus: 'ready',
    });
    const match = catalog ? suggestMatchFromCatalog(extraction, catalog, { preferLeaseId: annexLeaseId }) : selected.match;
    updateItem(selected.id, {
      status: 'ready',
      extraction,
      match,
      documentText: selected.documentText ?? '',
      progress: 100,
      progressPercent: 100,
      errorMessage: undefined,
      stalled: false,
      stageHe: 'המשך ידני — יש לבדוק ולמלא רק פרטים שמופיעים במסמך',
    });
    updateItem(selected.id, { wizardStep: 2 });
    setShowMissingFields(true);
    setStepBlockHe(null);
    setStep(2);
  }, [annexLeaseId, cancelProcessing, catalog, selected, updateItem]);

  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [processing]);

  useEffect(() => {
    if (!selected) return;
    const reconciled = reconcileLeaseImportItem(selected, {
      fileAvailable: fileAvailability[selected.id] === true || Boolean(selectedFile),
      wizardStep: step,
    });
    if (step > reconciled.maxStep) setStep(reconciled.resumeStep);
    if (selected.wizardStep !== step) updateItem(selected.id, { wizardStep: step as 1 | 2 | 3 | 4 });
  }, [fileAvailability, selected, selectedFile, step, updateItem]);

  useEffect(() => {
    if (mode !== 'single') return;
    if (!selected || selected.status !== 'queued') return;
    if (selected.stageHe === 'הקריאה בוטלה' || selected.stageHe === 'הסריקה נעצרה') return;
    if (processing) return;
    const retrying = selected.stageHe === 'מוכן לסריקה חוזרת' || selected.stageHe === 'מוכן לסריקה משופרת';
    if (autoStartedRef.current === selected.id && !retrying) return;
    autoStartedRef.current = selected.id;
    void startProcessing();
  }, [mode, processing, selected, startProcessing]);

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

  const catalogExistingLease = useMemo(() => {
    const fromCatalog = resolveCatalogLeaseSnapshot(catalog, effectiveMatch?.lease_id);
    if (fromCatalog) return fromCatalog;
    return selected?.match?.existingLease ?? null;
  }, [catalog, effectiveMatch?.lease_id, selected?.match?.existingLease]);

  const mergedItems = useMemo(() => {
    if (!selected?.reconcile) return [];
    return mergeReconcileDecisions(selected.reconcile.items, decisions);
  }, [selected?.reconcile, decisions]);

  const pendingCount = selected?.reconcile ? countPendingDecisions(selected.reconcile.items, decisions) : 0;

  const saveMatchOverrides = useCallback(() => {
    if (!selected) return;
    updateItem(selected.id, { matchOverrides: matchDraft, reviewReached: true, wizardStep: 3 });
    void persistSession({ ...selected, matchOverrides: matchDraft });
    setStepBlockHe(null);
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
      `תצוגה מקדימה בלבד — החוזים במערכת לא השתנו.\nחוזה ${preview.id}: התחלה ${preview.start_date ?? '—'}, סוף ${preview.end_date ?? '—'}, דמי שכירות ${preview.monthly_rent ?? '—'}`,
    );
  }, [applyGateMessage, decisions, onApplyPreview, selected]);

  const applyIsolated = useCallback(() => {
    if (!userId) return;
    const actions = [];
    if (effectiveMatch?.create_tenant && selected?.extraction) {
      actions.push({
        kind: 'tenant' as const,
        label: selected.extraction.tenant_hint.display_name,
        payload: { ...buildIsolatedTenantCard(selected.extraction), history: [] },
      });
    } else if (effectiveMatch?.tenant_id && selected?.extraction && catalog) {
      const existing = catalog.tenants.find((row) => row.id === effectiveMatch.tenant_id);
      if (existing) {
        actions.push({
          kind: 'tenant' as const,
          label: existing.full_name,
          payload: {
            tenant_id: existing.id,
            proposedUpdates: compareTenantContacts(existing, selected.extraction).filter((row) => row.status === 'proposed'),
            approvedFields: approvedContacts,
            autoOverwrite: false,
            source: 'lease-import',
          },
        });
      }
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
        payload: buildIsolatedLeasePayload(
          selected.extraction,
          effectiveMatch?.tenant_label,
          effectiveMatch?.unit_label,
        ),
      });
    }
    if (actions.length > 0) applyIsolatedBusinessActions({ userId, actions });
    onApplyPreview?.(
      'האישור נשמר בסביבה מבודדת. 29 החוזים הקיימים לא השתנו, ולא נוצרו רשומות עסקיות אמיתיות.',
    );
  }, [approvedContacts, catalog, decisions, effectiveMatch, onApplyPreview, selected, userId]);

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

  const saveTenantHint = useCallback(
    (key: TenantHintKey) => {
      if (!selected?.extraction) return;
      const raw = tenantHintDraft[key];
      if (raw == null) return;
      const extraction = correctTenantHint(selected.extraction, key, raw);
      updateItem(selected.id, { extraction });
      void persistSession({ ...selected, extraction });
    },
    [persistSession, selected, tenantHintDraft, updateItem],
  );

  const saveRawText = useCallback(
    (text: string) => {
      if (!selected) return;
      const pageCount =
        selected.pageCount ?? selected.extraction?.document_meta.page_count ?? Math.max(1, text.split('--- עמוד').length - 1);
      const { extraction, quality } = reparseLeaseQueueItemFields({
        fileName: selected.uploadFileName,
        text,
        pageCount,
        storageStatus: selected.storageStatus,
        queueStatus: selected.status,
      });
      const match = catalog
        ? suggestMatchFromCatalog(extraction, catalog, { preferLeaseId: annexLeaseId })
        : selected.match;
      const reconcile =
        match?.existingLease != null ? reconcileDiff(match.existingLease, extraction) : selected.reconcile;
      const patch: Partial<AiLeaseQueueItem> = {
        documentText: text,
        extraction,
        match,
        reconcile,
        pageCount,
        progress: 100,
        progressPercent: 100,
        errorMessage: undefined,
        stalled: false,
        stageHe:
          quality.status === 'success' || quality.status === 'partial'
            ? 'נתונים עודכנו מהטקסט — יש לבדוק לפני שמירה'
            : 'הטקסט עודכן — יש להשלים פרטים חסרים',
      };
      updateItem(selected.id, patch);
      void persistSession({ ...selected, ...patch });
    },
    [annexLeaseId, catalog, persistSession, selected, updateItem],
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
        if (field.value == null || field.value === '') return null;
        return { key, field };
      })
      .filter(Boolean) as Array<{ key: AiLeaseExtendedFieldKey; field: NonNullable<(typeof fields)[AiLeaseExtendedFieldKey]> }>;
  }, [selected?.extraction?.fields]);

  const pageCount = selected?.extraction?.document_meta.page_count ?? selected?.pageCount ?? 1;

  const qualityReport = useMemo(() => {
    if (!selected) return null;
    return assessExtractionQuality({
      extraction: selected.extraction,
      pageCount: selected.pageCount ?? pageCount,
      queueStatus: selected.status,
      stageHe: selected.stageHe,
      storageStatus: selected.storageStatus,
      errorMessage: selected.errorMessage,
      documentText: selected.documentText,
    });
  }, [pageCount, selected]);

  const documentClassificationHe = useMemo(() => {
    if (!selected) return null;
    const kind =
      classificationOverride ?? classifyLeaseDocumentText(selected.documentText ?? '', selected.uploadFileName);
    return leaseDocumentClassificationLabelHe(kind);
  }, [classificationOverride, selected]);

  useEffect(() => {
    setClassificationOverride(null);
  }, [selected?.id]);

  useEffect(() => {
    if (!annexLeaseId || !catalog || !selected?.extraction) return;
    if (selected.match?.refs.lease_id === annexLeaseId) return;
    const match = suggestMatchFromCatalog(selected.extraction, catalog, { preferLeaseId: annexLeaseId });
    updateItem(selected.id, {
      match,
      reconcile: match.existingLease ? reconcileDiff(match.existingLease, selected.extraction) : undefined,
    });
  }, [annexLeaseId, catalog, selected?.extraction, selected?.id, selected?.match?.refs.lease_id, updateItem]);
  const importReconcile = useMemo(
    () =>
      reconcileLeaseImportItem(selected, {
        fileAvailable: selected ? fileAvailability[selected.id] === true || Boolean(selectedFile) : true,
        wizardStep: step,
      }),
    [fileAvailability, selected, selectedFile, step],
  );

  const goToStep = useCallback(
    (target: number) => {
      const gate = canEnterImportStep(target, importReconcile);
      if (!gate.ok) {
        setStepBlockHe(gate.reasonHe);
        return;
      }
      setStepBlockHe(null);
      if (selected && target >= 3) updateItem(selected.id, { reviewReached: true, wizardStep: target as 1 | 2 | 3 | 4 });
      setStep(target);
    },
    [importReconcile, selected, updateItem],
  );

  const elapsedMs = selected?.startedAt ? now - selected.startedAt : 0;
  const stalled =
    selected?.status === 'processing' &&
    Boolean(selected.lastProgressAt && now - selected.lastProgressAt > 40_000);
  const isScanning = Boolean(selected?.status === 'processing' || processing);

  return (
    <div className="flex flex-col gap-5">
      <ol className="grid gap-2 sm:grid-cols-4">
        {STEPS.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={cn(
                'w-full rounded-xl border px-3 py-2 text-start text-sm',
                step === row.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground',
              )}
              onClick={() => goToStep(row.id)}
            >
              <span className="font-semibold">{row.id}.</span> {row.label}
            </button>
          </li>
        ))}
      </ol>

      {annexLeaseId ? (
        <p className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          העלאת נספח לחוזה קיים. התנאים השמורים לא ישתנו בלי אישור ומועד תחולה.
        </p>
      ) : null}

      {mode === 'bulk' ? (
        <p className="text-sm text-muted-foreground">
          ייבוא מרוכז.{' '}
          <a className="text-primary underline" href="/broker/lease-import">
            חזרה לייבוא חוזה אחד
          </a>
        </p>
      ) : null}

      {draftPending ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">יש טיוטת ייבוא שלא הושלמה</CardTitle>
            <p className="text-sm text-muted-foreground">
              אפשר להמשיך מהמקום שבו עצרתם, או להתחיל ייבוא חדש. הטיוטה הקודמת לא תימחק בלי בחירה מפורשת.
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                acceptDraft();
                const current = items.find((row) => row.id === selectedId) ?? items[0];
                if (current) resumeItem(current.id);
              }}
            >
              המשך טיפול
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirmAction('new')}>
              התחלת ייבוא חדש
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {!selected && !draftPending && items.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">טיוטות קודמות</CardTitle>
            <p className="text-sm text-muted-foreground">הטיוטות נשמרו בנפרד. אפשר להמשיך אחת מהן או להעלות מסמך חדש.</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {items.map((item) => {
              const reconciled = reconcileLeaseImportItem(item, {
                fileAvailable: fileAvailability[item.id] === true,
                wizardStep: item.wizardStep,
              });
              return (
                <div key={item.id} className="rounded-xl border border-border px-3 py-3 text-sm">
                  <p className="font-medium">{item.uploadFileName}</p>
                  <p className="text-muted-foreground">
                    {reconciled.labelHe}
                    {reconciled.secondaryHe ? ` · ${reconciled.secondaryHe}` : ''}
                  </p>
                  {reconciled.recoveryHe ? <p className="mt-1 text-xs text-muted-foreground">{reconciled.recoveryHe}</p> : null}
                  <div className="mt-2">
                    <ImportDraftActions
                      item={item}
                      onResume={() => resumeItem(item.id)}
                      onRescan={() => {
                        resumeItem(item.id);
                        retryItem(item.id);
                      }}
                      onRetrySave={
                        item.storageStatus === 'failed' ? () => void retryStorageSave(item.id) : undefined
                      }
                      onViewText={
                        item.documentText
                          ? () => {
                              resumeItem(item.id);
                              setShowRawText(true);
                            }
                          : undefined
                      }
                      onReattach={() => {
                        setReattachDraftId(item.id);
                        draftReattachInputRef.current?.click();
                      }}
                      onDelete={() => {
                        setDeleteDraftId(item.id);
                        setConfirmAction('delete');
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {!selected && items.length > 0 ? (
        <input
          ref={draftReattachInputRef}
          type="file"
          className="hidden"
          accept=".json,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/json,application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && reattachDraftId) {
              void reattachFile(reattachDraftId, file);
              resumeItem(reattachDraftId);
            }
            setReattachDraftId(null);
            e.target.value = '';
          }}
        />
      ) : null}

      {duplicateConflict ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">נמצא מסמך שכבר קיים בטיוטות</CardTitle>
            <p className="text-sm text-muted-foreground">
              הזיהוי מבוסס על תוכן הקובץ. אפשר להמשיך מהטיוטה הקיימת, לסרוק מחדש, לנסות לשמור שוב או להחליף את הטיוטה לאחר אישור.
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void resolveDuplicate('continue')}>
              המשך מהטיוטה הקיימת
            </Button>
            <Button type="button" variant="outline" onClick={() => void resolveDuplicate('rescan')}>
              סריקה מחדש של המסמך
            </Button>
            <Button type="button" variant="outline" onClick={() => void resolveDuplicate('retry_save')}>
              ניסיון חוזר לשמירה
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirmAction('replace')}>
              החלפת טיוטת הייבוא
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {confirmAction ? (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="text-base">אישור פעולה</CardTitle>
            <p className="text-sm text-muted-foreground">
              {confirmAction === 'delete'
                ? 'מחיקת הטיוטה תסיר רק את טיוטת הייבוא המקומית. חוזה עסקי או מסמך שכבר מקושר לחוזה לא יימחקו.'
                : confirmAction === 'replace'
                  ? 'החלפת הטיוטה תמחק את טיוטת הייבוא הקודמת ותתחיל עבודה על הקובץ שהועלה עכשיו.'
                  : 'התחלת ייבוא חדש תשאיר את הטיוטות הקודמות שמורות, אלא אם תמחקו אותן במפורש.'}
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => {
                if (confirmAction === 'delete' && deleteDraftId) removeDraft(deleteDraftId);
                if (confirmAction === 'replace') void resolveDuplicate('replace');
                if (confirmAction === 'new') startNewImport();
                setConfirmAction(null);
                setDeleteDraftId(null);
              }}
            >
              אישור
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirmAction(null)}>
              ביטול
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {stepBlockHe ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm">{stepBlockHe}</p>
      ) : null}

      {!selected && !draftPending ? (
        <div
          className="flex min-h-[180px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-6 text-center"
          onDragOver={(e) => {
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            const files = mode === 'single' ? Array.from(e.dataTransfer.files).slice(0, 1) : e.dataTransfer.files;
            addFiles(files);
          }}
        >
          <FileUp className="mb-2 h-8 w-8 text-primary" />
          <span className="font-medium text-foreground">{mode === 'single' ? 'העלו חוזה אחד' : 'גררו לכאן או בחרו קבצים'}</span>
          <span className="mt-1 text-xs text-muted-foreground">PDF, Word, טקסט או תמונת סריקה — עד 20MB</span>
          <label className="mt-3">
            <input
              type="file"
              className="hidden"
              multiple={mode === 'bulk'}
              accept=".json,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/json,application/pdf"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                addFiles(mode === 'single' ? files.slice(0, 1) : files);
                e.target.value = '';
              }}
            />
            <span className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
              בחירת קובץ
            </span>
          </label>
          {demo && mode === 'bulk' ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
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
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'bulk' && items.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <QueueRow key={item.id} item={item} active={item.id === selectedId} onSelect={() => setSelectedId(item.id)} />
          ))}
        </div>
      ) : null}

      {selected ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="font-medium text-foreground">{selected.uploadFileName}</p>
              <p className="text-sm text-muted-foreground">
                {formatFileSize(selected.fileSize)} · {selected.pageCount ? `${selected.pageCount} עמודים` : 'סופר עמודים…'}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              {importReconcile.labelHe}
              {importReconcile.secondaryHe ? ` · ${importReconcile.secondaryHe}` : ''}
            </p>
            {selected.storageStatus === 'saved' && selected.storageMessageHe && step < 3 && !isScanning ? (
              <p className="text-sm text-success">{selected.storageMessageHe}</p>
            ) : null}
            {selected.storageStatus === 'failed' && !isScanning && step < 2 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => void retryStorageSave(selected.id)}>
                נסה לשמור שוב
              </Button>
            ) : null}
            {importReconcile.fileMissing ? (
              <div className="w-full rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                <p>{importReconcile.recoveryHe}</p>
                <input
                  ref={reattachInputRef}
                  type="file"
                  className="hidden"
                  accept=".json,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/json,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void reattachFile(selected.id, file);
                    e.target.value = '';
                  }}
                />
                <Button type="button" size="sm" className="mt-2" onClick={() => reattachInputRef.current?.click()}>
                  צירוף הקובץ המקורי מחדש
                </Button>
              </div>
            ) : null}
          </div>
          {step < 3 && isScanning ? (
            <LeasePdfViewer
              compact
              file={selectedFile}
              page={highlightPage}
              pageCount={pageCount}
              fallbackText={selected.documentText}
              onPageChange={setHighlightPage}
              onOpenFullscreen={() => setPdfFullscreen(true)}
            />
          ) : null}
          {selected.status === 'ready' && step === 2 && importReconcile.canReview ? (
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="font-medium">{selected.uploadFileName}</p>
              <p className="text-sm text-muted-foreground">סריקת המסמך הסתיימה. אפשר להמשיך לבחירת שוכר ונכס.</p>
              <button
                type="button"
                className="mt-3 text-sm text-primary underline"
                onClick={() => setShowRawText((v) => !v)}
              >
                {showRawText ? 'הסתרת הטקסט שזוהה במסמך' : 'הצגת הטקסט שזוהה במסמך'}
              </button>
              {showRawText ? (
                <RawTextPanel
                  documentText={selected.documentText}
                  page={rawPage}
                  query={rawQuery}
                  onPageChange={(page) => {
                    setRawPage(page);
                    setHighlightPage(page);
                  }}
                  onQueryChange={setRawQuery}
                  onRetryPage={() => {
                    cancelProcessing();
                    autoStartedRef.current = null;
                    retryItem(selected.id, { enhanced: true });
                  }}
                  draft={rawTextDraft}
                  onDraftChange={setRawTextDraft}
                  onSaveText={saveRawText}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {selected && !importReconcile.canReview && !isScanning ? (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="text-base">{importReconcile.labelHe}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {importReconcile.recoveryHe ||
                'אין עדיין נתונים תקינים לבדיקה. אפשר לסרוק, לנסות שוב או להמשיך ידנית.'}
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                cancelProcessing();
                autoStartedRef.current = null;
                retryItem(selected.id, { enhanced: true });
              }}
            >
              סריקה משופרת
            </Button>
            {selected.documentText ? (
              <Button type="button" variant="outline" onClick={() => setShowRawText(true)}>
                צפייה בטקסט שזוהה
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={continueManually}>
              המשך ידני
            </Button>
          </CardContent>
          {showRawText ? (
            <CardContent>
              <RawTextPanel
                documentText={selected.documentText}
                page={rawPage}
                query={rawQuery}
                onPageChange={(page) => {
                  setRawPage(page);
                  setHighlightPage(page);
                }}
                onQueryChange={setRawQuery}
                onRetryPage={() => {
                  cancelProcessing();
                  autoStartedRef.current = null;
                  retryItem(selected.id, { enhanced: true });
                }}
                draft={rawTextDraft}
                onDraftChange={setRawTextDraft}
                onSaveText={saveRawText}
              />
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      {selected && selected.status !== 'ready' ? (
        <div className="space-y-3">
          {selected.status === 'processing' ? (
            <div className="sticky top-2 z-10 space-y-2 rounded-2xl border border-border bg-card p-4 shadow-sm" role="status">
              <p className="text-sm font-medium text-foreground">{selected.uploadFileName}</p>
              <p className="text-sm font-medium text-foreground">{selected.stageHe || 'מכין את המסמך לסריקה'}</p>
              <p className="text-sm text-muted-foreground">
                {selected.pageCount ? `${selected.pageCount} עמודים` : 'סופר עמודים'}
                {selected.currentPage && selected.pageCount
                  ? ` · עמוד ${selected.currentPage} מתוך ${selected.pageCount}`
                  : ''}
                {' · '}
                זמן שחלף {formatElapsed(elapsedMs)}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                {selected.progressPercent != null ? (
                  <div className="h-full bg-primary transition-all" style={{ width: `${selected.progressPercent}%` }} />
                ) : (
                  <div className="h-full w-2/5 animate-pulse rounded-full bg-primary/70" />
                )}
              </div>
              {selected.progressPercent != null ? (
                <p className="text-xs text-muted-foreground">{selected.progressPercent}%</p>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={cancelProcessing}>
                עצירת סריקה
              </Button>
            </div>
          ) : null}
          {(selected.status === 'error' || stalled) && importReconcile.canReview ? (
            <div className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {stalled
                ? 'הקריאה נמשכת יותר מהצפוי. הקובץ נשמר. אפשר לבטל, לנסות שוב או להמשיך ידנית.'
                : humanExtractErrorHe(selected.errorMessage ?? '')}
            </div>
          ) : null}
          {selected.status === 'queued' && (selected.stageHe === 'הקריאה בוטלה' || selected.stageHe === 'הסריקה נעצרה') ? (
            <div className="rounded-xl bg-warning/10 px-4 py-3 text-sm text-foreground">
              הסריקה נעצרה. הקובץ נשמר. אפשר לנסות שוב או להמשיך ידנית.
            </div>
          ) : null}
          {selected.status === 'duplicate_blocked' ? (
            <p className="text-sm text-muted-foreground">נמצאה טיוטה קיימת לאותו מסמך. בחרו להמשיך ממנה או לסרוק מחדש.</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-4">
          {!selected ? null : !importReconcile.canReview && step >= 3 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">לא ניתן להמשיך בשלב זה</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {importReconcile.recoveryHe ||
                    'אין עדיין נתונים תקינים לבדיקה. חזרו לסריקה, נסו סריקה משופרת או המשיכו ידנית.'}
                </p>
              </CardHeader>
            </Card>
          ) : !importReconcile.canReview ? null : (
            <>
              {selected.storageMessageHe ? (
                <Card className={selected.storageStatus === 'failed' ? 'border-destructive/40' : 'border-success/40'}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>{selected.storageMessageHe}</span>
                    {selected.storageStatus === 'failed' ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => void retryStorageSave(selected.id)}>
                        נסה לשמור שוב
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

              {qualityReport && selected.status === 'ready' ? (
                <Card className="border-border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">סיכום איכות קריאה</CardTitle>
                    <p className="text-sm font-medium text-foreground">{qualityReport.titleHe}</p>
                    <p className="text-sm text-muted-foreground">{qualityReport.messageHe}</p>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm text-muted-foreground">
                    <p>
                      עמודים שנקראו: {qualityReport.pagesRead || '—'}
                      {documentClassificationHe ? ` · סוג מסמך: ${documentClassificationHe}` : ''}
                    </p>
                    <label className="block text-sm">
                      תיקון סיווג המסמך
                      <select
                        className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
                        value={
                          classificationOverride ??
                          classifyLeaseDocumentText(selected.documentText ?? '', selected.uploadFileName)
                        }
                        onChange={(event) =>
                          setClassificationOverride(event.target.value as LeaseDocumentClassification)
                        }
                      >
                        {(
                          [
                            'new_lease',
                            'extension_addendum',
                            'price_addendum',
                            'term_addendum',
                            'payment_addendum',
                            'guarantee_addendum',
                            'area_addendum',
                            'unit_addendum',
                            'early_termination',
                            'cancellation',
                            'other_attachment',
                          ] as LeaseDocumentClassification[]
                        ).map((kind) => (
                          <option key={kind} value={kind}>
                            {leaseDocumentClassificationLabelHe(kind)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {qualityReport.detectedGroups.length > 0 ? (
                      <p>זוהו: {qualityReport.detectedGroups.map(extractionGroupLabelHe).join(' · ')}</p>
                    ) : null}
                    {qualityReport.missingGroups.length > 0 ? (
                      <p>חסרות: {qualityReport.missingGroups.map(extractionGroupLabelHe).join(' · ')}</p>
                    ) : null}
                    <p>
                      מצב שמירת המסמך:{' '}
                      {selected.storageStatus === 'saved'
                        ? 'נשמר באחסון הפרטי'
                        : selected.storageStatus === 'failed'
                          ? 'שמירת המסמך נכשלה'
                          : selected.storageStatus === 'local_only'
                            ? 'נשמר במכשיר בלבד'
                            : 'טרם נשמר'}
                    </p>
                    {qualityReport.failureLayer === 'parser' ? (
                      <p>הטקסט נקרא, והחסר הוא בחילוץ פרטי ההסכם.</p>
                    ) : null}
                    {qualityReport.failureLayer === 'ocr' ? (
                      <p>הקריאה עצמה חלשה או לא הושלמה.</p>
                    ) : null}
                    {qualityReport.status !== 'success' && !importReconcile.canReview ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            cancelProcessing();
                            autoStartedRef.current = null;
                            retryItem(selected.id, { enhanced: true });
                          }}
                        >
                          סריקה משופרת
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setShowRawText(true)}>
                          הצגת הטקסט שזוהה
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={continueManually}>
                          המשך ידני
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

              {qualityReport && selected.status !== 'ready' && selected.status !== 'duplicate_blocked' ? (
                <Card className="border-warning/40 bg-warning/5">
                  <CardContent className="py-3 text-sm">
                    <p className="font-medium text-foreground">{qualityReport.titleHe}</p>
                    <p className="text-muted-foreground">{qualityReport.messageHe}</p>
                  </CardContent>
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

              {selected.status === 'ready' && step === 2 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">זיהוי שוכר, נכס ויחידה</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {selected.match?.reasonHe || 'בחרו שוכר, נכס ויחידה. אין שיוך אוטומטי כשיש כמה אפשרויות דומות.'}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <PartySummary extraction={selected.extraction} />
                    <ExtractedTermsSummary extraction={selected.extraction} />
                    <CommercialRentBreakdown extraction={selected.extraction} />
                    <MatchPanel
                      catalog={catalog}
                      match={effectiveMatch}
                      draft={matchDraft}
                      createTenantProposed={selected.match?.createTenantProposed}
                      createUnitProposed={selected.match?.createUnitProposed}
                      tenantCandidates={selected.match?.tenantCandidates}
                      onChange={setMatchDraft}
                    />
                  </CardContent>
                </Card>
              )}

              {step >= 3 ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="lg:sticky lg:top-4 lg:self-start">
                    <CardHeader>
                      <CardTitle className="text-base">המסמך המקורי</CardTitle>
                      {selected.extraction?.document_meta.upload_filename_date_hint ? (
                        <p className="text-xs text-muted-foreground">
                          תאריך בשם הקובץ (לא אומת מגוף החוזה):{' '}
                          {selected.extraction.document_meta.upload_filename_date_hint}
                        </p>
                      ) : null}
                    </CardHeader>
                    <CardContent>
                      <LeasePdfViewer
                        compact
                        file={selectedFile}
                        page={highlightPage}
                        pageCount={pageCount}
                        fallbackText={selected.documentText}
                        onPageChange={setHighlightPage}
                        onOpenFullscreen={() => setPdfFullscreen(true)}
                      />
                      <button
                        type="button"
                        className="mt-3 text-sm text-primary underline"
                        onClick={() => setShowRawText((v) => !v)}
                      >
                        {showRawText ? 'הסתרת הטקסט שזוהה במסמך' : 'הצגת הטקסט שזוהה במסמך'}
                      </button>
                      {showRawText ? (
                        <RawTextPanel
                          documentText={selected.documentText}
                          page={rawPage}
                          query={rawQuery}
                          onPageChange={(page) => {
                            setRawPage(page);
                            setHighlightPage(page);
                          }}
                          onQueryChange={setRawQuery}
                          onRetryPage={() => {
                            cancelProcessing();
                            autoStartedRef.current = null;
                            retryItem(selected.id, { enhanced: true });
                          }}
                          draft={rawTextDraft}
                          onDraftChange={setRawTextDraft}
                          onSaveText={saveRawText}
                        />
                      ) : null}
                    </CardContent>
                  </Card>
                  <div className="flex flex-col gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">שיוך לשוכר, נכס ויחידה במערכת</CardTitle>
                        <p className="text-sm text-muted-foreground">
                          {selected.match?.reasonHe || 'בחרו רשומות קיימות כדי למלא פרטים מורשים מהמערכת.'}
                        </p>
                      </CardHeader>
                      <CardContent>
                        <MatchPanel
                          catalog={catalog}
                          match={effectiveMatch}
                          draft={matchDraft}
                          createTenantProposed={selected.match?.createTenantProposed}
                          createUnitProposed={selected.match?.createUnitProposed}
                          tenantCandidates={selected.match?.tenantCandidates}
                          onChange={setMatchDraft}
                        />
                        {effectiveMatch?.tenant_id && catalog ? (
                          <SystemLinkedRecordSummary catalog={catalog} refs={effectiveMatch} />
                        ) : null}
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">בדיקת נתונים</CardTitle>
                        <p className="text-sm text-muted-foreground">
                          מוצגים שדות שזוהו או ששונים מהמערכת. שדות זהים וריקים מוסתרים כברירת מחדל.
                        </p>
                        <div className="flex flex-wrap gap-3 text-sm">
                          <button
                            type="button"
                            className="text-primary underline"
                            onClick={() => setReviewNeedsAttentionOnly((v) => !v)}
                          >
                            {reviewNeedsAttentionOnly
                              ? 'הצגת כל השדות שזוהו'
                              : 'הצגת שדות שדורשים בדיקה בלבד'}
                          </button>
                          <button
                            type="button"
                            className="text-primary underline"
                            onClick={() => setShowMissingFields((v) => !v)}
                          >
                            {showMissingFields ? 'הסתרת שדות זהים וריקים' : 'הצגת שדות זהים וריקים'}
                          </button>
                        </div>
                      </CardHeader>
                      <CardContent className="grid gap-3">
                        {selected.extraction ? (
                          <div className="rounded-xl border border-border p-3">
                            <p className="font-medium">פרטי שוכר שזוהו</p>
                            <PartySummary extraction={selected.extraction} />
                            {selected.extraction
                              ? tenantCompanyNumberWarning(selected.extraction.tenant_hint) ? (
                                  <p className="mt-2 text-sm text-warning">
                                    {tenantCompanyNumberWarning(selected.extraction.tenant_hint)}
                                  </p>
                                ) : null
                              : null}
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              {(
                                (() => {
                                  const kind = selected.extraction
                                    ? inferTenantEntityKind(selected.extraction.tenant_hint)
                                    : 'unknown';
                                  const base: Array<[TenantHintKey, string]> = [
                                    ['display_name', kind === 'company' ? 'שם החברה (שוכר)' : 'שם השוכר'],
                                    ['contact_name', 'איש קשר'],
                                    ['phone', 'טלפון'],
                                    ['extra_phone', 'טלפון נוסף'],
                                    ['email', 'דוא״ל'],
                                    ['address', 'כתובת למשלוח הודעות'],
                                    ['business_address', 'כתובת עסקית'],
                                    ['signatory_name', 'מורשה חתימה (שוכר)'],
                                    ['signatory_id_number', 'ת.ז. מורשה חתימה'],
                                  ];
                                  if (kind === 'company') {
                                    return [
                                      base[0]!,
                                      ['company_number', 'מספר ח.פ.'],
                                      ...base.slice(1),
                                    ] as Array<[TenantHintKey, string]>;
                                  }
                                  return [['display_name', 'שם השוכר'], ['id_number', 'תעודת זהות'], ...base.slice(1)] as Array<
                                    [TenantHintKey, string]
                                  >;
                                })()
                              ).map(([key, label]) => (
                                <label key={key} className="flex flex-col gap-1 text-sm">
                                  <span className="text-muted-foreground">{label}</span>
                                  <div className="flex gap-2">
                                    <input
                                      className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3"
                                      value={tenantHintDraft[key] ?? selected.extraction?.tenant_hint[key] ?? ''}
                                      onChange={(e) => setTenantHintDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                                    />
                                    <Button type="button" size="sm" variant="outline" onClick={() => saveTenantHint(key)}>
                                      תיקון
                                    </Button>
                                  </div>
                                </label>
                              ))}
                            </div>
                          </div>
                        ) : null}
                        {(
                          [
                            {
                              title: 'פרטי המשכיר ומורשי חתימה',
                              keys: [
                                ['landlord_name', 'משכיר'],
                                ['guarantor_name', 'ערב'],
                                ['landlord_company_number', 'ח.פ. משכיר'],
                                ['landlord_phone', 'טלפון משכיר'],
                                ['landlord_email', 'דוא״ל משכיר'],
                                ['landlord_address', 'כתובת משכיר'],
                                ['landlord_contact_name', 'איש קשר משכיר'],
                                ['landlord_signatory_name', 'מורשה חתימה משכיר'],
                              ],
                            },
                            {
                              title: 'נכס ויחידה',
                              keys: [
                                ['property_address', 'כתובת הנכס'],
                                ['property_city', 'עיר'],
                                ['building_name', 'בניין'],
                                ['unit_number', 'מספר יחידה'],
                                ['floor', 'קומה'],
                                ['net_area_sqm', 'שטח נטו'],
                                ['gross_area_sqm', 'שטח ברוטו'],
                                ['shared_area_sqm', 'שטחים משותפים'],
                                ['rent_area_sqm', 'שטח לחישוב שכירות'],
                                ['lease_purpose', 'מטרת השכירות'],
                                ['parking_notes', 'חניות'],
                                ['storage_notes', 'מחסן'],
                              ],
                            },
                            {
                              title: 'תקופות ואופציות',
                              keys: [
                                ['start_date', 'תאריך תחילה'],
                                ['end_date', 'תאריך סיום'],
                                ['signature_date', 'תאריך חתימה'],
                                ['handover_date', 'מועד מסירה'],
                                ['notice_period_days', 'הודעה מוקדמת'],
                                ['renewal_options', 'אופציית הארכה'],
                                ['option_conditions', 'תנאי מימוש אופציה'],
                                ['option_notice_deadline', 'מועד אחרון למימוש אופציה'],
                                ['renewal_deadline', 'מועד אחרון לחידוש'],
                                ['annex_effective_date', 'תחולת נספח'],
                                ['lease_duration', 'משך התקופה'],
                              ],
                            },
                            {
                              title: 'כספים ותשלומים',
                              keys: [
                                ['monthly_rent', 'דמי שכירות חודשיים'],
                                ['annual_rent', 'דמי שכירות שנתיים'],
                                ['rent_schedule', 'מדרגות מחיר'],
                                ['vat_display', 'מע״מ (ניסוח מהמסמך)'],
                                ['include_vat', 'חיוב במע״מ (כן/לא)'],
                                ['deposit', 'פיקדון'],
                                ['vat_rate', 'שיעור מע״מ'],
                                ['management_fee', 'דמי ניהול'],
                                ['arnona', 'ארנונה'],
                                ['rent_per_sqm', 'מחיר למ״ר'],
                                ['payment_terms', 'מועדי תשלום'],
                                ['payment_day', 'יום תשלום בחודש'],
                                ['payment_frequency', 'תדירות תשלום'],
                                ['grace_period', 'תקופת גרייס'],
                                ['late_interest', 'ריבית פיגורים'],
                                ['utilities_notes', 'חשמל, מים והוצאות'],
                                ['index_base', 'מדד בסיס'],
                                ['discounts', 'הנחות'],
                                ['special_payment_dates', 'מועדי תשלום מיוחדים'],
                              ],
                            },
                            {
                              title: 'ערבויות וביטוח',
                              keys: [
                                ['guarantee_amount', 'ערבות'],
                                ['guarantee_expiry', 'תוקף ערבות'],
                                ['promissory_note', 'שטר חוב'],
                                ['insurance_notes', 'ביטוח'],
                                ['insurance_expiry', 'תוקף ביטוח'],
                                ['personal_guarantee', 'ערבות אישית'],
                                ['guarantee_terms', 'תנאי חידוש ושחרור ערבות'],
                                ['insurance_certificate_deadline', 'מועד המצאת אישורי ביטוח'],
                              ],
                            },
                            {
                              title: 'תנאים מיוחדים',
                              keys: [
                                ['special_terms', 'תנאים מיוחדים'],
                                ['maintenance_terms', 'תחזוקה ותיקונים'],
                                ['early_exit_terms', 'יציאה מוקדמת'],
                                ['party_liability', 'אחריות הצדדים'],
                                ['evacuation_terms', 'תנאי פינוי'],
                                ['usage_restrictions', 'מגבלות שימוש'],
                                ['tracking_obligations', 'התחייבויות למעקב'],
                              ],
                            },
                            {
                              title: 'מסמכים ונספחים',
                              keys: [['addenda_notes', 'נספחים']],
                            },
                          ] as Array<{ title: string; keys: Array<[keyof AiLeaseExtractionFields, string]> }>
                        ).map((group) => {
                          const visible = group.keys.filter(([key]) => {
                            const field = selected.extraction?.fields[key];
                            const value = field && typeof field === 'object' && 'value' in field ? field.value : null;
                            const existing =
                              key === 'start_date'
                                ? selected.match?.existingLease?.start_date
                                : key === 'end_date'
                                  ? selected.match?.existingLease?.end_date
                                  : key === 'monthly_rent'
                                    ? selected.match?.existingLease?.monthly_rent
                                    : key === 'deposit'
                                      ? selected.match?.existingLease?.deposit
                                      : undefined;
                            const identical = existing != null && value != null && String(existing) === String(value);
                            const fieldObj =
                              field && typeof field === 'object' && 'confidence' in field
                                ? (field as { confidence?: number })
                                : null;
                            const lowConfidence = fieldObj?.confidence != null && fieldObj.confidence < 0.62;
                            const needsAttention = !identical && existing != null && value != null;
                            if (showMissingFields) return true;
                            if (reviewNeedsAttentionOnly) {
                              if (value == null || value === '') return lowConfidence;
                              return needsAttention || lowConfidence;
                            }
                            if (identical) return false;
                            return value != null && value !== '';
                          });
                          if (visible.length === 0) return null;
                          return (
                            <details key={group.title} open className="rounded-xl border border-border p-3">
                              <summary className="cursor-pointer font-medium">{group.title}</summary>
                              <div className="mt-3 grid gap-3">
                                {visible.map(([key, label]) => {
                                  const field = selected.extraction?.fields[key];
                                  const current =
                                    field && typeof field === 'object' && 'value' in field
                                      ? key === 'vat_rate' && typeof field.value === 'number'
                                        ? `${Math.round(field.value * 100)}%`
                                        : String(field.value ?? '')
                                      : '';
                                  const existing =
                                    key === 'start_date'
                                      ? selected.match?.existingLease?.start_date
                                      : key === 'end_date'
                                        ? selected.match?.existingLease?.end_date
                                        : key === 'monthly_rent'
                                          ? selected.match?.existingLease?.monthly_rent
                                          : key === 'deposit'
                                            ? selected.match?.existingLease?.deposit
                                            : undefined;
                                  return (
                                    <label
                                      key={key}
                                      className={`flex flex-col gap-1 rounded-lg p-2 text-sm ${
                                        existing != null && current && String(existing) !== current
                                          ? 'border border-warning/50 bg-warning/5'
                                          : ''
                                      }`}
                                    >
                                      <span className="text-muted-foreground">
                                        {label}
                                        {field && 'source_page' in field ? ` · עמ׳ ${field.source_page}` : ''}
                                        {field && 'confidence' in field ? ` · ${confidenceLabelHe(field.confidence)}` : ''}
                                      </span>
                                      {existing != null ? (
                                        <span className="text-xs">
                                          ערך קיים במערכת: {String(existing)} · ערך שזוהה במסמך: {current || 'לא זוהה'}
                                          {String(existing) !== current && current
                                            ? ` · ערך מוצע לעדכון: ${current}`
                                            : String(existing) === current
                                              ? ' · ללא שינוי'
                                              : ''}
                                        </span>
                                      ) : (
                                        <span className="text-xs text-muted-foreground">
                                          ערך שזוהה במסמך: {current || 'לא זוהה'}
                                          {current ? ` · ערך מוצע: ${current}` : ''}
                                        </span>
                                      )}
                                      <span className="text-xs text-muted-foreground">
                                        מקור הערך:{' '}
                                        {field && 'value_kind' in field && field.value_kind === 'corrected'
                                          ? 'הזנה ידנית'
                                          : field && 'value_kind' in field && field.value_kind === 'inferred'
                                            ? 'חישוב או ברירת מחדל'
                                            : current
                                              ? 'מסמך'
                                              : 'לא זוהה'}
                                      </span>
                                      {field && 'original_value' in field && field.original_value != null ? (
                                        <span className="text-xs text-muted-foreground">
                                          ערך מקורי: {String(field.original_value)} · ערך מאושר/מתוקן: {current || 'ריק'}
                                        </span>
                                      ) : null}
                                      {field && 'correction_history' in field && Array.isArray(field.correction_history) && field.correction_history.length > 0 ? (
                                        <span className="text-xs text-muted-foreground">
                                          היסטוריית תיקונים: {field.correction_history.length}
                                        </span>
                                      ) : null}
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
                              </div>
                            </details>
                          );
                        })}
                      </CardContent>
                    </Card>

                    {selected.extraction && catalogExistingLease ? (
                      <AnnexAndRentPanel
                        extraction={selected.extraction}
                        existing={catalogExistingLease}
                      />
                    ) : null}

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
                    <LeaseImportApprovalSummary
                      match={effectiveMatch}
                      extraction={selected.extraction ?? null}
                      catalog={catalog}
                      pendingFieldCount={pendingCount}
                      existingLease={catalogExistingLease}
                      storageLabel={
                        selected.storageStatus === 'saved'
                          ? 'נשמר באחסון פרטי'
                          : (selected.storageMessageHe ?? 'ממתין לשמירה')
                      }
                    />
                    {effectiveMatch?.tenant_id && selected.extraction && catalog ? (
                      <div className="space-y-2 rounded-xl border border-border p-3">
                        <p className="font-medium">עדכון פרטי קשר — אישור לפי שדה</p>
                        <p className="text-xs text-muted-foreground">אין דריסה אוטומטית של טלפון, דוא״ל או כתובת קיימים.</p>
                        {compareTenantContacts(
                          catalog.tenants.find((row) => row.id === effectiveMatch.tenant_id) ?? {
                            id: '',
                            property_id: '',
                            full_name: '',
                          },
                          selected.extraction,
                        )
                          .filter((row) => row.status === 'proposed')
                          .map((row) => (
                            <label key={row.field} className="flex items-start gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={approvedContacts.includes(row.field)}
                                onChange={(e) =>
                                  setApprovedContacts((cur) =>
                                    e.target.checked ? [...cur, row.field] : cur.filter((field) => field !== row.field),
                                  )
                                }
                              />
                              <span>
                                {row.field}: במערכת {row.existing ?? 'ריק'} · מהמסמך {row.extracted ?? 'ריק'}
                              </span>
                            </label>
                          ))}
                      </div>
                    ) : null}
                    <VersionMetaPanel meta={selected.versionMeta} items={items} />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={previewApply} disabled={!canPreviewApplyToLease(selected.match?.refs.lease_id ?? null)}>
                        תצוגת השינויים
                      </Button>
                      <Button type="button" onClick={applyIsolated} disabled={selected.storageStatus === 'failed'}>
                        שמירת חוזה בסביבה מבודדת
                      </Button>
                      {selected.storageStatus === 'failed' ? (
                        <p className="text-sm text-destructive">
                          לא ניתן לסמן ייבוא כהצלחה — שמירת המסמך המקורי נכשלה. אפשר להמשיך בטיוטה לאחר תיקון השמירה.
                        </p>
                      ) : null}
                      <Button type="button" variant="outline" onClick={restoreIsolated} disabled={!isolated || isolated.versions.length < 2}>
                        שחזור גרסה
                      </Button>
                    </div>
                    {isolated ? (
                      <p className="text-muted-foreground">
                        גרסאות שמורות: {isolated.versions.length}. דמי שכירות מבודדים {isolated.current.monthly_rent ?? '—'}.
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

            </>
          )}
      </div>

      {selected || processing ? (
        <div className="sticky bottom-0 z-10 -mx-1 border-t border-border bg-background/95 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/85">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {step > 1 ? (
                <Button type="button" variant="outline" onClick={() => goToStep(Math.max(1, step - 1))}>
                  חזרה
                </Button>
              ) : selected ? (
                <Button type="button" variant="outline" onClick={() => setConfirmAction('new')}>
                  חזרה
                </Button>
              ) : null}
              {processing && selected?.status !== 'processing' ? (
                <Button type="button" variant="outline" onClick={cancelProcessing}>
                  עצירת סריקה
                </Button>
              ) : null}
              {selected && !isScanning ? (
                <Button type="button" variant="outline" onClick={() => setConfirmAction('new')}>
                  <RefreshCw className="ms-1 h-4 w-4" />
                  התחלת ייבוא חדש
                </Button>
              ) : null}
            </div>
            {mode === 'bulk' && (!selected || selected.status !== 'ready') && !processing ? (
              <Button type="button" disabled={!hasQueued || processing} onClick={() => void startProcessing()}>
                {processing ? <Loader2 className="ms-1 h-4 w-4 animate-spin" /> : <Play className="ms-1 h-4 w-4" />}
                התחלת קריאת החוזים
              </Button>
            ) : null}
            {selected && importReconcile.canReview && step === 2 ? (
              <Button type="button" onClick={saveMatchOverrides}>
                המשך לבדיקת הנתונים
              </Button>
            ) : null}
            {selected && importReconcile.canReview && step === 3 ? (
              <Button type="button" onClick={() => goToStep(4)} disabled={pendingCount > 0}>
                המשך לאישור
              </Button>
            ) : null}
          </div>
          {stalled ? (
            <p className="mt-2 text-sm text-muted-foreground">הקריאה נמשכת יותר מהצפוי. אפשר לעצור ולנסות שוב.</p>
          ) : null}
        </div>
      ) : null}
      <LeasePdfFullscreenModal
        open={pdfFullscreen}
        onClose={() => setPdfFullscreen(false)}
        file={selectedFile}
        page={highlightPage}
        pageCount={pageCount}
        fallbackText={selected?.documentText}
        onPageChange={setHighlightPage}
      />
    </div>
  );
}

function extractedDisplay(value: unknown): string {
  if (value == null || value === '') return 'לא זוהה במסמך';
  return String(value);
}

function CommercialRentBreakdown({ extraction }: { extraction?: AiLeaseQueueItem['extraction'] }) {
  if (!extraction) return null;
  const rows = buildCommercialRentBreakdown(extraction);
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="font-medium">הרכב דמי שכירות (שקוף)</p>
      <p className="text-xs text-muted-foreground">מוצגים ערכים שחולצו או חושבו — לא סכום סופי ללא אימות במסמך.</p>
      <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd>
              {row.value}
              {row.source === 'inferred' ? (
                <span className="ms-1 text-xs text-warning">(מחושב)</span>
              ) : null}
              {row.source === 'missing' ? <span className="ms-1 text-xs text-muted-foreground">(נדרשת בדיקה)</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ExtractedTermsSummary({ extraction }: { extraction?: AiLeaseQueueItem['extraction'] }) {
  if (!extraction) return null;
  const vat = extraction.fields.vat_rate?.value;
  const rows: Array<[string, string]> = [
    ['תחילה', extractedDisplay(extraction.fields.start_date?.value)],
    ['סיום', extractedDisplay(extraction.fields.end_date?.value)],
    ['דמי שכירות', extractedDisplay(extraction.fields.monthly_rent?.value)],
    ['פיקדון', extractedDisplay(extraction.fields.deposit?.value)],
    ['מע״מ', vat == null ? 'לא זוהה במסמך' : `${Math.round(vat * 100)}%`],
    ['כתובת', extractedDisplay(extraction.fields.property_address?.value)],
    ['יחידה', extractedDisplay(extraction.fields.unit_number?.value)],
  ];
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PartySummary({ extraction }: { extraction?: AiLeaseQueueItem['extraction'] }) {
  if (!extraction) return null;
  const hint = extraction.tenant_hint;
  const kind = inferTenantEntityKind(hint);
  const hpWarning = tenantCompanyNumberWarning(hint);
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">שוכר</dt>
        <dd className="font-medium">{hint.display_name || 'לא זוהה במסמך'}</dd>
        <dd className="text-xs text-muted-foreground">{kind === 'company' ? 'חברה' : kind === 'individual' ? 'אדם פרטי' : 'סוג לא זוהה'}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{kind === 'company' ? 'מספר ח.פ.' : 'תעודת זהות'}</dt>
        <dd>
          {kind === 'company'
            ? hint.company_number || 'לא זוהה במסמך'
            : hint.id_number || hint.fake_id_number || 'לא זוהה במסמך'}
        </dd>
        {hpWarning ? <dd className="text-xs text-warning">{hpWarning}</dd> : null}
      </div>
      {kind === 'company' && hint.signatory_name ? (
        <div>
          <dt className="text-muted-foreground">מורשה חתימה (שוכר)</dt>
          <dd>
            {[hint.signatory_name, hint.signatory_id_number].filter(Boolean).join(' · ')}
          </dd>
        </div>
      ) : null}
      <div>
        <dt className="text-muted-foreground">קשר</dt>
        <dd>
          {[hint.phone || hint.fake_phone, hint.extra_phone, hint.email, hint.contact_name, hint.address]
            .filter(Boolean)
            .join(' · ') || 'לא זוהה במסמך'}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">משכיר</dt>
        <dd>{extractedDisplay(extraction.fields.landlord_name?.value)}</dd>
        <dd className="text-xs text-muted-foreground">
          ח.פ. {extractedDisplay(extraction.fields.landlord_company_number?.value)}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">מורשה חתימה / ערב (משכיר)</dt>
        <dd>
          {[extraction.fields.landlord_signatory_name?.value, extraction.fields.guarantor_name?.value]
            .filter(Boolean)
            .join(' · ') || 'לא זוהה במסמך'}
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
        <Badge variant={variant}>{reconcileLeaseImportItem(item).labelHe}</Badge>
      </div>
      {item.errorMessage ? (
        <p className="mt-1 text-xs text-destructive">{humanExtractErrorHe(item.errorMessage)}</p>
      ) : null}
    </button>
  );
}

function SystemLinkedRecordSummary({
  catalog,
  refs,
}: {
  catalog: AiLeaseMatchCatalog;
  refs: AiLeaseMatchRefs;
}) {
  const tenant = refs.tenant_id ? catalog.tenants.find((t) => t.id === refs.tenant_id) : null;
  const property = refs.property_id ? catalog.properties.find((p) => p.id === refs.property_id) : null;
  const unit = refs.unit_id ? catalog.units.find((u) => u.id === refs.unit_id) : null;
  const lease = refs.lease_id ? catalog.leases.find((l) => l.id === refs.lease_id) : null;
  if (!tenant && !property && !unit && !lease) return null;
  return (
    <div className="mt-4 rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
      <p className="font-medium text-foreground">פרטים מהמערכת (לא מהמסמך)</p>
      <ul className="mt-2 space-y-1 text-muted-foreground">
        {tenant ? (
          <li>
            שוכר: {tenant.full_name}
            {tenant.phone ? ` · ${tenant.phone}` : ''}
            {tenant.company_number ? ` · ח.פ. ${tenant.company_number}` : ''}
          </li>
        ) : null}
        {property ? (
          <li>
            נכס: {property.title}
            {property.address ? ` · ${property.address}` : ''}
          </li>
        ) : null}
        {unit ? <li>יחידה: {unit.label}</li> : null}
        {lease ? (
          <li>
            חוזה פעיל: {lease.label}
            {lease.start_date ? ` · מ-${lease.start_date}` : ''}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function MatchPanel({
  catalog,
  match,
  draft,
  createTenantProposed,
  createUnitProposed,
  tenantCandidates,
  onChange,
}: {
  catalog: AiLeaseMatchCatalog | null;
  match: AiLeaseMatchRefs | null;
  draft: Partial<AiLeaseMatchRefs>;
  createTenantProposed?: boolean;
  createUnitProposed?: boolean;
  tenantCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  onChange: (d: Partial<AiLeaseMatchRefs>) => void;
}) {
  if (!match) return null;
  const properties = catalog?.properties ?? [];
  const selectedPropertyId = draft.property_id ?? match.property_id;
  const units = (catalog?.units ?? []).filter((u) => !selectedPropertyId || u.property_id === selectedPropertyId);
  const tenants = catalog?.tenants ?? [];
  const leases = catalog?.leases ?? [];
  const selectedTenant = tenants.find((t) => t.id === (draft.tenant_id ?? match.tenant_id));
  const selectedUnit = units.find((u) => u.id === (draft.unit_id ?? match.unit_id));

  return (
    <div className="flex flex-col gap-3 text-sm">
      <SearchableSelect
        label="נכס"
        value={selectedPropertyId ?? null}
        options={properties.map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: [p.address, p.city].filter(Boolean).join(' · '),
          keywords: [p.address, p.city],
        }))}
        placeholder="חפשו נכס לפי שם או כתובת"
        onChange={(id) => onChange({ ...draft, property_id: id })}
      />
      <SearchableSelect
        label="יחידה"
        value={draft.unit_id ?? match.unit_id}
        options={units.map((u) => ({
          id: u.id,
          title: u.label,
          subtitle: [u.unit_number, u.floor != null ? `קומה ${u.floor}` : null, u.area_sqm != null ? `${u.area_sqm} מ״ר` : null]
            .filter(Boolean)
            .join(' · '),
          keywords: [u.unit_number],
        }))}
        placeholder="חפשו יחידה"
        createLabel={createUnitProposed ? 'יצירת יחידה חדשה' : undefined}
        onCreate={createUnitProposed ? () => onChange({ ...draft, create_unit: true, unit_id: null }) : undefined}
        onChange={(id) => onChange({ ...draft, unit_id: id, create_unit: false })}
      />
      {selectedUnit ? (
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="text-xs text-muted-foreground">יחידה שנבחרה במערכת</p>
          <p className="font-medium">{selectedUnit.label}</p>
        </div>
      ) : null}
      <SearchableSelect
        label="שוכר"
        value={draft.tenant_id ?? match.tenant_id}
        options={tenants.map((t) => ({
          id: t.id,
          title: t.full_name,
          subtitle: [t.company_name, t.company_number, t.phone, t.email].filter(Boolean).join(' · '),
          keywords: [t.company_name, t.company_number, t.phone, t.email, t.id_number],
        }))}
        placeholder="חפשו שוכר לפי שם, טלפון, ח.פ. או דוא״ל"
        createLabel={createTenantProposed ? 'יצירת שוכר חדש מהפרטים שחולצו' : undefined}
        onCreate={createTenantProposed ? () => onChange({ ...draft, create_tenant: true, tenant_id: null }) : undefined}
        onChange={(id) => onChange({ ...draft, tenant_id: id, create_tenant: false })}
      />
      {tenantCandidates && tenantCandidates.length > 0 ? (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-3">
          <p className="font-medium">מועמדים לבדיקה ואישור</p>
          <ul className="mt-2 space-y-2">
            {tenantCandidates.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="w-full rounded-lg border border-border px-3 py-2 text-start hover:bg-muted"
                  onClick={() => onChange({ ...draft, tenant_id: row.id, create_tenant: false })}
                >
                  <span className="font-medium">{row.label}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{row.reasonHe}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {selectedTenant ? (
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="text-xs text-muted-foreground">שוכר שנבחר במערכת</p>
          <p className="font-medium">{selectedTenant.full_name}</p>
          <p className="text-xs text-muted-foreground">
            {[selectedTenant.phone, selectedTenant.email, selectedTenant.company_number].filter(Boolean).join(' · ') ||
              'אין פרטי קשר שמורים'}
          </p>
        </div>
      ) : null}
      <SearchableSelect
        label="חוזה קיים"
        value={draft.lease_id ?? match.lease_id}
        options={leases.map((l) => ({
          id: l.id,
          title: l.label,
          subtitle: [l.start_date, l.end_date, l.monthly_rent != null ? `${l.monthly_rent} ₪` : null].filter(Boolean).join(' · '),
        }))}
        placeholder="חפשו חוזה קיים או השאירו ריק לחוזה חדש"
        onChange={(id) => onChange({ ...draft, lease_id: id })}
      />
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

function AnnexAndRentPanel({
  extraction,
  existing,
}: {
  extraction: NonNullable<AiLeaseQueueItem['extraction']>;
  existing: NonNullable<NonNullable<AiLeaseQueueItem['match']>['existingLease']>;
}) {
  const comparison = compareAnnexToLease(extraction, existing);
  const [effectiveFrom, setEffectiveFrom] = useState(extraction.fields.start_date?.value ?? '');
  const [humanApproved, setHumanApproved] = useState(false);
  const [retroAck, setRetroAck] = useState(false);
  const activation = canActivateFutureTerms({
    effectiveFrom,
    humanApproved,
    retroactiveAcknowledged: retroAck,
    today: businessTodayYmd(),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">השוואת נספח מול תנאים קיימים</CardTitle>
        <p className="text-sm text-muted-foreground">
          סעיף שאינו מוזכר בנספח נשאר ללא שינוי. שינוי עתידי לא מופעל לפני אישור ומועד תחולה.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th className="py-2 text-start font-medium">שדה</th>
                <th className="py-2 text-start font-medium">קודם</th>
                <th className="py-2 text-start font-medium">חדש</th>
                <th className="py-2 text-start font-medium">הפרש</th>
                <th className="py-2 text-start font-medium">מקור</th>
                <th className="py-2 text-start font-medium">מצב</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.field} className="border-t border-border">
                  <td className="py-2">{row.labelHe}</td>
                  <td className="py-2">{row.previous}</td>
                  <td className="py-2">{row.next}</td>
                  <td className="py-2">{row.deltaHe}</td>
                  <td className="py-2">{row.sourcePage ? `עמ׳ ${row.sourcePage}` : '—'}</td>
                  <td className="py-2">{annexStatusLabelHe(row.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            מועד תחולה
            <input
              className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              placeholder="YYYY-MM-DD"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={humanApproved} onChange={(e) => setHumanApproved(e.target.checked)} />
            אישור אנושי לשינוי
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={retroAck} onChange={(e) => setRetroAck(e.target.checked)} />
            אישרתי בדיקת השפעה למועד תחולה רטרואקטיבי, אם רלוונטי
          </label>
        </div>
        <p className={activation.ok ? 'text-sm text-success' : 'text-sm text-warning'}>{activation.reasonHe}</p>
        {existing.monthly_rent != null ? (
          <RentChangeCalculator
            previousRent={existing.monthly_rent}
            previousIncludesVat={existing.monthly_rent_includes_vat}
            monthsInTerm={12}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

function splitDocumentPages(text?: string): Array<{ page: number; text: string }> {
  if (!text?.trim()) return [];
  const blocks = text.split(/(?=--- עמוד \d+ ---)/).filter((block) => block.trim());
  if (blocks.length === 0) return [{ page: 1, text: text.trim() }];
  return blocks.map((block, idx) => {
    const match = block.match(/--- עמוד (\d+) ---/);
    return {
      page: match ? Number(match[1]) : idx + 1,
      text: block.replace(/--- עמוד \d+ ---\n?/, '').trim(),
    };
  });
}

function RawTextPanel({
  documentText,
  page,
  query,
  onPageChange,
  onQueryChange,
  onRetryPage,
  draft,
  onDraftChange,
  onSaveText,
}: {
  documentText?: string;
  page: number;
  query: string;
  onPageChange: (page: number) => void;
  onQueryChange: (value: string) => void;
  onRetryPage: () => void;
  draft?: string;
  onDraftChange?: (value: string) => void;
  onSaveText?: (value: string) => void;
}) {
  const pages = splitDocumentPages(documentText);
  const current = pages.find((row) => row.page === page) ?? pages[0];
  const visible = query.trim()
    ? pages
        .flatMap((row) =>
          row.text
            .split('\n')
            .filter((line) => line.includes(query.trim()))
            .map((line) => `עמוד ${row.page}: ${line}`),
        )
        .join('\n')
    : current?.text ?? '';
  const weak = !current?.text || current.text.replace(/\s+/g, '').length < 40;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-muted-foreground">
          עמוד
          <select
            className="ms-2 h-9 rounded-lg border border-border bg-background px-2 text-sm"
            value={current?.page ?? 1}
            onChange={(e) => onPageChange(Number(e.target.value))}
          >
            {(pages.length ? pages : [{ page: 1, text: '' }]).map((row) => (
              <option key={row.page} value={row.page}>
                {row.page}
              </option>
            ))}
          </select>
        </label>
        {weak ? <span className="text-xs text-warning">הקריאה בעמוד זה חלשה</span> : null}
        <Button type="button" size="sm" variant="outline" onClick={onRetryPage}>
          קריאה חוזרת של העמוד
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(visible);
          }}
        >
          העתקת הטקסט
        </Button>
      </div>
      <input
        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        placeholder="חיפוש בטקסט שזוהה"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />
      {query.trim() ? (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/20 p-3 text-xs">
          {visible || 'לא זוהה טקסט בעמוד זה.'}
        </pre>
      ) : (
        <textarea
          className="min-h-40 w-full rounded-lg border border-border bg-background p-3 text-xs"
          value={draft || visible}
          onChange={(e) => onDraftChange?.(e.target.value)}
          aria-label="טקסט שזוהה בעמוד"
        />
      )}
      {onSaveText && !query.trim() ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const pagesText = splitDocumentPages(documentText);
            const next = pagesText
              .map((row) =>
                row.page === (current?.page ?? 1)
                  ? `--- עמוד ${row.page} ---\n${draft || visible}`
                  : `--- עמוד ${row.page} ---\n${row.text}`,
              )
              .join('\n');
            onSaveText(next || draft || visible);
          }}
        >
          שמירת תיקון הטקסט
        </Button>
      ) : null}
    </div>
  );
}
