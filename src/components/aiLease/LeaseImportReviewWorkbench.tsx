import { AlertTriangle, ChevronDown } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import {
  buildCatalogPrefillSlice,
  catalogTenantHintValues,
} from '../../lib/aiLease/leaseImportCatalogPrefill';
import { LEASE_IMPORT_FIELD_GROUPS } from '../../lib/aiLease/leaseImportFieldGroups';
import type { TenantHintKey } from '../../lib/aiLease/correctExtractedField';
import {
  buildFinancialSummaryLines,
  buildWorkbenchRows,
  computeWorkbenchStats,
  groupRowsBySection,
  groupSummaryHe,
  shouldGroupOpenDefault,
  type WorkbenchViewMode,
} from '../../lib/aiLease/leaseImportWorkbenchModel';
import type {
  AiLeaseExistingLeaseSnapshot,
  AiLeaseExtractionFields,
  AiLeaseFieldDecisionState,
  AiLeaseMatchRefs,
} from '../../lib/aiLease/types';
import type { AiLeaseQueueItem } from '../../lib/aiLease/mockProcessingPipeline';
import { inferTenantEntityKind, tenantCompanyNumberWarning } from '../../lib/aiLease/tenantHintPresentation';
import { Button } from '../ui/Button';
import { cn } from '../../lib/utils';
import { LeaseImportInlineField } from './LeaseImportInlineField';
import { LeaseImportFieldDecision } from './LeaseImportFieldDecision';
import { buildVatPresentation, VAT_CHARGE_MODE_OPTIONS, vatChargeModeLabelHe } from '../../lib/vatPresentation';
import { isLeaseDateKey } from '../../lib/aiLease/leaseImportDisplayFormat';
import { buildLeaseInferences } from '../../lib/aiLease/leaseInferenceEngine';
import type { LeaseImportOperationKind } from '../../lib/aiLease/leaseImportOperationKind';
import type { FieldReviewState } from '../../lib/aiLease/leaseImportReviewGate';
import type { LeaseImportAgreementAudit } from '../../lib/aiLease/leaseImportAgreementAudit';
import type { LeaseImportSelfAudit } from '../../lib/aiLease/leaseImportSelfAudit';
import { LeaseImportSelfAuditPanel } from './LeaseImportSelfAuditPanel';
import { LeaseImportInferencePanel } from './LeaseImportInferencePanel';
import { LeaseImportSplitPane } from './LeaseImportSplitPane';
import { LeaseImportWorkbenchAnnexSection } from './LeaseImportWorkbenchAnnexSection';
import { LeaseImportWorkbenchExtendedSection } from './LeaseImportWorkbenchExtendedSection';
import { LeasePdfViewer } from './LeasePdfViewer';
import { LeaseImportUnitPicker } from './LeaseImportUnitPicker';

const VAT_OPTION_LABELS = VAT_CHARGE_MODE_OPTIONS.map(vatChargeModeLabelHe);

