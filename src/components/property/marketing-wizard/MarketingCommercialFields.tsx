import { Input } from '../../ui/Input';
import type {
  CommercialOfficeAttrs,
  CommercialStoreAttrs,
  IndustrialAttrs,
  IncomePropertyAttrs,
  MarketingListingAttributes,
  PlotAttrs,
  TriState,
} from '../../../lib/marketingListingAttributes';

type Props = {
  attrs: MarketingListingAttributes;
  onPatch: (patch: Partial<MarketingListingAttributes>) => void;
  disabled?: boolean;
};

function TriToggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: TriState;
  onChange: (v: TriState) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['', 'לא צוין'],
            ['yes', 'כן'],
            ['no', 'לא'],
          ] as const
        ).map(([key, text]) => (
          <button
            key={key || 'unset'}
            type="button"
            disabled={disabled}
            className={`rounded-lg border px-3 py-1.5 text-xs ${
              (key === 'yes' && value === true) ||
              (key === 'no' && value === false) ||
              (key === '' && value === undefined)
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border'
            }`}
            onClick={() => onChange(key === 'yes' ? true : key === 'no' ? false : undefined)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function num(
  v: number | undefined,
): string {
  return v != null ? String(v) : '';
}

export function MarketingCommercialFields({ attrs, onPatch, disabled }: Props) {
  const subtype = attrs.subtype;
  const office = attrs.commercialOffice ?? {};
  const store = attrs.commercialStore ?? {};
  const ind = attrs.industrial ?? {};
  const plot = attrs.plot ?? {};
  const income = attrs.income ?? {};

  const setOffice = (patch: Partial<CommercialOfficeAttrs>) =>
    onPatch({ commercialOffice: { ...office, ...patch } });
  const setStore = (patch: Partial<CommercialStoreAttrs>) =>
    onPatch({ commercialStore: { ...store, ...patch } });
  const setInd = (patch: Partial<IndustrialAttrs>) => onPatch({ industrial: { ...ind, ...patch } });
  const setPlot = (patch: Partial<PlotAttrs>) => onPatch({ plot: { ...plot, ...patch } });
  const setIncome = (patch: Partial<IncomePropertyAttrs>) =>
    onPatch({ income: { ...income, ...patch } });

  if (subtype === 'office' || subtype === 'office_tower') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="חדרי עבודה"
          value={num(office.workRooms)}
          disabled={disabled}
          onChange={(e) => setOffice({ workRooms: e.target.value ? Number(e.target.value) : undefined })}
        />
        <Input
          label="עמדות עבודה"
          value={num(office.workstations)}
          disabled={disabled}
          onChange={(e) =>
            setOffice({ workstations: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="מקומות חניה ייעודיים"
          value={num(office.parkingSpaces)}
          disabled={disabled}
          onChange={(e) =>
            setOffice({ parkingSpaces: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="דמי ניהול חודשיים (₪)"
          value={num(office.managementFeeMonthly)}
          disabled={disabled}
          onChange={(e) =>
            setOffice({
              managementFeeMonthly: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        />
        <TriToggle
          label="חדר ישיבות"
          value={office.meetingRoom}
          disabled={disabled}
          onChange={(meetingRoom) => setOffice({ meetingRoom })}
        />
        <TriToggle
          label="חלל פתוח"
          value={office.openSpace}
          disabled={disabled}
          onChange={(openSpace) => setOffice({ openSpace })}
        />
        <TriToggle
          label="מטבחון"
          value={office.kitchenette}
          disabled={disabled}
          onChange={(kitchenette) => setOffice({ kitchenette })}
        />
      </div>
    );
  }

  if (subtype === 'store' || subtype === 'commercial_space') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="שטח מסחרי (מ״ר)"
          value={num(store.retailAreaSqm)}
          disabled={disabled}
          onChange={(e) =>
            setStore({ retailAreaSqm: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="חזית למטרים"
          value={num(store.storefrontMeters)}
          disabled={disabled}
          onChange={(e) =>
            setStore({ storefrontMeters: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="שטח מחסן אחורי (מ״ר)"
          value={num(store.storageAreaSqm)}
          disabled={disabled}
          onChange={(e) =>
            setStore({ storageAreaSqm: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <TriToggle
          label="חלון ראווה"
          value={store.displayWindow}
          disabled={disabled}
          onChange={(displayWindow) => setStore({ displayWindow })}
        />
        <TriToggle
          label="כניסה מהרחוב"
          value={store.streetEntrance}
          disabled={disabled}
          onChange={(streetEntrance) => setStore({ streetEntrance })}
        />
        <TriToggle
          label="גלריה / מפלס נוסף"
          value={store.galleryLevel}
          disabled={disabled}
          onChange={(galleryLevel) => setStore({ galleryLevel })}
        />
      </div>
    );
  }

  if (subtype === 'clinic') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="חדרי טיפול"
          value={num(office.workRooms)}
          disabled={disabled}
          onChange={(e) => setOffice({ workRooms: e.target.value ? Number(e.target.value) : undefined })}
        />
        <Input
          label="שטח קבלה (מ״ר)"
          value={num(store.retailAreaSqm)}
          disabled={disabled}
          onChange={(e) =>
            setStore({ retailAreaSqm: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <TriToggle
          label="כניסה נפרדת למטופלים"
          value={office.openSpace}
          disabled={disabled}
          onChange={(openSpace) => setOffice({ openSpace })}
        />
        <TriToggle
          label="נגישות מלאה"
          value={store.streetEntrance}
          disabled={disabled}
          onChange={(streetEntrance) => setStore({ streetEntrance })}
        />
        <TriToggle
          label="חניה ייעודית"
          value={office.meetingRoom}
          disabled={disabled}
          onChange={(meetingRoom) => setOffice({ meetingRoom })}
        />
      </div>
    );
  }

  if (subtype === 'warehouse' || subtype === 'logistics' || subtype === 'industrial') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="גובה תקרה (מ׳)"
          value={num(ind.ceilingHeightM)}
          disabled={disabled}
          onChange={(e) =>
            setInd({ ceilingHeightM: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="שטח אחסון (מ״ר)"
          value={num(ind.storageAreaSqm)}
          disabled={disabled}
          onChange={(e) =>
            setInd({ storageAreaSqm: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <TriToggle
          label="גישה למשאית"
          value={ind.truckAccess}
          disabled={disabled}
          onChange={(truckAccess) => setInd({ truckAccess })}
        />
        <TriToggle
          label="רמפת פריקה"
          value={ind.loadingDock}
          disabled={disabled}
          onChange={(loadingDock) => setInd({ loadingDock })}
        />
        <TriToggle
          label="חשמל תלת־פאזי"
          value={ind.threePhasePower}
          disabled={disabled}
          onChange={(threePhasePower) => setInd({ threePhasePower })}
        />
        <TriToggle
          label="מעלית משא"
          value={ind.freightElevator}
          disabled={disabled}
          onChange={(freightElevator) => setInd({ freightElevator })}
        />
      </div>
    );
  }

  if (subtype === 'plot') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="שטח קרקע (מ״ר)"
          value={num(plot.landAreaSqm)}
          disabled={disabled}
          onChange={(e) =>
            setPlot({ landAreaSqm: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="ייעוד (לפי בעל הנכס)"
          value={plot.zoningReported ?? ''}
          disabled={disabled}
          onChange={(e) => setPlot({ zoningReported: e.target.value || undefined })}
        />
        <Input
          label="זכויות בנייה (מדווח)"
          value={plot.buildingRightsReported ?? ''}
          disabled={disabled}
          onChange={(e) => setPlot({ buildingRightsReported: e.target.value || undefined })}
        />
        <Input
          label="תשתיות (מדווח)"
          value={plot.utilitiesReported ?? ''}
          disabled={disabled}
          onChange={(e) => setPlot({ utilitiesReported: e.target.value || undefined })}
        />
        <Input
          className="sm:col-span-2"
          label="סטטוס תכנון (מדווח)"
          value={plot.planningStatusReported ?? ''}
          disabled={disabled}
          onChange={(e) => setPlot({ planningStatusReported: e.target.value || undefined })}
        />
      </div>
    );
  }

  if (subtype === 'income_property') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="הכנסה חודשית מדווחת (₪)"
          value={num(income.monthlyIncomeReported)}
          disabled={disabled}
          onChange={(e) =>
            setIncome({
              monthlyIncomeReported: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        />
        <Input
          label="הכנסה שנתית מדווחת (₪)"
          value={num(income.annualIncomeReported)}
          disabled={disabled}
          onChange={(e) =>
            setIncome({
              annualIncomeReported: e.target.value ? Number(e.target.value) : undefined,
            })
          }
        />
        <Input
          label="תשואה ברוטו (%)"
          value={num(income.grossYieldPercent)}
          disabled={disabled}
          onChange={(e) =>
            setIncome({ grossYieldPercent: e.target.value ? Number(e.target.value) : undefined })
          }
        />
        <Input
          label="תפוסה (מדווח)"
          value={income.occupancyReported ?? ''}
          disabled={disabled}
          onChange={(e) => setIncome({ occupancyReported: e.target.value || undefined })}
        />
      </div>
    );
  }

  return (
    <p className="text-sm text-muted-foreground">אין שדות מסחריים נוספים לסוג נכס זה.</p>
  );
}