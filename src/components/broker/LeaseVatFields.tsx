import { useId } from 'react';
import {
  displayRentAmount,
  rentDisplayModeLabel,
  rentPreviewPair,
  rentStoredBasisLabel,
  currentStandardVatRateIl,
  type RentAmountBasis,
} from '../../lib/rentVat';
import { formatCurrency } from '../../lib/utils';
import { Input } from '../ui/Input';

type LeaseVatFieldsProps = {
  monthlyRent: string;
  includeVat: boolean;
  onIncludeVatChange: (value: boolean) => void;
  amountIncludesVat: boolean;
  onAmountIncludesVatChange: (value: boolean) => void;
  vatRate: string;
  onVatRateChange: (value: string) => void;
  vatRateError?: string;
  /** Stored basis is `unknown`: require an explicit choice instead of pre-filling one. */
  basisUnverified?: boolean;
  /** The user has explicitly chosen a basis for an unverified lease in this form. */
  basisConfirmed?: boolean;
};

function termsForPreview(
  includeVat: boolean,
  vatRate: string,
  amountIncludesVat: boolean,
): { includeVat: boolean; vatRate: number; rentBasis: RentAmountBasis } {
  if (!includeVat) {
    return { includeVat: false, vatRate: currentStandardVatRateIl(), rentBasis: 'gross' };
  }
  const rate = Number(vatRate) || currentStandardVatRateIl();
  return {
    includeVat: true,
    vatRate: rate,
    rentBasis: amountIncludesVat ? 'gross' : 'net',
  };
}

export function RentAmountPreview({
  monthlyRent,
  includeVat,
  amountIncludesVat,
  vatRate,
}: {
  monthlyRent: string;
  includeVat: boolean;
  amountIncludesVat: boolean;
  vatRate: string;
}) {
  const parsed = Number(monthlyRent);
  if (!monthlyRent.trim() || !Number.isFinite(parsed) || parsed <= 0) return null;

  const terms = termsForPreview(includeVat, vatRate, amountIncludesVat);
  const pair = rentPreviewPair(parsed, terms);

  return (
    <div className="rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
      <p>
        <span className="font-medium text-foreground">תצוגה מחושבת: </span>
        כולל מע״מ {formatCurrency(pair.includingVat)} · ללא מע״מ {formatCurrency(pair.excludingVat)}
      </p>
      <p className="mt-1">
        הסכום בטופס נשמר כפי שהוזן ({rentStoredBasisLabel(terms.rentBasis)}). מתג הדשבורד משנה תצוגה בלבד.
      </p>
    </div>
  );
}

export function LeaseVatFields({
  monthlyRent,
  includeVat,
  onIncludeVatChange,
  amountIncludesVat,
  onAmountIncludesVatChange,
  vatRate,
  onVatRateChange,
  vatRateError,
  basisUnverified = false,
  basisConfirmed = false,
}: LeaseVatFieldsProps) {
  const radioName = useId();
  const parsed = Number(monthlyRent);
  const terms = termsForPreview(includeVat, vatRate, amountIncludesVat);
  const basisOpen = includeVat && basisUnverified && !basisConfirmed;
  const showPreview = monthlyRent.trim() && Number.isFinite(parsed) && parsed > 0 && !basisOpen;

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-4">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-border text-primary"
          checked={includeVat}
          onChange={(e) => onIncludeVatChange(e.target.checked)}
        />
        חוזה חייב במע״מ
      </label>
      {includeVat && (
        <>
          {basisUnverified ? (
            <fieldset className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
              <legend className="px-1 text-sm font-medium text-warning">בסיס המע״מ של חוזה זה לא אומת</legend>
              <p className="text-xs text-muted-foreground">
                {basisConfirmed
                  ? 'הסיווג שבחרתם יישמר בלחיצה על «שמור». ודאו שהוא תואם לחוזה החתום.'
                  : 'לא ידוע אם הסכום השמור כולל מע״מ. הוא יישמר כפי שהוא, ללא סיווג, עד שתבחרו לפי החוזה החתום.'}
              </p>
              <div className="flex flex-wrap gap-4">
                {[
                  { value: true, label: 'כולל מע״מ' },
                  { value: false, label: 'ללא מע״מ' },
                ].map((opt) => (
                  <label key={opt.label} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={radioName}
                      className="h-4 w-4 border-border text-primary"
                      checked={basisConfirmed && amountIncludesVat === opt.value}
                      onChange={() => onAmountIncludesVatChange(opt.value)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-primary"
                checked={amountIncludesVat}
                onChange={(e) => onAmountIncludesVatChange(e.target.checked)}
              />
              הסכום שהוזן למעלה כולל מע״מ
            </label>
          )}
          <div className="space-y-1.5">
            <Input
              label="שיעור מע״מ (%)"
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={vatRate}
              onChange={(e) => onVatRateChange(e.target.value)}
              error={vatRateError}
            />
            <p className="text-xs text-muted-foreground">
              ברירת מחדל לחוזים חדשים: {currentStandardVatRateIl()}% (מ-1.1.2025). לא מבוצעת המרה אוטומטית בשמירה.
            </p>
          </div>
        </>
      )}
      {!includeVat && (
        <p className="text-xs text-muted-foreground">
          חוזה ללא מע״מ — הסכום יוצג כפי שהוזן, ללא חישוב מע״מ.
        </p>
      )}
      {showPreview && (
        <p className="text-xs text-muted-foreground">
          {rentDisplayModeLabel(true)}: {formatCurrency(displayRentAmount(parsed, terms, true))}
          {' · '}
          {rentDisplayModeLabel(false)}: {formatCurrency(displayRentAmount(parsed, terms, false))}
        </p>
      )}
    </div>
  );
}

export function defaultNewLeaseVatRateString(): string {
  return String(currentStandardVatRateIl());
}

/** Default for forms: amounts users type are usually what they see on invoices (gross). */
export function defaultAmountIncludesVat(): boolean {
  return true;
}