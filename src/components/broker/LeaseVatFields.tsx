import { STANDARD_VAT_RATE_IL } from '../../lib/rentVat';
import { Input } from '../ui/Input';

type LeaseVatFieldsProps = {
  includeVat: boolean;
  onIncludeVatChange: (value: boolean) => void;
  vatRate: string;
  onVatRateChange: (value: string) => void;
  vatRateError?: string;
};

export function LeaseVatFields({
  includeVat,
  onIncludeVatChange,
  vatRate,
  onVatRateChange,
  vatRateError,
}: LeaseVatFieldsProps) {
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
            ברירת מחדל: {STANDARD_VAT_RATE_IL}% (מ-1.1.2025). הסכום החודשי נשמר ללא מע״מ.
          </p>
        </div>
      )}
      {!includeVat && (
        <p className="text-xs text-muted-foreground">סכום השכירות יוצג ויישמר ללא חישוב מע״מ.</p>
      )}
    </div>
  );
}

export function defaultNewLeaseVatRateString(): string {
  return String(STANDARD_VAT_RATE_IL);
}