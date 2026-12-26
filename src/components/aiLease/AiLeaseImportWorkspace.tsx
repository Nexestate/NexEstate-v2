import { AlertTriangle, ArrowRight, FileUp, GitBranch, Loader2, Play, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { SearchableSelect } from '../ui/SearchableSelect';
import {
  AI_LEASE_RECONCILE_FIELD_LABELS,
  applyApprovedDiffs,
  applyBlockedReasonHe,
  canPreviewApplyToLease,
  reconcileDiff,
  listSyntheticFixtureIds,
  resolveSyntheticFixtureId,
  syntheticFixtureLabelHe,
  mergeReconcileDecisions,
  versionRoleLabelHe,
  type AiLeaseDocumentVersionMeta,
  type AiLeaseMatchRefs,
  type AiLeaseReconcileDecisions,
} from '../../lib/aiLease';
import { humanExtractErrorHe, type AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { presentScanPhase } from '../../lib/aiLease/leaseImportScanPhase';
import { storageFailureNoticeHe, storageUserLineHe } from '../../lib/aiLease/storageUserMessage';
import { useAiLeaseImportQueue } from '../../hooks/useAiLeaseImportQueue';
import { cn } from '../../lib/utils';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import type { TenantHintKey } from '../../lib/aiLease/correctExtractedField';
import {
  applyIsolatedLeaseDiffs,
  loadIsolatedApplyRecord,
  restoreIsolatedLeaseVersion,
  type IsolatedApplyRecord,
} from '../../lib/aiLease/isolatedApplyStore';
import type { AiLeaseExtractionFields } from '../../lib/aiLease/types';
import { loadAiLeaseMatchCatalog, suggestMatchFromCatalog, type AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import { resolveTenantDisplayName } from '../../lib/aiLease/entityNormalize';
import { measureLeaseTextSignals, textSuggestsParserGap } from '../../lib/aiLease/documentTextSignals';
import { uploadAiLeaseSessionJson } from '../../lib/aiLease/aiLeaseStorageUpload';
import {
  applyFieldReviewBatchToExtraction,
  applyUserFieldValueToExtraction,
  mergeFieldReviewState,
  restoreExtractedFieldFromOriginal,
} from '../../lib/aiLease/leaseImportDraftApply';
import { buildAiLeaseSessionPersistPayload } from '../../lib/aiLease/sessionPersistPayload';
import { fieldReviewAfterFieldEdit } from '../../lib/aiLease/leaseImportReviewInvalidation';
import {
  auditDecisionReviewKey,
  runLeaseImportAgreementAudit,
} from '../../lib/aiLease/leaseImportAgreementAudit';
import { validateLeaseImportBeforePersist } from '../../lib/aiLease/leaseImportPreSaveValidation';
import { LeaseImportBusinessSummary } from './LeaseImportBusinessSummary';
import { LeaseImportMatchDecisionCard } from './LeaseImportMatchDecisionCard';
import {
  extractLeaseContractTerms,
  leaseContractApprovedFields,
} from '../../lib/aiLease/leaseContractFields';
import { ImportDraftActions } from './ImportDraftActions';
import { applyIsolatedBusinessActions } from '../../lib/aiLease/isolatedBusinessApply';
import {
  applyIsolatedAtomicSave,
  hydrateIsolatedCatalogRecords,
  loadIsolatedAtomicState,
  saveIsolatedAtomicState,
} from '../../lib/aiLease/isolatedAtomicSave';
import { buildLeaseImportSaveGate, isolatedSaveConflictHe } from '../../lib/aiLease/leaseImportSaveGate';
import { persistLeaseImportIfEnabled } from '../../lib/aiLease/leaseImportPersist';
import { detectRentContradictions } from '../../lib/aiLease/rentContradiction';
import { dayBefore } from '../../lib/aiLease/leaseReplacementPreview';
import type { ApprovedImportField } from '../../lib/aiLease/documentUnderstanding/atomicImportPlan';
import {
  buildIsolatedLeasePayload,
  buildIsolatedTenantCard,
  compareTenantContacts,
} from '../../lib/aiLease/isolatedTenantLease';
import { LeasePdfFullscreenModal } from './LeasePdfFullscreenModal';
import { LeasePdfViewer } from './LeasePdfViewer';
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
import { canEnterImportStep, reconcileLeaseImportItem } from '../../lib/aiLease/leaseImportState';
import { resolveCatalogLeaseSnapshot } from '../../lib/aiLease/resolveCatalogLeaseSnapshot';
import { inferTenantEntityKind } from '../../lib/aiLease/tenantHintPresentation';
import { buildLeaseImportReviewRows, countReviewStats } from '../../lib/aiLease/leaseImportReviewModel';
import { buildCatalogPrefillSlice } from '../../lib/aiLease/leaseImportCatalogPrefill';
import {
  buildWorkbenchRows,
  computeWorkbenchStats,
} from '../../lib/aiLease/leaseImportWorkbenchModel';
import { LeaseImportWizardHeader } from './LeaseImportWizardHeader';
import { LeaseImportMatchStep } from './LeaseImportMatchStep';
import { LeaseImportReviewWorkbench } from './LeaseImportReviewWorkbench';
import { LeaseImportReviewCenter } from './LeaseImportReviewCenter';
import { LeaseImportConfirmStep } from './LeaseImportConfirmStep';
import { LeaseImportOperationPicker } from './LeaseImportOperationPicker';
import { LeaseImportUnitPicker } from './LeaseImportUnitPicker';
import { LeaseImportOccupiedUnitPanel } from './LeaseImportOccupiedUnitPanel';
import { describeUnitOccupancy } from '../../lib/aiLease/leaseUnitOccupancy';
import { detectLeaseDocumentKind } from '../../lib/aiLease/detectLeaseDocumentKind';
import { LeaseImportScanMergeSummary } from './LeaseImportScanMergeSummary';
import {
  defaultOperationKind,
  updatesExistingLeaseRecord,
  type LeaseImportOperationKind,
} from '../../lib/aiLease/leaseImportOperationKind';
import { businessTodayYmd } from '../../lib/datetimeIl';
import {
  buildReviewGate,
  tenantIdentityChecks,
  type FieldReviewDecision,
} from '../../lib/aiLease/leaseImportReviewGate';
import { buildApplyPlan } from '../../lib/aiLease/leaseImportApplyPlan';
import {
  buildAtomicImportPreview,
  snapshotFromExistingLease,
} from '../../lib/aiLease/documentUnderstanding/atomicImportPreview';
import { SHOW_LEASE_DOCUMENT_EVENT } from './LeaseImportSplitPane';
import { LeaseScanActions } from './LeaseScanActions';
import { formatIsoDateHe } from '../../lib/aiLease/leaseImportDisplayFormat';
import { importDraftPropertyId, safeReturnTo } from '../../lib/aiLease/leaseImportEntry';
import { propertyLeasesHref } from '../../lib/propertyNav';
const STEPS = [
  { id: 1, label: 'העלאת חוזה' },
  { id: 2, label: 'זיהוי ושיוך' },
  { id: 3, label: 'בדיקת נתונים' },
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
    getQueueItem,
    draftPending,
    acceptDraft,
    beginFreshImport,
    resumeItem,
    duplicateConflict,
    resolveDuplicate,
    reattachFile,
    removeDraft,
    fileAvailability,
    pipelineRefreshNoticeHe,
    dismissPipelineRefreshNotice,
    sessionRestoreNoticeHe,
    sessionConflicts,
    resolveSessionConflict,
    reparseFromStoredText,
    restoreScanArchive,
    rescanPage,
    cancelPageRescan,
    pageRescan,
  } = useAiLeaseImportQueue(userId);

  const [decisions, setDecisions] = useState<AiLeaseReconcileDecisions>({});
  const [highlightPage, setHighlightPage] = useState(1);
  const [matchDraft, setMatchDraft] = useState<Partial<AiLeaseMatchRefs>>({});
  const [processing, setProcessing] = useState(false);
  const [rawTextDraft, setRawTextDraft] = useState('');
  const [isolated, setIsolated] = useState<IsolatedApplyRecord | null>(null);
  const [catalog, setCatalog] = useState<AiLeaseMatchCatalog | null>(null);
  const [step, setStep] = useState(1);
  const [rawQuery, setRawQuery] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [rawPage, setRawPage] = useState(1);
  const [scanActionMsgHe, setScanActionMsgHe] = useState<string | null>(null);
  const runPageRescan = useCallback(
    async (page: number) => {
      if (!selected) return;
      setScanActionMsgHe(null);
      const result = await rescanPage(selected.id, page);
      setScanActionMsgHe(result.messageHe);
    },
    [rescanPage, selected],
  );
  const [approvedContacts, setApprovedContacts] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const autoStartedRef = useRef<string | null>(null);
  const [searchParams] = useSearchParams();
  const annexLeaseId = searchParams.get('annexFor');
  const contextPropertyId = searchParams.get('property');
  const contextUnitId = searchParams.get('unit');
  const contextTenantId = searchParams.get('tenant');
  const backHref =
    safeReturnTo(searchParams.get('returnTo')) ?? (contextPropertyId ? propertyLeasesHref(contextPropertyId) : null);
  const openDraftsView = searchParams.get('view') === 'drafts';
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

  const draftsViewOpenedRef = useRef(false);
  useEffect(() => {
    if (!openDraftsView || !draftPending || draftsViewOpenedRef.current) return;
    draftsViewOpenedRef.current = true;
    beginFreshImport();
  }, [beginFreshImport, draftPending, openDraftsView]);

  useEffect(() => {
    if (!contextPropertyId || !selected || importDraftPropertyId(selected)) return;
    updateItem(selected.id, { contextPropertyId });
  }, [contextPropertyId, selected, updateItem]);

  useEffect(() => {
    setDecisions(selected?.reconcileDecisions ?? {});
    setMatchDraft(selected?.matchOverrides ?? {});
    setHighlightPage(1);
    const leaseId = selected?.match?.refs.lease_id;
    setIsolated(leaseId && userId ? loadIsolatedApplyRecord(userId, leaseId) : null);
  }, [selectedId, selected?.matchOverrides, selected?.reconcileDecisions, selected?.match?.refs.lease_id, selected?.status, userId]);

  useEffect(() => {
    if (!selected) return;
    const reconciled = reconcileLeaseImportItem(selected, {
      fileAvailable: fileAvailability[selected.id] === true || Boolean(selectedFile),
      wizardStep: selected.wizardStep,
    });
    setStep(reconciled.resumeStep);
    setStepBlockHe(null);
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
      const payload = buildAiLeaseSessionPersistPayload(item);
      const saved = await uploadAiLeaseSessionJson({
        userId,
        queueItemId: item.id,
        payload,
      });
      if (saved) {
        updateItem(item.id, { sessionRevision: payload.revision, sessionSavedAt: payload.savedAt });
      }
    },
    [updateItem, userId],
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
    const wizardForGate = Math.max(step, selected.wizardStep ?? 1) as 1 | 2 | 3 | 4;
    const reconciled = reconcileLeaseImportItem(selected, {
      fileAvailable: fileAvailability[selected.id] === true || Boolean(selectedFile),
      wizardStep: wizardForGate,
    });
    const reviewCommitted = Boolean(selected.reviewReached && (selected.wizardStep ?? 1) >= 3);
    if (step > reconciled.maxStep && !reviewCommitted) setStep(reconciled.resumeStep);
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
    const assigned = <K extends keyof AiLeaseMatchRefs>(key: K): AiLeaseMatchRefs[K] =>
      key in matchDraft ? (matchDraft[key] as AiLeaseMatchRefs[K]) : base[key];
    const propertyId = assigned('property_id');
    const unitId = assigned('unit_id');
    const tenantId = assigned('tenant_id');
    const leaseId = assigned('lease_id');
    return {
      property_id: propertyId,
      property_label: catalog?.properties.find((p) => p.id === propertyId)?.title ?? (propertyId ? base.property_label : null),
      unit_id: unitId,
      unit_label: catalog?.units.find((u) => u.id === unitId)?.label ?? (unitId ? base.unit_label : null),
      tenant_id: tenantId,
      tenant_label: catalog?.tenants.find((t) => t.id === tenantId)?.full_name ?? (tenantId ? base.tenant_label : null),
      lease_id: leaseId,
      lease_label: catalog?.leases.find((l) => l.id === leaseId)?.label ?? (leaseId ? base.lease_label : null),
      create_tenant: assigned('create_tenant'),
      create_unit: assigned('create_unit'),
      additional_unit_ids: assigned('additional_unit_ids'),
      agreed_end_date: assigned('agreed_end_date'),
      agreed_end_approved: assigned('agreed_end_approved'),
    };
  }, [catalog, matchDraft, selected?.match]);

  const selectedUnitOccupancy = useMemo(() => {
    if (!catalog || !effectiveMatch?.unit_id) return null;
    const unit = catalog.units.find((row) => row.id === effectiveMatch.unit_id);
    return unit ? describeUnitOccupancy(unit, catalog.leases, catalog.tenants) : null;
  }, [catalog, effectiveMatch?.unit_id]);

  const importOperationKind =
    selected?.importOperationKind ??
    defaultOperationKind(Boolean(effectiveMatch?.lease_id), {
      occupiedUnit: Boolean(selectedUnitOccupancy && selectedUnitOccupancy.kind !== 'vacant'),
      differentTenant: Boolean(
        selectedUnitOccupancy?.tenantId &&
          effectiveMatch?.tenant_id &&
          selectedUnitOccupancy.tenantId !== effectiveMatch.tenant_id,
      ),
      futureStart: Boolean(
        selected?.extraction?.fields.start_date?.value &&
          selected.extraction.fields.start_date.value > businessTodayYmd(),
      ),
      documentKind: selected?.documentText
        ? detectLeaseDocumentKind(selected.documentText, selected.uploadFileName)
        : undefined,
    });

  const catalogExistingLease = useMemo(() => {
    if (!updatesExistingLeaseRecord(importOperationKind)) return null;
    return resolveCatalogLeaseSnapshot(catalog, effectiveMatch?.lease_id);
  }, [catalog, effectiveMatch?.lease_id, importOperationKind]);

  const occupyingCatalogLease = useMemo(() => {
    if (!catalog || !effectiveMatch?.unit_id) return null;
    const unitLeases = catalog.leases.filter((row) => row.unit_id === effectiveMatch.unit_id);
    return (
      unitLeases.find((row) => !row.end_date || row.end_date >= businessTodayYmd()) ??
      unitLeases[0] ??
      (effectiveMatch.lease_id ? catalog.leases.find((row) => row.id === effectiveMatch.lease_id) : null) ??
      null
    );
  }, [catalog, effectiveMatch?.lease_id, effectiveMatch?.unit_id]);

  const reviewRows = useMemo(() => {
    if (!selected?.extraction) return [];
    return buildLeaseImportReviewRows({
      extraction: selected.extraction,
      existingLease: catalogExistingLease,
      documentText: selected.documentText,
    });
  }, [catalogExistingLease, selected?.documentText, selected?.extraction]);

  const reviewStats = useMemo(() => countReviewStats(reviewRows), [reviewRows]);

  const workbenchRows = useMemo(() => {
    if (!selected?.extraction) return null;
    return buildWorkbenchRows({
      extraction: selected.extraction,
      existingLease: catalogExistingLease,
      catalogSlice: buildCatalogPrefillSlice(catalog, effectiveMatch),
      operationKind: importOperationKind,
      documentText: selected.documentText,
    });
  }, [catalog, catalogExistingLease, effectiveMatch, importOperationKind, selected?.documentText, selected?.extraction]);

  const workbenchStats = useMemo(
    () => (workbenchRows ? computeWorkbenchStats(workbenchRows, 'focus') : null),
    [workbenchRows],
  );

  const firstReviewIssueRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selected) return;
    setDecisions(selected.reconcileDecisions ?? {});
    setApprovedContacts(selected.approvedContactFields ?? []);
  }, [selected?.id]);

  const reviewGate = useMemo(() => {
    if (!workbenchRows) return null;
    const liveReconcile =
      catalogExistingLease && selected?.extraction
        ? reconcileDiff(catalogExistingLease, selected.extraction)
        : null;
    const existingLeasePending = (liveReconcile?.items ?? [])
      .filter(
        (item) =>
          item.status !== 'unchanged' &&
          item.status !== 'missing_in_extraction' &&
          (decisions[item.field] ?? 'pending') === 'pending',
      )
      .map((item) => ({
        key: item.field,
        labelHe: AI_LEASE_RECONCILE_FIELD_LABELS[item.field] ?? item.field,
      }));
    const documentUnit = selected?.extraction?.fields.unit_number?.value;
    const propertySelected = Boolean(effectiveMatch?.property_id);
    return buildReviewGate({
      rows: workbenchRows,
      review: selected?.fieldReview ?? {},
      extraction: selected?.extraction,
      documentText: selected?.documentText,
      existingLeasePending,
      identityChecks: selected?.extraction ? tenantIdentityChecks(selected.extraction.tenant_hint) : [],
      unitSelection: {
        required: propertySelected && !documentUnit,
        selectedUnitId: effectiveMatch?.unit_id ?? (effectiveMatch?.create_unit ? 'create' : null),
        selectedUnitLabel: effectiveMatch?.unit_label ?? null,
      },
    });
  }, [
    catalogExistingLease,
    decisions,
    effectiveMatch?.create_unit,
    effectiveMatch?.property_id,
    effectiveMatch?.unit_id,
    effectiveMatch?.unit_label,
    selected?.documentText,
    selected?.extraction,
    selected?.fieldReview,
    workbenchRows,
  ]);

  const unitPickerRecommendations = useMemo(() => {
    const candidates = selected?.match?.unitCandidates ?? [];
    return candidates.slice(0, 5).map((hit) => ({
      unitId: hit.id,
      reasonHe: hit.reasonHe || 'התאמה לנתוני החוזה',
    }));
  }, [selected?.match?.unitCandidates]);

  const reviewUnitPicker = useMemo(() => {
    const documentUnit = selected?.extraction?.fields.unit_number?.value;
    const propertyId = effectiveMatch?.property_id ?? null;
    if (!catalog || !propertyId || documentUnit) return null;
    return (
      <LeaseImportUnitPicker
        catalog={catalog}
        propertyId={propertyId}
        selectedUnitId={effectiveMatch?.unit_id ?? null}
        recommended={unitPickerRecommendations}
        newLeaseStartYmd={
          typeof selected?.extraction?.fields.start_date?.value === 'string'
            ? selected.extraction.fields.start_date.value
            : null
        }
        onSelect={(unitId) => {
          const current = selected;
          if (!current) return;
          const unit = catalog.units.find((row) => row.id === unitId) ?? null;
          setMatchDraft((prev) => {
            const next = {
              ...prev,
              unit_id: unitId || null,
              unit_label: unit?.label ?? null,
              create_unit: false,
            };
            updateItem(current.id, { matchOverrides: next });
            void persistSession({ ...current, matchOverrides: next });
            return next;
          });
        }}
      />
    );
  }, [
    catalog,
    effectiveMatch?.property_id,
    effectiveMatch?.unit_id,
    persistSession,
    selected,
    unitPickerRecommendations,
    updateItem,
  ]);

  const pendingCount = reviewGate?.counts.needsDecision ?? 0;

  const setFieldReviews = useCallback(
    (changes: Record<string, FieldReviewDecision | null>) => {
      if (!selected) return;
      const base = getQueueItem(selected.id) ?? selected;
      const fieldReview = mergeFieldReviewState(base.fieldReview, changes);
      const extraction = base.extraction
        ? applyFieldReviewBatchToExtraction(base.extraction, changes)
        : base.extraction;
      const merged = updateItem(selected.id, { fieldReview, extraction });
      if (merged) void persistSession(merged);
    },
    [getQueueItem, persistSession, selected, updateItem],
  );
  const setFieldReview = useCallback(
    (key: string, decision: FieldReviewDecision | null) => setFieldReviews({ [key]: decision }),
    [setFieldReviews],
  );

  const focusReviewBlocker = useCallback((key: string, page?: number) => {
    if (page) setHighlightPage(page);
    if (key === 'match.unit_id') {
      document.querySelector<HTMLElement>('[data-testid="lease-import-unit-picker"] input')?.focus();
      document.querySelector('[data-testid="lease-import-unit-picker"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const el = document.getElementById(`review-item-${key}`);
    el?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  }, []);

  const saveMatchOverrides = useCallback(() => {
    if (!selected) return;
    updateItem(selected.id, { matchOverrides: matchDraft, reviewReached: true, wizardStep: 3 });
    void persistSession({ ...selected, matchOverrides: matchDraft });
    setStepBlockHe(null);
    setStep(3);
  }, [matchDraft, persistSession, selected, updateItem]);

  const saveMatchOnly = useCallback(() => {
    if (!selected) return;
    updateItem(selected.id, { matchOverrides: matchDraft });
    void persistSession({ ...selected, matchOverrides: matchDraft });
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

  const applyPlan = useMemo(() => {
    if (!selected?.extraction) return null;
    const tenantLabel = effectiveMatch?.create_tenant
      ? selected.extraction.tenant_hint.display_name
      : effectiveMatch?.tenant_label;
    return buildApplyPlan({
      operationKind: importOperationKind,
      tenant: {
        create: Boolean(effectiveMatch?.create_tenant),
        label: tenantLabel,
        approvedContactFields: effectiveMatch?.tenant_id ? approvedContacts : [],
      },
      unit: {
        create: Boolean(effectiveMatch?.create_unit),
        label: effectiveMatch?.create_unit
          ? (selected.extraction.fields.unit_number?.value ?? null)
          : effectiveMatch?.unit_label,
      },
      propertyLabel: effectiveMatch?.property_label,
      existingLeaseLabel: catalogExistingLease ? (effectiveMatch?.lease_label ?? 'הקיים') : null,
      previousLeaseLabel: occupyingCatalogLease?.label ?? null,
      approvedLeaseChanges: Object.values(decisions).filter((d) => d === 'approved').length,
      documentSaved: selected.storageStatus === 'saved',
      propertyId: effectiveMatch?.property_id ?? null,
      unitId: effectiveMatch?.unit_id ?? null,
      tenantId: effectiveMatch?.tenant_id ?? null,
      leaseId: catalogExistingLease?.id ?? occupyingCatalogLease?.id ?? null,
    });
  }, [approvedContacts, catalogExistingLease, decisions, effectiveMatch, importOperationKind, occupyingCatalogLease, selected]);

  const saveGate = useMemo(
    () =>
      buildLeaseImportSaveGate({
        operationKind: importOperationKind,
        storageStatus: selected?.storageStatus ?? null,
        storageMessageHe: selected?.storageMessageHe ?? null,
        alreadySavedSignature: Boolean(applyPlan && selected?.appliedPlanSignature === applyPlan.signature),
        hasApplyPlan: Boolean(applyPlan),
      }),
    [applyPlan, importOperationKind, selected?.appliedPlanSignature, selected?.storageMessageHe, selected?.storageStatus],
  );

  const isolatedAtomicSummary = useMemo(() => {
    if (!userId || !selected?.appliedPlanSignature) return null;
    const state = loadIsolatedAtomicState(userId);
    const history = [...state.history].reverse().find((row) => row.idempotencyKey === selected.appliedPlanSignature);
    if (!history) return null;
    const lease = state.leases.find((row) => row.id === history.leaseId);
    return `הפעולה נשמרה בסביבה המבודדת. חוזה ${history.leaseId}. דמי שכירות ${lease?.monthly_rent ?? '—'}.`;
  }, [selected?.appliedPlanSignature, userId]);

  const rentContradictions = useMemo(
    () => (selected?.extraction ? detectRentContradictions(selected.extraction.fields) : []),
    [selected?.extraction],
  );

  const agreementAudit = useMemo(() => {
    if (!selected?.extraction) return null;
    const catalogUnit = catalog?.units.find((row) => row.id === effectiveMatch?.unit_id) ?? null;
    return runLeaseImportAgreementAudit({
      fields: selected.extraction.fields,
      documentText: selected.documentText,
      fieldReview: selected.fieldReview,
      catalog: {
        unitAreaSqm: catalogUnit?.area_sqm ?? null,
        previousLeaseEndYmd: occupyingCatalogLease?.end_date?.slice(0, 10) ?? null,
        newStartYmd:
          typeof selected.extraction.fields.start_date?.value === 'string'
            ? selected.extraction.fields.start_date.value.slice(0, 10)
            : null,
      },
    });
  }, [
    catalog?.units,
    effectiveMatch?.unit_id,
    occupyingCatalogLease?.end_date,
    selected?.documentText,
    selected?.extraction,
    selected?.fieldReview,
  ]);

  const preSaveValidation = useMemo(() => {
    if (!selected?.extraction) return null;
    return validateLeaseImportBeforePersist({
      audit: agreementAudit,
      reviewGate,
      propertyId: effectiveMatch?.property_id ?? null,
      unitId: effectiveMatch?.unit_id ?? null,
      tenantId: effectiveMatch?.tenant_id ?? null,
      monthlyRent:
        typeof selected.extraction.fields.monthly_rent?.value === 'number'
          ? selected.extraction.fields.monthly_rent.value
          : null,
      startDate:
        typeof selected.extraction.fields.start_date?.value === 'string'
          ? selected.extraction.fields.start_date.value.slice(0, 10)
          : null,
      operationRequiresPreviousLease:
        importOperationKind === 'tenant_replacement' || importOperationKind === 'replace_lease',
      previousLeaseId: occupyingCatalogLease?.id ?? null,
      agreedEndApproved: Boolean(effectiveMatch?.agreed_end_approved),
    });
  }, [
    agreementAudit,
    decisions,
    effectiveMatch,
    importOperationKind,
    occupyingCatalogLease?.id,
    reviewGate,
    selected?.extraction,
  ]);

  const saveGateEffective = useMemo(() => {
    if (!preSaveValidation || preSaveValidation.ok) return saveGate;
    return {
      ...saveGate,
      canSaveBusiness: false,
      blockedReasonHe: preSaveValidation.reasonHe ?? saveGate.blockedReasonHe,
      nextActionHe: 'השלימו החלטות מהותיות או אישורי שדות לפני שמירה.',
    };
  }, [preSaveValidation, saveGate]);

  const acknowledgeAuditDecision = useCallback(
    (auditId: string) => {
      setFieldReview(auditDecisionReviewKey(auditId), {
        status: 'confirmed',
        value: auditId,
        decidedAt: Date.now(),
      });
    },
    [setFieldReview],
  );

  const atomicPreview = useMemo(() => {
    if (!selected?.extraction) return null;
    const tenant = catalog?.tenants.find((row) => row.id === effectiveMatch?.tenant_id) ?? null;
    const unit = catalog?.units.find((row) => row.id === effectiveMatch?.unit_id) ?? null;
    return buildAtomicImportPreview({
      extraction: selected.extraction,
      fieldReview: selected.fieldReview,
      acceptedKeys: workbenchRows?.filter((row) => row.hasDocumentValue).map((row) => row.key),
      existing: {
        ...snapshotFromExistingLease(catalogExistingLease),
        tenant: tenant
          ? {
              display_name: tenant.full_name,
              phone: tenant.phone ?? null,
              email: tenant.email ?? null,
              id_number: tenant.id_number ?? null,
              company_number: tenant.company_number ?? null,
            }
          : null,
        unit: unit
          ? {
              unit_number: unit.unit_number ?? unit.label,
              area_sqm: unit.area_sqm ?? null,
            }
          : null,
      },
    });
  }, [catalog, catalogExistingLease, effectiveMatch?.tenant_id, effectiveMatch?.unit_id, selected?.extraction, selected?.fieldReview, workbenchRows]);

  const applyIsolated = useCallback(async () => {
    if (!userId || !selected || !applyPlan) return;
    if (preSaveValidation && !preSaveValidation.ok) {
      onApplyPreview?.(preSaveValidation.reasonHe ?? 'לא ניתן לשמור — יש להשלים אימות לפני שמירה.');
      return;
    }
    if (selected.appliedPlanSignature === applyPlan.signature) return;
    const extraction = selected.extraction;
    if (extraction) {
      const review = selected.fieldReview;
      const approved = (key: string) => {
        const decision = review?.[key] ?? review?.[key.replace(/^(tenant|lease|unit)\./, '')];
        return decision?.status !== 'not_in_contract' && decision?.status !== 'not_relevant';
      };
      const field = (key: string, documentValue: unknown): ApprovedImportField => ({
        key,
        approved: approved(key),
        documentValue,
        foundInDocument: documentValue != null && String(documentValue).trim() !== '',
      });
      const catalogUnit = catalog?.units.find((row) => row.id === effectiveMatch?.unit_id) ?? null;
      const catalogTenant = catalog?.tenants.find((row) => row.id === effectiveMatch?.tenant_id) ?? null;
      const occupyingCatalogLease =
        catalog?.leases.find((row) => row.unit_id === effectiveMatch?.unit_id) ??
        (updatesExistingLeaseRecord(importOperationKind)
          ? catalog?.leases.find((row) => row.id === effectiveMatch?.lease_id)
          : null) ??
        null;
      const occupyingCatalogTenant = occupyingCatalogLease?.tenant_id
        ? catalog?.tenants.find((row) => row.id === occupyingCatalogLease.tenant_id) ?? null
        : null;
      const hydrated = hydrateIsolatedCatalogRecords(loadIsolatedAtomicState(userId), {
        tenants: [catalogTenant, occupyingCatalogTenant]
          .filter((row): row is NonNullable<typeof row> => Boolean(row))
          .map((row) => ({
            id: row.id,
            display_name: row.full_name,
            company_number: row.company_number ?? null,
            id_number: row.id_number ?? null,
            phone: row.phone ?? null,
            email: row.email ?? null,
          })),
        units: catalogUnit
          ? [
              {
                id: catalogUnit.id,
                unit_number: catalogUnit.unit_number ?? catalogUnit.label,
                area_sqm: catalogUnit.area_sqm ?? null,
                tenant_id: occupyingCatalogLease?.tenant_id ?? null,
                monthly_rent: occupyingCatalogLease?.monthly_rent ?? null,
                unit_status: occupyingCatalogLease ? 'occupied' : 'vacant',
                property_id: catalogUnit.property_id,
                catalog_unit_id: catalogUnit.id,
              },
            ]
          : [],
        leases: occupyingCatalogLease
          ? [
              {
                id: occupyingCatalogLease.id,
                tenant_id: occupyingCatalogLease.tenant_id ?? catalogTenant?.id ?? '',
                unit_id: occupyingCatalogLease.unit_id ?? catalogUnit?.id ?? '',
                start_date: occupyingCatalogLease.start_date ?? null,
                end_date: occupyingCatalogLease.end_date ?? null,
                monthly_rent: occupyingCatalogLease.monthly_rent ?? null,
                deposit: occupyingCatalogLease.deposit ?? null,
                include_vat: occupyingCatalogLease.include_vat ?? null,
                vat_rate: occupyingCatalogLease.vat_rate ?? null,
                status: 'active',
                version: 1,
                property_id: occupyingCatalogLease.property_id,
                catalogLeaseId: occupyingCatalogLease.id,
                catalogTenantId: occupyingCatalogLease.tenant_id ?? null,
                catalogUnitId: occupyingCatalogLease.unit_id ?? catalogUnit?.id ?? null,
                catalogPropertyId: occupyingCatalogLease.property_id,
              },
            ]
          : [],
      });
      const atomic = applyIsolatedAtomicSave(hydrated, {
        approved: true,
        idempotencyKey: applyPlan.signature,
        operation:
          importOperationKind === 'lease_extension'
            ? 'lease_extension'
            : importOperationKind === 'import_annex'
              ? 'import_annex'
              : importOperationKind === 'tenant_replacement'
                ? 'tenant_replacement'
                : importOperationKind === 'future_lease'
                  ? 'future_lease'
                  : importOperationKind === 'replace_lease'
                    ? 'replace_lease'
                    : importOperationKind === 'agreed_end'
                      ? 'agreed_end'
                      : updatesExistingLeaseRecord(importOperationKind)
                        ? 'update'
                        : 'new_lease',
        additionalUnitIds: effectiveMatch?.additional_unit_ids,
        agreedEndDate:
          effectiveMatch?.agreed_end_date ??
          (importOperationKind === 'agreed_end'
            ? null
            : typeof extraction.fields.start_date?.value === 'string' && extraction.fields.start_date.value
              ? dayBefore(extraction.fields.start_date.value.slice(0, 10))
              : null),
        agreedEndApproved: Boolean(effectiveMatch?.agreed_end_approved),
        existing: {
          tenantId: effectiveMatch?.tenant_id ?? null,
          unitId: effectiveMatch?.unit_id ?? null,
          leaseId: updatesExistingLeaseRecord(importOperationKind)
            ? (effectiveMatch?.lease_id ?? null)
            : (occupyingCatalogLease?.id ?? null),
        },
        documentRef: selected.contentHash ?? selected.id,
        propertyId: effectiveMatch?.property_id ?? null,
        catalogTenantId: effectiveMatch?.tenant_id ?? null,
        catalogUnitId: effectiveMatch?.unit_id ?? null,
        catalogLeaseId: updatesExistingLeaseRecord(importOperationKind)
          ? (effectiveMatch?.lease_id ?? null)
          : null,
        actorUserId: userId,
        approvedByUserId: userId,
        reason: importOperationKind,
        notes: effectiveMatch?.agreed_end_date
          ? `מועד סיום מוסכם ${effectiveMatch.agreed_end_date}`
          : typeof extraction.fields.start_date?.value === 'string' && extraction.fields.start_date.value
            ? `מועד סיום מוסכם ${dayBefore(extraction.fields.start_date.value.slice(0, 10))}`
            : null,
        fields: [
          field('tenant.display_name', extraction.tenant_hint.display_name),
          field('tenant.company_number', extraction.tenant_hint.company_number),
          field('tenant.id_number', extraction.tenant_hint.id_number),
          field('tenant.phone', extraction.tenant_hint.phone),
          field('tenant.email', extraction.tenant_hint.email),
          field(
            'unit.unit_number',
            extraction.fields.unit_number?.value ?? catalogUnit?.unit_number ?? catalogUnit?.label ?? null,
          ),
          field('unit.area_sqm', extraction.fields.net_area_sqm?.value),
          field('lease.start_date', extraction.fields.start_date?.value),
          field('lease.end_date', extraction.fields.end_date?.value),
          field('lease.monthly_rent', extraction.fields.monthly_rent?.value),
          field('lease.deposit', extraction.fields.deposit?.value),
          field('lease.include_vat', extraction.fields.include_vat?.value),
          field('lease.vat_rate', extraction.fields.vat_rate?.value),
          ...leaseContractApprovedFields(extractLeaseContractTerms(extraction)),
        ],
      });
      if (!atomic.ok && atomic.conflict !== 'duplicate_lease') {
        onApplyPreview?.(
          `${isolatedSaveConflictHe(atomic.conflict)} השמירה הוחזרה למצב הקודם. החוזים במערכת לא השתנו.`,
        );
        return;
      }
      if (atomic.ok) saveIsolatedAtomicState(userId, atomic.state);
      if (atomic.ok && userId) {
        const persist = await persistLeaseImportIfEnabled({
          userId,
          before: hydrated,
          result: atomic,
        });
        if (persist.attempted && !persist.saved) {
          onApplyPreview?.(
            persist.blockedReasonHe ??
              'השמירה לשרת נעצרה. הסביבה המבודדת נשמרה, והחוזים במערכת לא סומנו כמעודכנים.',
          );
          return;
        }
        if (persist.saved) {
          updateItem(selected.id, { appliedPlanSignature: applyPlan.signature });
          void persistSession({ ...selected, appliedPlanSignature: applyPlan.signature });
          onApplyPreview?.(
            selected.storageStatus === 'saved'
              ? 'הפעולה העסקית נשמרה בשרת עם היסטוריה, והמסמך המקורי נשמר באחסון.'
              : 'הפעולה העסקית נשמרה בשרת עם היסטוריה. שמירת המסמך המקורי לא הושלמה, ואין להציג זאת כהצלחה מלאה.',
          );
          return;
        }
        if (atomic.ok) {
          updateItem(selected.id, { appliedPlanSignature: applyPlan.signature });
          void persistSession({ ...selected, appliedPlanSignature: applyPlan.signature });
          onApplyPreview?.(
            persist.blockedReasonHe ??
              'הטיוטה נשמרה בסביבה המבודדת במכשיר זה בלבד. החוזים במערכת לא השתנו, ולא נוצרו רשומות עסקיות בשרת.',
          );
          return;
        }
      }
    }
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
    updateItem(selected.id, { appliedPlanSignature: applyPlan.signature });
    void persistSession({ ...selected, appliedPlanSignature: applyPlan.signature });
    onApplyPreview?.(
      'הטיוטה נשמרה בדפדפן הזה בלבד. החוזים הקיימים במערכת לא השתנו, ולא נוצרו רשומות עסקיות בשרת.',
    );
  }, [
    applyPlan,
    approvedContacts,
    catalog,
    decisions,
    effectiveMatch,
    importOperationKind,
    onApplyPreview,
    persistSession,
    preSaveValidation,
    selected,
    updateItem,
    userId,
  ]);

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

  const saveFieldDirect = useCallback(
    (key: keyof AiLeaseExtractionFields, raw: string) => {
      const base = selected ? (getQueueItem(selected.id) ?? selected) : null;
      if (!base?.extraction) return;
      const extraction = applyUserFieldValueToExtraction(base.extraction, key, raw);
      const fieldReview = fieldReviewAfterFieldEdit(base.fieldReview, key);
      const reconcile =
        base.match?.existingLease != null ? reconcileDiff(base.match.existingLease, extraction) : base.reconcile;
      const merged = updateItem(base.id, { extraction, reconcile, fieldReview });
      if (merged) void persistSession(merged);
    },
    [getQueueItem, persistSession, selected, updateItem],
  );

  const restoreFieldOriginal = useCallback(
    (key: keyof AiLeaseExtractionFields) => {
      const base = selected ? (getQueueItem(selected.id) ?? selected) : null;
      if (!base?.extraction) return;
      const extraction = restoreExtractedFieldFromOriginal(base.extraction, key);
      const fieldReview = fieldReviewAfterFieldEdit(base.fieldReview, key);
      const reconcile =
        base.match?.existingLease != null ? reconcileDiff(base.match.existingLease, extraction) : base.reconcile;
      const merged = updateItem(base.id, { extraction, reconcile, fieldReview });
      if (merged) void persistSession(merged);
    },
    [getQueueItem, persistSession, selected, updateItem],
  );

  const saveTenantHintDirect = useCallback(
    (key: TenantHintKey, raw: string) => {
      const base = selected ? (getQueueItem(selected.id) ?? selected) : null;
      if (!base?.extraction) return;
      const extraction = applyUserFieldValueToExtraction(base.extraction, `tenant.${key}`, raw);
      const fieldReview = fieldReviewAfterFieldEdit(base.fieldReview, `tenant.${key}`);
      const merged = updateItem(base.id, { extraction, fieldReview });
      if (merged) void persistSession(merged);
    },
    [getQueueItem, persistSession, selected, updateItem],
  );

  const revokeFieldReview = useCallback(
    (key: string) => setFieldReview(key, null),
    [setFieldReview],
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
      if (target === 4 && reviewGate && !reviewGate.canContinue) {
        setStepBlockHe(reviewGate.blockReasonHe);
        const next = reviewGate.blockers[0];
        if (next) focusReviewBlocker(next.key, next.sourcePage);
        return;
      }
      setStepBlockHe(null);
      if (selected && target >= 3) updateItem(selected.id, { reviewReached: true, wizardStep: target as 1 | 2 | 3 | 4 });
      setStep(target);
    },
    [focusReviewBlocker, importReconcile, reviewGate, selected, updateItem],
  );

  const elapsedMs = selected?.startedAt ? now - selected.startedAt : 0;
  const stalled =
    selected?.status === 'processing' &&
    Boolean(selected.lastProgressAt && now - selected.lastProgressAt > 40_000);
  const isScanning = Boolean(selected?.status === 'processing' || processing);
  const scanPresentation = useMemo(
    () => (selected ? presentScanPhase(selected) : null),
    [selected],
  );
  const storageLineHe = useMemo(() => (selected ? storageUserLineHe(selected) : null), [selected]);
  const storageNotice = useMemo(
    () => (selected ? storageFailureNoticeHe(selected, fileAvailability[selected.id] === true) : null),
    [fileAvailability, selected],
  );
  const documentTenantName = useMemo(() => {
    const h = selected?.extraction?.tenant_hint;
    if (!h) return undefined;
    const resolved = resolveTenantDisplayName({
      blockName: h.display_name,
      companyName: h.company_name,
      regexName: h.display_name,
      signatoryName: h.signatory_name ?? h.contact_name,
    });
    if (resolved.display_name === 'לא זוהה שם שוכר') return undefined;
    return resolved.display_name;
  }, [selected?.extraction?.tenant_hint]);

  return (
    <div className="flex flex-col gap-3">
      {backHref ? (
        <Link
          to={backHref}
          className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
          data-testid="lease-import-back"
        >
          <ArrowRight className="h-4 w-4" aria-hidden />
          {contextPropertyId ? 'חזרה לחוזי הנכס' : 'חזרה'}
        </Link>
      ) : null}
      <ol className="grid gap-2 sm:grid-cols-4">
        {STEPS.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={cn(
                'w-full rounded-lg border px-2.5 py-1.5 text-start text-sm',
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
            {[...items]
              .sort(
                (a, b) =>
                  Number(importDraftPropertyId(b) === contextPropertyId) -
                  Number(importDraftPropertyId(a) === contextPropertyId),
              )
              .map((item) => {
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

      {pipelineRefreshNoticeHe ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span>{pipelineRefreshNoticeHe}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => dismissPipelineRefreshNotice()}>
              הבנתי
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {selected?.pipelineReparsedAt ? (
        <p className="text-sm text-muted-foreground">
          מנוע הקריאה עודכן — הנתונים המוצגים נבנו מחדש מהטקסט השמור של המסמך.
        </p>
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
            {selected.fileRestoreSource === 'server' && step < 3 && !isScanning ? (
              <p className="text-sm text-muted-foreground">המסמך נטען מהאחסון הפרטי בשרת.</p>
            ) : null}
            {sessionRestoreNoticeHe ? <p className="text-sm text-muted-foreground">{sessionRestoreNoticeHe}</p> : null}
            {selected.sessionRestoreSource === 'server' ? (
              <p className="text-sm text-muted-foreground">טיוטת החילוץ וההחלטות שוחזרו מהשרת.</p>
            ) : null}
            {sessionConflicts
              .filter((row) => row.itemId === selected.id)
              .map((row) => (
                <div key={row.itemId} className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                  <p>{row.messageHe}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => resolveSessionConflict(row.itemId, 'local')}>
                      המשך עם הטיוטה במכשיר
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => resolveSessionConflict(row.itemId, 'server')}>
                      המשך עם טיוטת השרת
                    </Button>
                  </div>
                </div>
              ))}
            {selected.fileRestoreSource === 'device' && selected.storageStatus === 'saved' && step < 3 && !isScanning ? (
              <p className="text-sm text-warning">המסמך נטען מהמכשיר כי הורדה מהשרת לא הצליחה. רעננו שוב אחרי בדיקת החיבור.</p>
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
            <div className={showRawText ? 'rounded-2xl border border-border bg-card p-4' : undefined}>
              <button
                type="button"
                className="text-sm text-primary underline"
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
                  onRetryPage={() => void runPageRescan(rawPage)}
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
                onRetryPage={() => void runPageRescan(rawPage)}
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
          {selected.status === 'processing' && scanPresentation ? (
            <div
              data-testid="lease-scan-status"
              className="space-y-2 rounded-xl border border-border px-4 py-3"
              role="status"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <p className="min-w-0 text-sm font-medium text-foreground">
                  {scanPresentation.labelHe}
                  {scanPresentation.detailHe ? (
                    <span className="font-normal text-muted-foreground"> · {scanPresentation.detailHe}</span>
                  ) : null}
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-xs tabular-nums text-muted-foreground">{formatElapsed(elapsedMs)}</span>
                  <Button type="button" variant="outline" size="sm" onClick={cancelProcessing}>
                    עצירת סריקה
                  </Button>
                </div>
              </div>
              {storageLineHe ? <p className="text-xs text-muted-foreground">{storageLineHe}</p> : null}
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                {scanPresentation.indeterminate ? (
                  <div className="h-full w-2/5 animate-pulse rounded-full bg-primary/70" />
                ) : scanPresentation.percent != null ? (
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${Math.min(100, scanPresentation.percent)}%` }}
                  />
                ) : null}
              </div>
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
              {storageNotice && !isScanning ? (
                <div
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3"
                  role="status"
                  data-testid="storage-failure-notice"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-base font-semibold text-foreground">{storageNotice.titleHe}</p>
                    <p className="text-[15px] text-foreground">{storageNotice.bodyHe}</p>
                    <p className="text-sm text-muted-foreground">{storageNotice.localHe}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={() => void retryStorageSave(selected.id)}>
                    נסה לשמור שוב
                  </Button>
                </div>
              ) : storageLineHe && !isScanning ? (
                <p className="text-sm text-muted-foreground">{storageLineHe}</p>
              ) : null}

              {selected.scanRestoreOffer && selected.scanArchive ? (
                <Card className="border-warning/50 bg-warning/5">
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>הסריקה החדשה זיהתה פחות פרטים מהסריקה הקודמת.</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => restoreScanArchive(selected.id)}>
                      חזרה לתוצאה הקודמת
                    </Button>
                  </CardContent>
                </Card>
              ) : null}

              {selected.scanMergeSummary ? (
                <LeaseImportScanMergeSummary summary={selected.scanMergeSummary} />
              ) : null}

              {qualityReport?.failureLayer === 'ocr' && selected.status === 'ready' && !isScanning ? (
                <div
                  className="rounded-xl border border-warning/50 bg-warning/10 px-4 py-3 text-sm"
                  role="status"
                  data-testid="ocr-weak-notice"
                >
                  <p className="font-medium text-foreground">הקריאה מהמסמך חלשה</p>
                  <p className="text-muted-foreground">
                    הטקסט שזוהה אינו מספיק לאישור אוטומטי. בדקו את המסמך, נסו סריקה משופרת, או המשיכו ידנית.
                  </p>
                </div>
              ) : null}

              {qualityReport && selected.status === 'ready' && step < 3 && !isScanning ? (
                <details
                  className="rounded-xl border border-border px-4 py-3"
                  open={!importReconcile.canReview}
                  data-testid="lease-reading-details"
                >
                  <summary className="cursor-pointer text-[15px]">
                    <span className="font-medium text-foreground">פרטי הקריאה</span>
                    <span className="text-muted-foreground"> · {qualityReport.titleHe}</span>
                  </summary>
                  <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                    <p>{qualityReport.messageHe}</p>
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
                    {qualityReport.failureLayer === 'parser' ? (
                      <p>הטקסט נקרא, אבל חלק מפרטי החוזה לא זוהו בו.</p>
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
                  </div>
                </details>
              ) : null}

              {qualityReport && selected.status !== 'ready' && selected.status !== 'duplicate_blocked' && !isScanning ? (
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

              {selected && step >= 2 && step < 4 ? (
                <LeaseImportWizardHeader
                  item={selected}
                  step={step}
                  match={effectiveMatch}
                  documentKindHe={documentClassificationHe ?? undefined}
                  workbenchStats={step >= 3 ? workbenchStats ?? undefined : undefined}
                  tenantDisplayName={documentTenantName ?? effectiveMatch?.tenant_label ?? undefined}
                  tenantEntityHe={
                    selected.extraction
                      ? inferTenantEntityKind(selected.extraction.tenant_hint) === 'company'
                        ? 'חברה'
                        : 'פרטי'
                      : undefined
                  }
                  compact={step === 3}
                />
              ) : null}

              {selected.status === 'ready' && step === 2 && (
                <>
                  <LeaseImportOperationPicker
                    value={importOperationKind}
                    hasExistingLease={Boolean(effectiveMatch?.lease_id)}
                    occupiedUnit={Boolean(selectedUnitOccupancy && selectedUnitOccupancy.kind !== 'vacant')}
                    onChange={(kind) => {
                      updateItem(selected.id, { importOperationKind: kind });
                      void persistSession({ ...selected, importOperationKind: kind });
                    }}
                  />
                  <LeaseImportMatchStep item={selected} systemTenantLabel={effectiveMatch?.tenant_label}>
                    <LeaseImportMatchDecisionCard suggestion={selected.match} />
                    <MatchPanel
                      catalog={catalog}
                      match={effectiveMatch}
                      draft={matchDraft}
                      createTenantProposed={selected.match?.createTenantProposed}
                      createUnitProposed={selected.match?.createUnitProposed}
                      tenantCandidates={selected.match?.tenantCandidates}
                      propertyCandidates={selected.match?.propertyCandidates}
                      unitCandidates={selected.match?.unitCandidates}
                      documentNetAreaSqm={selected.extraction?.fields.net_area_sqm?.value ?? null}
                      documentGrossAreaSqm={selected.extraction?.fields.gross_area_sqm?.value ?? null}
                      newStart={selected.extraction?.fields.start_date?.value ?? null}
                      newEnd={selected.extraction?.fields.end_date?.value ?? null}
                      extractedTenant={{
                        name: selected.extraction?.tenant_hint.company_name || selected.extraction?.tenant_hint.display_name,
                        companyNumber: selected.extraction?.tenant_hint.company_number,
                        idNumber: selected.extraction?.tenant_hint.id_number,
                        phone: selected.extraction?.tenant_hint.phone,
                        email: selected.extraction?.tenant_hint.email,
                      }}
                      operationKind={importOperationKind}
                      onChange={setMatchDraft}
                    />
                  </LeaseImportMatchStep>
                </>
              )}

              {step === 3 ? (
                <div className="flex flex-col gap-2 scroll-mt-24">
                  <LeaseImportReviewWorkbench
                    item={selected}
                    importOperationKind={importOperationKind}
                    existingLease={catalogExistingLease}
                    catalog={catalog}
                    match={effectiveMatch}
                    selectedFile={selectedFile}
                    pageCount={pageCount}
                    highlightPage={highlightPage}
                    onPageChange={setHighlightPage}
                    onOpenFullscreen={() => setPdfFullscreen(true)}
                    onSaveField={saveFieldDirect}
                    onSaveTenantHint={saveTenantHintDirect}
                    onRestoreField={restoreFieldOriginal}
                    fieldReview={selected.fieldReview ?? {}}
                    onRevokeFieldReview={revokeFieldReview}
                    selfAudit={agreementAudit}
                    onAcknowledgeAuditDecision={acknowledgeAuditDecision}
                    showOcrRescanHint={Boolean(
                      selected.suggestOcrRescanAfterReparse &&
                        !textSuggestsParserGap(measureLeaseTextSignals(selected.documentText)),
                    )}
                    onReparseFromText={() => void reparseFromStoredText(selected.id)}
                    onRequestOcrRescan={() => {
                      cancelProcessing();
                      autoStartedRef.current = null;
                      retryItem(selected.id, { enhanced: true });
                    }}
                    reconcileLabels={AI_LEASE_RECONCILE_FIELD_LABELS}
                    reconcileDecisions={decisions}
                    onReconcileDecision={(field, d) => {
                      setDecisions((prev) => {
                        const next = { ...prev, [field]: d };
                        updateItem(selected.id, { reconcileDecisions: next });
                        void persistSession({ ...selected, reconcileDecisions: next });
                        return next;
                      });
                    }}
                    firstIssueRef={firstReviewIssueRef}
                    onSelectUnit={(unitId) => {
                      const unit = catalog?.units.find((row) => row.id === unitId) ?? null;
                      setMatchDraft((prev) => {
                        const next = {
                          ...prev,
                          unit_id: unitId || null,
                          unit_label: unit?.label ?? null,
                          create_unit: false,
                        };
                        if (selected) {
                          updateItem(selected.id, { matchOverrides: next });
                          void persistSession({ ...selected, matchOverrides: next });
                        }
                        return next;
                      });
                    }}
                    documentActions={
                      selected.documentText ? (
                        <LeaseScanActions
                          page={highlightPage}
                          pageCount={pageCount}
                          pageRescan={pageRescan?.id === selected.id ? pageRescan : null}
                          disabled={isScanning}
                          messageHe={scanActionMsgHe}
                          onRescanPage={(page) => void runPageRescan(page)}
                          onCancelPageRescan={cancelPageRescan}
                          onReparse={() => {
                            setScanActionMsgHe(null);
                            void reparseFromStoredText(selected.id).then((result) =>
                              setScanActionMsgHe(
                                result?.upgraded
                                  ? 'הנתונים עודכנו מהטקסט הקיים, בלי סריקה. ערכים שאישרת או תיקנת נשמרו.'
                                  : 'העיבוד מחדש לא שינה נתונים. התוצאות הקודמות נשמרו.',
                              ),
                            );
                          }}
                          onFullRescan={() => {
                            setScanActionMsgHe(null);
                            cancelProcessing();
                            autoStartedRef.current = null;
                            retryItem(selected.id, { enhanced: true });
                          }}
                        />
                      ) : undefined
                    }
                    reviewCenter={
                      reviewGate && workbenchRows ? (
                        <LeaseImportReviewCenter
                          gate={reviewGate}
                          rows={workbenchRows}
                          review={selected.fieldReview ?? {}}
                          unitPicker={reviewUnitPicker}
                          reconcileItems={selected.reconcile?.items}
                          onDecide={setFieldReview}
                          onDecideMany={setFieldReviews}
                          onReconcileDecision={(field, d) => {
                            setDecisions((prev) => {
                              const next = { ...prev, [field]: d };
                              updateItem(selected.id, { reconcileDecisions: next });
                              void persistSession({ ...selected, reconcileDecisions: next });
                              return next;
                            });
                          }}
                          onShowPage={(page) => {
                            setHighlightPage(page);
                            window.dispatchEvent(new Event(SHOW_LEASE_DOCUMENT_EVENT));
                          }}
                        />
                      ) : undefined
                    }
                  />
                  <details className="rounded-xl border border-border/60 p-3 text-sm">
                    <summary className="cursor-pointer font-medium">שינוי שוכר / נכס / יחידה · טקסט גולמי</summary>
                    <div className="mt-3 space-y-3">
                      <MatchPanel
                        catalog={catalog}
                        match={effectiveMatch}
                        draft={matchDraft}
                        createTenantProposed={selected.match?.createTenantProposed}
                        createUnitProposed={selected.match?.createUnitProposed}
                        tenantCandidates={selected.match?.tenantCandidates}
                        propertyCandidates={selected.match?.propertyCandidates}
                        unitCandidates={selected.match?.unitCandidates}
                        documentNetAreaSqm={selected.extraction?.fields.net_area_sqm?.value ?? null}
                        documentGrossAreaSqm={selected.extraction?.fields.gross_area_sqm?.value ?? null}
                        newStart={selected.extraction?.fields.start_date?.value ?? null}
                        newEnd={selected.extraction?.fields.end_date?.value ?? null}
                        extractedTenant={{
                          name: selected.extraction?.tenant_hint.company_name || selected.extraction?.tenant_hint.display_name,
                          companyNumber: selected.extraction?.tenant_hint.company_number,
                          idNumber: selected.extraction?.tenant_hint.id_number,
                          phone: selected.extraction?.tenant_hint.phone,
                          email: selected.extraction?.tenant_hint.email,
                        }}
                        operationKind={importOperationKind}
                        onChange={setMatchDraft}
                      />
                      {effectiveMatch?.tenant_id && catalog ? (
                        <SystemLinkedRecordSummary catalog={catalog} refs={effectiveMatch} />
                      ) : null}
                      <Button type="button" size="sm" variant="outline" onClick={saveMatchOnly}>
                        שמירת בחירות שיוך
                      </Button>
                      <button
                        type="button"
                        className="block text-sm text-primary underline"
                        onClick={() => setShowRawText((v) => !v)}
                      >
                        {showRawText ? 'הסתרת הטקסט הגולמי' : 'הצגת הטקסט הגולמי'}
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
                          onRetryPage={() => void runPageRescan(rawPage)}
                          draft={rawTextDraft}
                          onDraftChange={setRawTextDraft}
                          onSaveText={saveRawText}
                        />
                      ) : null}
                    </div>
                  </details>
                </div>
              ) : null}
              {step === 4 ? (
                <LeaseImportConfirmStep
                  item={selected}
                  match={effectiveMatch}
                  catalog={catalog}
                  pendingFieldCount={pendingCount}
                  existingLease={catalogExistingLease}
                  conflictCount={reviewStats.conflicts}
                  atomicPreviewHe={atomicPreview?.summaryHe ?? null}
                  childrenActions={
                    <>
                      {selected.extraction ? (
                        <LeaseImportBusinessSummary
                          extraction={selected.extraction}
                          match={effectiveMatch}
                          catalog={catalog}
                          audit={agreementAudit}
                          tenantLabel={effectiveMatch?.tenant_label}
                        />
                      ) : null}
                      {(() => {
                        if (!effectiveMatch?.tenant_id || !selected.extraction || !catalog) return null;
                        const proposedContacts = compareTenantContacts(
                          catalog.tenants.find((row) => row.id === effectiveMatch.tenant_id) ?? {
                            id: '',
                            property_id: '',
                            full_name: '',
                          },
                          selected.extraction,
                        ).filter((row) => row.status === 'proposed');
                        if (proposedContacts.length === 0) return null;
                        return (
                          <div className="space-y-2 rounded-xl border border-border p-3">
                            <p className="font-medium">עדכון פרטי קשר — אישור לפי שדה</p>
                            <p className="text-xs text-muted-foreground">
                              אין דריסה אוטומטית של טלפון, דוא״ל או כתובת קיימים.
                            </p>
                            {proposedContacts.map((row) => (
                              <label key={row.field} className="flex items-start gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={approvedContacts.includes(row.field)}
                                  onChange={(e) =>
                                    setApprovedContacts((cur) => {
                                      const next = e.target.checked
                                        ? [...cur, row.field]
                                        : cur.filter((field) => field !== row.field);
                                      updateItem(selected.id, { approvedContactFields: next });
                                      return next;
                                    })
                                  }
                                />
                                <span>
                                  {row.field}: במערכת {row.existing ?? 'ריק'} · מהמסמך {row.extracted ?? 'ריק'}
                                </span>
                              </label>
                            ))}
                          </div>
                        );
                      })()}
                      {rentContradictions.length > 0 ? (
                        <div className="space-y-1 rounded-xl border border-warning/40 bg-warning/10 p-3" data-testid="rent-contradictions">
                          {rentContradictions.map((row) => (
                            <div key={row.kind}>
                              <p className="font-medium">{row.summaryHe}</p>
                              <p className="text-xs text-muted-foreground">{row.sourcesHe.join(' · ')}</p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {applyPlan ? (
                        <div className="space-y-1 rounded-xl border border-primary/30 p-3" data-testid="apply-plan">
                          <p className="font-medium">מה ישתנה</p>
                          <ul className="list-disc space-y-1 ps-5">
                            {applyPlan.stepsHe.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                          <p className="text-muted-foreground">לא ישתנו: {applyPlan.untouchedHe.join(' · ')}.</p>
                          <p className="text-muted-foreground">{saveGateEffective.productionWriteHe}</p>
                        </div>
                      ) : null}
                      <details className="text-muted-foreground">
                        <summary className="cursor-pointer">פרטים מתקדמים</summary>
                        <VersionMetaPanel meta={selected.versionMeta} items={items} />
                      </details>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={previewApply}
                          disabled={!canPreviewApplyToLease(selected.match?.refs.lease_id ?? null)}
                        >
                          תצוגת השינויים
                        </Button>
                        <Button
                          type="button"
                          onClick={applyIsolated}
                          disabled={!saveGateEffective.canSaveBusiness}
                          data-testid="apply-plan-save"
                        >
                          {saveGateEffective.businessButtonHe}
                        </Button>
                        {saveGateEffective.canRetryDocument ? (
                          <Button type="button" variant="outline" onClick={() => void retryStorageSave(selected.id)}>
                            שמירת המסמך המקורי שוב
                          </Button>
                        ) : null}
                        {saveGateEffective.blockedReasonHe ? (
                          <p className="text-sm text-destructive" data-testid="save-block-reason">
                            {saveGateEffective.blockedReasonHe}
                            {saveGateEffective.nextActionHe ? ` ${saveGateEffective.nextActionHe}` : ''}
                          </p>
                        ) : (
                          <p className="text-sm text-muted-foreground">{saveGateEffective.documentStatusHe}</p>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={restoreIsolated}
                          disabled={!isolated || isolated.versions.length < 2}
                        >
                          שחזור גרסה
                        </Button>
                      </div>
                      {isolatedAtomicSummary ? (
                        <p className="text-muted-foreground">{isolatedAtomicSummary}</p>
                      ) : isolated ? (
                        <p className="text-muted-foreground">
                          גרסאות שמורות: {isolated.versions.length}. דמי שכירות מבודדים{' '}
                          {isolated.current.monthly_rent ?? '—'}.
                        </p>
                      ) : null}
                    </>
                  }
                />
              ) : null}

            </>
          )}
      </div>

      {selected || processing ? (
        <div className="sticky bottom-0 z-10 mt-4 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/90">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-wrap gap-2">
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
            {selected && isScanning && step === 2 ? (
              <p className="text-sm text-muted-foreground">הסריקה פעילה — המשך לבדיקה ייפתח בסיום או אחרי עצירה מפורשת.</p>
            ) : null}
            {selected && importReconcile.canReview && step === 2 && !isScanning ? (
              <Button type="button" onClick={saveMatchOverrides}>
                המשך לבדיקת הנתונים
              </Button>
            ) : null}
            {selected && importReconcile.canReview && step === 3 ? (
              <Button type="button" variant="outline" onClick={saveMatchOnly}>
                שמירה כטיוטה
              </Button>
            ) : null}
            {selected && importReconcile.canReview && step === 3 ? (
              <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:items-end" id="review-continue-gate" data-testid="review-continue-gate">
                {reviewGate && !reviewGate.canContinue ? (
                  <div className="text-sm sm:text-end" role="status">
                    <p className="font-medium text-foreground">{reviewGate.blockReasonHe}</p>
                    <p className="flex flex-wrap gap-x-2 text-muted-foreground sm:justify-end">
                      {reviewGate.blockers.map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          className="underline-offset-2 hover:text-foreground hover:underline"
                          title={b.reasonHe}
                          onClick={() => focusReviewBlocker(b.key, b.sourcePage)}
                        >
                          {b.labelHe}
                        </button>
                      ))}
                    </p>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {reviewGate && !reviewGate.canContinue ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const next = reviewGate.blockers[0];
                        if (next) focusReviewBlocker(next.key, next.sourcePage);
                      }}
                    >
                      מעבר לנתון הבא לבדיקה
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    className="min-w-[10rem]"
                    onClick={() => goToStep(4)}
                    disabled={!reviewGate?.canContinue}
                    aria-describedby="review-continue-gate"
                  >
                    המשך לאישור
                  </Button>
                </div>
              </div>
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

function CandidateList({
  title,
  rows,
  onPick,
}: {
  title: string;
  rows: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  onPick: (id: string) => void;
}) {
  return (
    <div className="rounded-xl border border-warning/40 bg-warning/5 p-3">
      <p className="font-medium">{title}</p>
      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="w-full rounded-lg border border-border px-3 py-2 text-start hover:bg-muted"
              onClick={() => onPick(row.id)}
            >
              <span className="font-medium">{row.label}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{row.reasonHe}</span>
            </button>
          </li>
        ))}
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
  propertyCandidates,
  unitCandidates,
  documentNetAreaSqm,
  documentGrossAreaSqm,
  newStart,
  newEnd,
  extractedTenant,
  operationKind,
  onChange,
}: {
  catalog: AiLeaseMatchCatalog | null;
  match: AiLeaseMatchRefs | null;
  draft: Partial<AiLeaseMatchRefs>;
  createTenantProposed?: boolean;
  createUnitProposed?: boolean;
  tenantCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  propertyCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  unitCandidates?: Array<{ id: string; label: string; reasonHe: string; score: number }>;
  documentNetAreaSqm?: number | null;
  documentGrossAreaSqm?: number | null;
  newStart?: string | null;
  newEnd?: string | null;
  extractedTenant?: {
    name?: string | null;
    companyNumber?: string | null;
    idNumber?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  operationKind?: LeaseImportOperationKind;
  onChange: (d: Partial<AiLeaseMatchRefs>) => void;
}) {
  if (!match) return null;
  const properties = catalog?.properties ?? [];
  const selectedPropertyId = 'property_id' in draft ? draft.property_id : match.property_id;
  const units = (catalog?.units ?? []).filter((u) => !selectedPropertyId || u.property_id === selectedPropertyId);
  const tenants = catalog?.tenants ?? [];
  const leases = (catalog?.leases ?? []).filter((l) => !selectedPropertyId || !l.property_id || l.property_id === selectedPropertyId);
  const selectedTenant = tenants.find((t) => t.id === ('tenant_id' in draft ? draft.tenant_id : match.tenant_id));
  const selectedUnit = units.find((u) => u.id === ('unit_id' in draft ? draft.unit_id : match.unit_id));
  const visibleUnitCandidates = (unitCandidates ?? []).filter((candidate) => {
    const unit = catalog?.units.find((row) => row.id === candidate.id);
    return !selectedPropertyId || !unit || unit.property_id === selectedPropertyId;
  });
  const pickProperty = (id: string | null) => {
    const unitId = 'unit_id' in draft ? draft.unit_id : match.unit_id;
    const leaseId = 'lease_id' in draft ? draft.lease_id : match.lease_id;
    const unitStays = !unitId || (catalog?.units ?? []).some((u) => u.id === unitId && u.property_id === id);
    const leaseStays =
      !leaseId || (catalog?.leases ?? []).some((lease) => lease.id === leaseId && (!lease.property_id || lease.property_id === id));
    onChange({
      ...draft,
      property_id: id,
      ...(unitStays ? {} : { unit_id: null, unit_label: null }),
      ...(leaseStays ? {} : { lease_id: null, lease_label: null }),
    });
  };

  return (
    <div className="flex flex-col gap-3 text-sm">
      {propertyCandidates && propertyCandidates.length > 0 ? (
        <CandidateList title="נכסים מוצעים" rows={propertyCandidates} onPick={pickProperty} />
      ) : null}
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
        onChange={pickProperty}
      />
      {selectedPropertyId && !('unit_id' in draft ? draft.unit_id : match.unit_id) && !draft.create_unit && units.length > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="lease-import-unit-hint">
          לא נבחרה יחידה. בחרו מתוך {units.length} היחידות של הנכס — השטח מהחוזה מוצג להשוואה אחרי הבחירה.
        </p>
      ) : null}
      {visibleUnitCandidates.length > 0 ? (
        <CandidateList
          title="יחידות מוצעות"
          rows={visibleUnitCandidates.map((row) => ({
            ...row,
            reasonHe: row.score < 25 ? `${row.reasonHe} · התאמה חלקית` : row.reasonHe,
          }))}
          onPick={(id) => onChange({ ...draft, unit_id: id, create_unit: false })}
        />
      ) : null}
      <LeaseImportUnitPicker
        catalog={catalog}
        propertyId={selectedPropertyId ?? null}
        selectedUnitId={draft.create_unit ? null : (('unit_id' in draft ? draft.unit_id : match.unit_id) ?? null)}
        additionalUnitIds={draft.additional_unit_ids ?? match.additional_unit_ids ?? []}
        allowMultiple
        createLabel={createUnitProposed ? 'יצירת יחידה חדשה' : undefined}
        onCreate={createUnitProposed ? () => onChange({ ...draft, create_unit: true, unit_id: null }) : undefined}
        onSelect={(id) => onChange({ ...draft, unit_id: id, create_unit: false })}
        onAdditionalChange={(ids) => onChange({ ...draft, additional_unit_ids: ids })}
      />
      {selectedUnit ? (
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="text-xs text-muted-foreground">יחידה שנבחרה במערכת</p>
          <p className="font-medium">{selectedUnit.label}</p>
          {documentNetAreaSqm != null &&
          selectedUnit.area_sqm != null &&
          Math.abs(Number(selectedUnit.area_sqm) - Number(documentNetAreaSqm)) >= 3 ? (
            <p className="mt-2 text-xs text-warning">
              שטח נטו במסמך: {documentNetAreaSqm} מ״ר · במערכת: {selectedUnit.area_sqm} מ״ר — נדרש אימות התאמה
            </p>
          ) : null}
          {documentGrossAreaSqm != null && selectedUnit.area_sqm != null ? (
            <p className="mt-1 text-xs text-muted-foreground">שטח ברוטו במסמך: {documentGrossAreaSqm} מ״ר</p>
          ) : null}
        </div>
      ) : null}
      <LeaseImportOccupiedUnitPanel
        catalog={catalog}
        unitId={('unit_id' in draft ? draft.unit_id : match.unit_id) ?? null}
        newTenantLabel={selectedTenant?.full_name ?? extractedTenant?.name}
        newStart={newStart}
        newEnd={newEnd}
        agreedEndDate={draft.agreed_end_date ?? match.agreed_end_date}
        agreedEndApproved={draft.agreed_end_approved ?? match.agreed_end_approved}
        operationKind={operationKind}
        requireAgreedEnd={
          operationKind === 'tenant_replacement' ||
          operationKind === 'future_lease' ||
          operationKind === 'replace_lease' ||
          operationKind === 'agreed_end'
        }
        onAgreedEndDate={(value) => onChange({ ...draft, agreed_end_date: value, agreed_end_approved: false })}
        onAgreedEndApproved={(value, agreedEndDate) =>
          onChange({
            ...draft,
            agreed_end_approved: value,
            agreed_end_date: value ? (agreedEndDate ?? draft.agreed_end_date ?? match.agreed_end_date ?? null) : draft.agreed_end_date,
          })
        }
      />
      <SearchableSelect
        label="שוכר"
        value={('tenant_id' in draft ? draft.tenant_id : match.tenant_id) ?? null}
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
        <CandidateList
          title="שוכרים מוצעים"
          rows={tenantCandidates}
          onPick={(id) => onChange({ ...draft, tenant_id: id, create_tenant: false })}
        />
      ) : null}
      {selectedTenant ? (
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <p className="text-xs text-muted-foreground">שוכר שנבחר במערכת</p>
          <p className="font-medium">{selectedTenant.full_name}</p>
          <p className="text-xs text-muted-foreground">
            {[selectedTenant.phone, selectedTenant.email, selectedTenant.company_number].filter(Boolean).join(' · ') ||
              'אין פרטי קשר שמורים'}
          </p>
          {extractedTenant ? (
            <dl className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">במערכת</dt>
                <dd>{[selectedTenant.full_name, selectedTenant.company_number, selectedTenant.id_number, selectedTenant.phone].filter(Boolean).join(' · ')}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">בחוזה</dt>
                <dd>{[extractedTenant.name, extractedTenant.companyNumber, extractedTenant.idNumber, extractedTenant.phone].filter(Boolean).join(' · ') || 'לא זוהה'}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      ) : null}
      <SearchableSelect
        label="חוזה קיים"
        value={('lease_id' in draft ? draft.lease_id : match.lease_id) ?? null}
        options={leases.map((l) => ({
          id: l.id,
          title: l.label,
          subtitle: [
            l.start_date ? formatIsoDateHe(l.start_date.slice(0, 10)) : null,
            l.end_date ? formatIsoDateHe(l.end_date.slice(0, 10)) : null,
            l.monthly_rent != null ? `${l.monthly_rent} ₪` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }))}
        placeholder="חפשו חוזה קיים או השאירו ריק לחוזה חדש"
        onChange={(id) => onChange({ ...draft, lease_id: id })}
      />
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