export function LeaseImportReviewWorkbench({
  item,
  existingLease,
  catalog,
  match,
  selectedFile,
  pageCount,
  highlightPage,
  onPageChange,
  onOpenFullscreen,
  onSaveField,
  onSaveTenantHint,
  onRestoreField,
  fieldReview,
  onRevokeFieldReview,
  selfAudit,
  onAcknowledgeAuditDecision,
  onReparseFromText,
  onRequestOcrRescan,
  showOcrRescanHint,
  reconcileLabels,
  reconcileDecisions,
  onReconcileDecision,
  firstIssueRef,
  importOperationKind,
  reviewCenter,
  documentActions,
  onSelectUnit,
}: {
  item: AiLeaseQueueItem;
  existingLease?: AiLeaseExistingLeaseSnapshot | null;
  catalog: AiLeaseMatchCatalog | null;
  match: AiLeaseMatchRefs | null;
  selectedFile: File | null;
  pageCount: number;
  highlightPage: number;
  onPageChange: (page: number) => void;
  onOpenFullscreen: () => void;
  onSaveField: (key: keyof AiLeaseExtractionFields, raw: string) => void;
  onSaveTenantHint: (key: TenantHintKey, raw: string) => void;
  onRestoreField?: (key: keyof AiLeaseExtractionFields) => void;
  fieldReview?: FieldReviewState;
  onRevokeFieldReview?: (key: string) => void;
  selfAudit?: LeaseImportSelfAudit | LeaseImportAgreementAudit | null;
  onAcknowledgeAuditDecision?: (auditId: string) => void;
  onReparseFromText?: () => void;
  onRequestOcrRescan?: () => void;
  showOcrRescanHint?: boolean;
  reconcileLabels?: Record<string, string>;
  reconcileDecisions?: Record<string, AiLeaseFieldDecisionState>;
  onReconcileDecision?: (field: string, d: AiLeaseFieldDecisionState) => void;
  firstIssueRef?: React.RefObject<HTMLDivElement>;
  importOperationKind?: LeaseImportOperationKind;
  /** Action-first review center; when present, the full field list folds under "all contract details". */
  reviewCenter?: React.ReactNode;
  /** Scan actions shown above the document viewer. */
  documentActions?: React.ReactNode;
  onSelectUnit?: (unitId: string) => void;
}) {
  const [viewMode, setViewMode] = useState<WorkbenchViewMode>('focus');
  const extraction = item.extraction;
  const catalogSlice = useMemo(
    () => buildCatalogPrefillSlice(catalog, match),
    [catalog, match],
  );

  const rows = useMemo(() => {
    if (!extraction) return [];
    return buildWorkbenchRows({
      extraction,
      existingLease,
      catalogSlice,
      operationKind: importOperationKind,
      documentText: item.documentText,
    });
  }, [catalogSlice, existingLease, extraction, importOperationKind, item.documentText]);

  const inferences = useMemo(
    () => (extraction ? buildLeaseInferences(extraction, catalogSlice) : []),
    [catalogSlice, extraction],
  );

  const stats = useMemo(() => computeWorkbenchStats(rows, viewMode), [rows, viewMode]);
  const byGroup = useMemo(() => groupRowsBySection(rows), [rows]);
  const financialLines = useMemo(
    () => (extraction ? buildFinancialSummaryLines(extraction) : []),
    [extraction],
  );
  const vatBlock = useMemo(
    () => (extraction ? buildVatPresentation(extraction.fields) : null),
    [extraction],
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [allDetailsOpen, setAllDetailsOpen] = useState(false);
  const isOpen = useCallback(
    (groupId: string, visible: ReturnType<typeof groupSummaryHe>['visible'], reviewCount: number) => {
      if (openGroups[groupId] != null) return openGroups[groupId];
      return shouldGroupOpenDefault(groupId, visible, reviewCount, viewMode);
    },
    [openGroups, viewMode],
  );

  const setAllGroups = (open: boolean) => {
    const next: Record<string, boolean> = { tenant: open, extended: open };
    for (const g of LEASE_IMPORT_FIELD_GROUPS) {
      next[g.id] = open;
    }
    setOpenGroups(next);
    setAllDetailsOpen(open);
    requestAnimationFrame(() => {
      document
        .querySelectorAll<HTMLDetailsElement>(
          '[data-testid="lease-import-data-pane"] details, [data-testid="lease-import-data-pane-mobile"] details',
        )
        .forEach((el) => {
          el.open = open;
        });
    });
  };

  if (!extraction) return null;

  const review = fieldReview ?? {};

  const kind = inferTenantEntityKind(extraction.tenant_hint);
  const catalogTenant = catalogTenantHintValues(catalogSlice);
  const tenantFields: Array<{ key: TenantHintKey; label: string; catalog?: string }> =
    kind === 'company'
      ? [
          { key: 'display_name', label: 'שם החברה', catalog: catalogTenant.display_name },
          { key: 'company_number', label: 'ח.פ.', catalog: catalogTenant.company_number },
          { key: 'contact_name', label: 'איש קשר', catalog: catalogTenant.contact_name },
          { key: 'signatory_name', label: 'מורשה חתימה' },
          { key: 'phone', label: 'טלפון', catalog: catalogTenant.phone },
          { key: 'email', label: 'דוא״ל', catalog: catalogTenant.email },
        ]
      : [
          { key: 'display_name', label: 'שם השוכר', catalog: catalogTenant.display_name },
          { key: 'id_number', label: 'ת.ז.', catalog: catalogTenant.id_number },
          { key: 'phone', label: 'טלפון', catalog: catalogTenant.phone },
          { key: 'email', label: 'דוא״ל', catalog: catalogTenant.email },
        ];

  const visibleTenantFields = tenantFields.filter((f) => {
    const doc = String(extraction.tenant_hint[f.key] ?? '').trim();
    const cat = f.catalog?.trim();
    if (viewMode === 'focus') return doc || cat || f.key === 'display_name' || f.key === 'company_number';
    if (viewMode === 'all') return doc || cat;
    return true;
  });

  const fieldOriginalRestore = (key: keyof AiLeaseExtractionFields) => {
    const f = extraction.fields[key];
    if (!f || typeof f !== 'object' || !('value' in f)) return undefined;
    const orig =
      'original_value' in f && f.original_value != null && f.original_value !== '' ? f.original_value : null;
    if (orig == null) return undefined;
    const same = f.value != null && String(f.value) === String(orig);
    return same || f.value_kind !== 'corrected' ? undefined : () => onRestoreField?.(key);
  };

  const details = (
    <div className="space-y-3 text-[15px]">
      {reviewCenter ? null : <div className="rounded-lg border border-border/80 bg-muted/10 p-3 text-sm">
        <p className="font-medium text-foreground">סיכום איכות הסריקה</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <StatPill label="זוהו במסמך" value={stats.identifiedFromDocument} />
          <StatPill label="מהמערכת" value={stats.filledFromSystem} variant="muted" />
          <StatPill label="סתירות" value={stats.conflicts} variant={stats.conflicts ? 'warn' : 'muted'} />
          <StatPill label="החלטות נדרשות" value={stats.needsReview} variant={stats.needsReview ? 'warn' : 'muted'} />
          {stats.missingCritical > 0 ? (
            <StatPill label="קריטיים חסרים" value={stats.missingCritical} variant="bad" />
          ) : null}
        </div>
        {stats.missingCritical > 0 ? (
          <p className="mt-2 text-muted-foreground">
            {stats.missingCritical} שדות קריטיים דורשים אימות לפני אישור — שדות אופציונליים ריקים אינם חוסמים.
          </p>
        ) : null}
      </div>}

      {!extraction.fields.unit_number?.value && match?.property_id && !match.unit_id && onSelectUnit ? (
        <section className="rounded-lg border border-border/80 p-3">
          <h3 className="text-sm font-semibold">שיוך יחידה מהמערכת</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            מספר יחידה פנימי לא מופיע בחוזה. בחרו יחידה קיימת בנכס — המקור יישאר מהמערכת, לא מהמסמך.
          </p>
          <div className="mt-2">
            <LeaseImportUnitPicker
              catalog={catalog}
              propertyId={match.property_id}
              selectedUnitId={match.unit_id}
              onSelect={(unitId) => {
                if (unitId) onSelectUnit(unitId);
              }}
            />
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={viewMode === 'focus' ? 'default' : 'outline'}
          onClick={() => setViewMode('focus')}
        >
          ממוקד
        </Button>
        <Button type="button" size="sm" variant={viewMode === 'all' ? 'default' : 'outline'} onClick={() => setViewMode('all')}>
          הצגת כל פרטי החוזה
        </Button>
        <Button
          type="button"
          size="sm"
          variant={viewMode === 'advanced' ? 'default' : 'outline'}
          onClick={() => setViewMode('advanced')}
        >
          הוספת מידע נוסף
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAllGroups(true)}>
          פתיחת הכל
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAllGroups(false)}>
          סגירת הכל
        </Button>
      </div>

      {showOcrRescanHint ? (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 text-warning" />
          <div className="flex-1">
            <p className="font-medium">ניתן לעבד מחדש את הטקסט השמור</p>
            <p className="text-muted-foreground">
              כשהטקסט במסמך כבר קריא, עדיף לנתח אותו מחדש בלי לסרוק שוב. סריקה חדשה רק אם הקריאה עצמה חלשה.
            </p>
          </div>
          <div className="flex gap-2">
            {onReparseFromText ? (
              <Button type="button" size="sm" variant="outline" onClick={onReparseFromText}>
                עיבוד מחדש
              </Button>
            ) : null}
            {onRequestOcrRescan ? (
              <Button type="button" size="sm" onClick={onRequestOcrRescan}>
                סריקה מחדש
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {stats.missingCritical > 0 ? <div ref={firstIssueRef} className="h-0 w-full scroll-mt-24" aria-hidden /> : null}

      {vatBlock ? (
        <section className="rounded-lg border border-border/80 p-3">
          <h3 className="text-base font-semibold">סיכום מע״מ</h3>
          <ul className="mt-2 space-y-1 text-sm">
            <li className="flex justify-between gap-2">
              <span className="text-muted-foreground">אופן חיוב</span>
              <span>{vatBlock.chargeModeLabelHe}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-muted-foreground">שיעור</span>
              <span>{vatBlock.rateLabelHe}</span>
            </li>
            {vatBlock.rentNet != null ? (
              <li className="flex justify-between gap-2">
                <span className="text-muted-foreground">לפני מע״מ</span>
                <span>₪{vatBlock.rentNet.toLocaleString('he-IL')}</span>
              </li>
            ) : null}
            {vatBlock.vatAmount != null ? (
              <li className="flex justify-between gap-2">
                <span className="text-muted-foreground">סכום מע״מ</span>
                <span>₪{vatBlock.vatAmount.toLocaleString('he-IL')}</span>
              </li>
            ) : null}
            {vatBlock.rentGross != null ? (
              <li className="flex justify-between gap-2">
                <span className="text-muted-foreground">כולל מע״מ</span>
                <span>₪{vatBlock.rentGross.toLocaleString('he-IL')}</span>
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      <LeaseImportInferencePanel lines={inferences} />

      {financialLines.length > 0 ? (
        <section className="rounded-lg border border-border/80 p-3">
          <h3 className="text-base font-semibold">תנאים כספיים</h3>
          <ul className="mt-2 space-y-1.5">
            {financialLines.map((line) => (
              <li key={line.label} className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">{line.label}</span>
                <span>
                  {line.value}
                  {line.source === 'inferred' ? (
                    <span className="ms-1 text-xs text-warning">(מחושב — לא סופי)</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details
        className="rounded-lg border border-border/80 p-2"
        open={openGroups.tenant ?? false}
        onToggle={(e) => {
          const el = e.currentTarget;
          setOpenGroups((prev) => ({ ...prev, tenant: el.open }));
        }}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1">
          <span className="text-base font-semibold">פרטי השוכר</span>
          <span className="text-xs text-muted-foreground">אין פעולות נדרשות</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </summary>
        <div className="mt-2 border-t border-border/60 pt-2">
        {tenantCompanyNumberWarning(extraction.tenant_hint) ? (
          <p className="mt-1 text-sm text-warning">{tenantCompanyNumberWarning(extraction.tenant_hint)}</p>
        ) : null}
        <div className="mt-2 space-y-1">
          {visibleTenantFields.map((f) => {
            const doc = String(extraction.tenant_hint[f.key] ?? '').trim();
            const val = doc || f.catalog || '—';
            const source = doc ? 'document' : f.catalog ? 'system' : 'missing';
            return (
              <LeaseImportInlineField
                key={f.key}
                label={f.label}
                value={val}
                source={source}
                sourcePage={undefined}
                reviewApproved={review[`tenant.${f.key}`]?.status === 'confirmed'}
                onRevokeApproval={
                  onRevokeFieldReview && review[`tenant.${f.key}`]?.status === 'confirmed'
                    ? () => onRevokeFieldReview(`tenant.${f.key}`)
                    : undefined
                }
                onSave={(raw) => onSaveTenantHint(f.key, raw)}
              />
            );
          })}
        </div>
        </div>
      </details>

      {LEASE_IMPORT_FIELD_GROUPS.filter((g) => g.id !== 'tenant').map((group) => {
        const sectionRows = byGroup.get(group.id) ?? [];
        const { visible, reviewCount, hidden, summaryLine } = groupSummaryHe(group.id, sectionRows, viewMode);
        if (hidden) return null;
        const open = isOpen(group.id, visible, reviewCount);
        return (
          <details
            key={group.id}
            open={open}
            className="rounded-lg border border-border/80 p-2"
            onToggle={(e) => {
              const el = e.currentTarget;
              setOpenGroups((prev) => ({ ...prev, [group.id]: el.open }));
            }}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1">
              <span className="text-base font-semibold">{group.titleHe}</span>
              <span className="text-xs text-muted-foreground">{summaryLine}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            </summary>
            <div className="mt-2 space-y-0.5 border-t border-border/60 pt-2">
              {visible.map((row) => (
                <LeaseImportInlineField
                  key={row.key}
                  label={row.labelHe}
                  value={row.displayValue}
                  source={
                    row.hasDocumentValue
                      ? row.source
                      : row.catalogSystemValue
                        ? 'system'
                        : row.source
                  }
                  conflict={row.conflict}
                  needsReview={row.tier === 'C'}
                  compareDocument={row.conflict ? row.documentValue : undefined}
                  compareSystem={row.conflict ? row.systemValue : undefined}
                  retainedFrom={row.retainedFrom}
                  alternateValues={row.alternateValues}
                  correctionHistory={row.correctionHistory}
                  sourcePage={row.sourcePage}
                  sourceSnippet={row.sourceSnippet}
                  sourceClause={row.sourceClause}
                  inferenceNote={
                    row.source === 'inferred' && row.sourceSnippet ? row.sourceSnippet : undefined
                  }
                  onSourceClick={
                    row.sourcePage ? () => onPageChange(row.sourcePage!) : undefined
                  }
                  options={row.key === 'vat_display' ? VAT_OPTION_LABELS : undefined}
                  placeholder={isLeaseDateKey(row.key) ? 'DD.MM.YYYY' : undefined}
                  reviewApproved={review[row.key]?.status === 'confirmed'}
                  onRevokeApproval={
                    onRevokeFieldReview && review[row.key]?.status === 'confirmed'
                      ? () => onRevokeFieldReview(row.key)
                      : undefined
                  }
                  onRestoreOriginal={fieldOriginalRestore(row.key)}
                  onSave={(raw) => onSaveField(row.key, raw)}
                />
              ))}
            </div>
          </details>
        );
      })}

      {existingLease ? (
        <LeaseImportWorkbenchAnnexSection
          extraction={extraction}
          existing={existingLease}
          onShowPage={onPageChange}
        />
      ) : null}

      <LeaseImportWorkbenchExtendedSection
        extraction={extraction}
        viewMode={viewMode}
        onShowPage={onPageChange}
        forceClosed={openGroups.extended === false}
      />

      {!reviewCenter && reconcileLabels && onReconcileDecision && item.reconcile && item.reconcile.items.length > 0 ? (
        <details className="rounded-lg border border-border/80 p-2" open={false}>
          <summary className="cursor-pointer text-base font-semibold">החלטות לחוזה קיים</summary>
          <div className="mt-2 space-y-2 text-sm">
            {item.reconcile.items
              .filter((it) => it.status !== 'unchanged' && it.status !== 'missing_in_extraction')
              .map((it) => (
                <LeaseImportFieldDecision
                  key={it.field}
                  label={reconcileLabels[it.field] ?? it.field}
                  documentValue={String(it.extractedValue ?? '—')}
                  systemValue={String(it.existingValue ?? '—')}
                  value={reconcileDecisions?.[it.field] ?? 'pending'}
                  onChange={(d) => onReconcileDecision(it.field, d)}
                />
              ))}
          </div>
        </details>
      ) : null}
    </div>
  );

  const dataPane = reviewCenter ? (
    <div className="space-y-4">
      <LeaseImportSelfAuditPanel
        audit={selfAudit ?? null}
        fieldReview={review}
        onAcknowledgeDecision={onAcknowledgeAuditDecision}
      />
      {reviewCenter}
      <details
        className="rounded-xl border border-border/80 px-4 py-3"
        data-testid="lease-all-details"
        open={allDetailsOpen}
        onToggle={(e) => setAllDetailsOpen(e.currentTarget.open)}
      >
        <summary className="cursor-pointer text-base font-medium">כל פרטי החוזה</summary>
        <div className="mt-3">{details}</div>
      </details>
    </div>
  ) : (
    details
  );

  const docPane = (
    <div className="space-y-2">
      <div className="hidden lg:block">{documentActions}</div>
      <LeasePdfViewer
        panel
        file={selectedFile}
        page={highlightPage}
        pageCount={pageCount}
        fallbackText={item.documentText}
        onPageChange={onPageChange}
        onOpenFullscreen={onOpenFullscreen}
      />
    </div>
  );

  return <LeaseImportSplitPane data={dataPane} document={docPane} toolbar={documentActions} />;
}

function StatPill({
  label,
  value,
  variant = 'muted',
}: {
  label: string;
  value: number;
  variant?: 'muted' | 'warn' | 'bad';
}) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1',
        variant === 'warn' && value > 0 && 'bg-warning/15 text-warning',
        variant === 'bad' && value > 0 && 'bg-destructive/15 text-destructive',
        (variant === 'muted' || value === 0) && 'bg-muted text-muted-foreground',
      )}
    >
      {label}: <strong className="text-foreground">{value}</strong>
    </span>
  );
}
