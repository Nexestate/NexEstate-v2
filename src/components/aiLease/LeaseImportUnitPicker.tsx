import { useMemo, useState } from 'react';
import type { AiLeaseMatchCatalog } from '../../lib/aiLease/liveMatchCatalog';
import { describeUnitOccupancy, occupancyLabelHe, type UnitOccupancyKind } from '../../lib/aiLease/leaseUnitOccupancy';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { searchRecords } from '../../lib/searchMatch';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';

type FilterId = 'all' | UnitOccupancyKind;

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'all', label: 'הכל' },
  { id: 'vacant', label: 'פנויות' },
  { id: 'occupied', label: 'תפוסות' },
  { id: 'ending', label: 'לקראת סיום' },
  { id: 'future', label: 'חוזים עתידיים' },
];

const PAGE_SIZE = 40;

type Props = {
  catalog: AiLeaseMatchCatalog | null;
  propertyId: string | null;
  selectedUnitId: string | null;
  additionalUnitIds?: string[];
  allowMultiple?: boolean;
  createLabel?: string;
  onSelect: (unitId: string | null) => void;
  onAdditionalChange?: (ids: string[]) => void;
  onCreate?: () => void;
};

export function LeaseImportUnitPicker({
  catalog,
  propertyId,
  selectedUnitId,
  additionalUnitIds = [],
  allowMultiple = false,
  createLabel,
  onSelect,
  onAdditionalChange,
  onCreate,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [multi, setMulti] = useState(additionalUnitIds.length > 0);

  const units = useMemo(
    () => (catalog?.units ?? []).filter((unit) => !propertyId || unit.property_id === propertyId),
    [catalog?.units, propertyId],
  );
  const rows = useMemo(() => {
    return units.map((unit) => {
      const occupancy = describeUnitOccupancy(unit, catalog?.leases ?? [], catalog?.tenants ?? []);
      return {
        unit,
        occupancy,
        search: {
          id: unit.id,
          title: unit.label,
          subtitle: [unit.unit_number, unit.floor != null ? `קומה ${unit.floor}` : null, occupancy.tenantLabel]
            .filter(Boolean)
            .join(' · '),
          keywords: [unit.unit_number, occupancy.tenantLabel, unit.floor != null ? String(unit.floor) : null],
        },
      };
    });
  }, [catalog?.leases, catalog?.tenants, units]);

  const filtered = useMemo(() => {
    const searched = query.trim()
      ? new Set(searchRecords(rows.map((row) => row.search), query, rows.length).map((row) => row.id))
      : null;
    return rows.filter((row) => {
      if (searched && !searched.has(row.unit.id)) return false;
      if (filter === 'all') return true;
      if (filter === 'occupied') return row.occupancy.kind === 'occupied' || row.occupancy.kind === 'holdover';
      return row.occupancy.kind === filter;
    });
  }, [filter, query, rows]);

  const selected = rows.find((row) => row.unit.id === selectedUnitId) ?? null;
  const shown = filtered.slice(0, visible);

  return (
    <section className="rounded-xl border border-border/80 p-3" data-testid="lease-import-unit-picker">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">בחירת יחידה</h3>
        {selectedUnitId ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onSelect(null)}>
            ניקוי בחירה
          </Button>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        השיוך נשמר לפי מזהה פנימי. שם היחידה יכול להשתנות בלי לפגוע בחוזה.
      </p>
      <label className="mt-2 block text-xs text-muted-foreground" htmlFor="lease-unit-search">
        חיפוש לפי שם, מספר, קומה או שוכר
      </label>
      <input
        id="lease-unit-search"
        className="mt-1 h-10 w-full rounded-lg border border-border bg-input px-3 text-sm"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setVisible(PAGE_SIZE);
        }}
        placeholder="חפשו יחידה"
      />
      <div className="mt-2 flex flex-wrap gap-1">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs',
              filter === item.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground',
            )}
            onClick={() => {
              setFilter(item.id);
              setVisible(PAGE_SIZE);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {selected ? (
        <p className="mt-2 rounded-lg bg-muted/30 px-3 py-2 text-sm" data-testid="lease-import-selected-unit">
          נבחרה: {selected.unit.label}
          {selected.occupancy.tenantLabel ? ` · ${selected.occupancy.tenantLabel}` : ''}
          {selected.unit.area_sqm != null ? ` · ${selected.unit.area_sqm} מ״ר` : ''}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">לא נבחרה יחידה. אפשר לבחור גם יחידה תפוסה.</p>
      )}
      <ul className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-border/70" data-testid="lease-import-unit-list">
        {shown.length === 0 ? (
          <li className="px-3 py-3 text-sm text-muted-foreground">אין יחידות התואמות לחיפוש.</li>
        ) : (
          shown.map((row) => {
            const active = row.unit.id === selectedUnitId;
            return (
              <li key={row.unit.id}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full flex-col gap-0.5 border-b border-border/50 px-3 py-2 text-start text-sm last:border-b-0',
                    active ? 'bg-primary/10' : 'hover:bg-muted/40',
                  )}
                  onClick={() => onSelect(row.unit.id)}
                >
                  <span className="font-medium">{row.unit.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      row.unit.unit_number,
                      row.unit.floor != null ? `קומה ${row.unit.floor}` : null,
                      row.unit.area_sqm != null ? `${row.unit.area_sqm} מ״ר` : null,
                      occupancyLabelHe(row.occupancy.kind),
                      row.occupancy.tenantLabel,
                      row.occupancy.currentLeaseEnd ? `סיום ${formatBusinessDate(row.occupancy.currentLeaseEnd)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
      {filtered.length > visible ? (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setVisible((n) => n + PAGE_SIZE)}>
          הצגת עוד יחידות ({filtered.length - visible})
        </Button>
      ) : null}
      {createLabel && onCreate ? (
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onCreate}>
          {createLabel}
        </Button>
      ) : null}
      {allowMultiple && units.length > 1 ? (
        <div className="mt-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={multi}
              onChange={(event) => {
                setMulti(event.target.checked);
                if (!event.target.checked) onAdditionalChange?.([]);
              }}
            />
            החוזה חל על יותר מיחידה אחת
          </label>
          {multi ? (
            <ul className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-border/70">
              {filtered
                .filter((row) => row.unit.id !== selectedUnitId)
                .map((row) => {
                  const checked = additionalUnitIds.includes(row.unit.id);
                  return (
                    <li key={row.unit.id}>
                      <label className="flex items-center gap-2 px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            const next = event.target.checked
                              ? [...additionalUnitIds, row.unit.id]
                              : additionalUnitIds.filter((id) => id !== row.unit.id);
                            onAdditionalChange?.(next);
                          }}
                        />
                        <span>{row.unit.label}</span>
                      </label>
                    </li>
                  );
                })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
