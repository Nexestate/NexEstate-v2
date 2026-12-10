import {
  AMENITY_LABELS,
  RENT_ONLY_AMENITIES,
  type AmenityKey,
  type TriState,
} from '../../../lib/marketingListingAttributes';
import {
  Car,
  Building2,
  Wind,
  Sun,
  Warehouse,
  TreePine,
  Waves,
  Sofa,
  Accessibility,
  Shield,
  DoorOpen,
  Sparkles,
  Mountain,
  Anchor,
  PlugZap,
  Dumbbell,
  UserRound,
  PawPrint,
  CalendarRange,
  CalendarClock,
  Users,
  Home,
} from 'lucide-react';
import clsx from 'clsx';

const ICONS: Partial<Record<AmenityKey, typeof Car>> = {
  parking: Car,
  covered_parking: Car,
  elevator: Building2,
  mamad: Shield,
  ac: Wind,
  balcony: Home,
  sun_balcony: Sun,
  sukkah_balcony: Home,
  storage: Warehouse,
  garden: TreePine,
  yard: TreePine,
  pool: Waves,
  furnished: Sofa,
  partial_furnished: Sofa,
  accessible: Accessibility,
  bars: Shield,
  separate_entrance: DoorOpen,
  smart_home: Sparkles,
  open_view: Mountain,
  sea_view: Anchor,
  ev_charging: PlugZap,
  gym_in_building: Dumbbell,
  concierge: UserRound,
  pets_allowed: PawPrint,
  long_term_rent: CalendarRange,
  short_term_rent: CalendarClock,
  roommates: Users,
};

const CORE_AMENITIES: AmenityKey[] = [
  'parking',
  'covered_parking',
  'elevator',
  'mamad',
  'ac',
  'balcony',
  'sun_balcony',
  'storage',
  'garden',
  'pool',
  'furnished',
  'accessible',
  'solar_heater',
  'open_view',
  'sea_view',
  'ev_charging',
  'gym_in_building',
  'concierge',
];

type Props = {
  value: Partial<Record<AmenityKey, TriState>>;
  onChange: (next: Partial<Record<AmenityKey, TriState>>) => void;
  forRent: boolean;
  disabled?: boolean;
};

function cycleTriState(current: TriState): TriState {
  if (current === undefined) return true;
  if (current === true) return false;
  return undefined;
}

function stateLabel(state: TriState): string {
  if (state === true) return 'קיים';
  if (state === false) return 'לא קיים';
  return 'לא צוין';
}

export function MarketingAmenityPicker({ value, onChange, forRent, disabled }: Props) {
  const keys = [...CORE_AMENITIES, ...(forRent ? RENT_ONLY_AMENITIES : [])];

  const toggle = (key: AmenityKey) => {
    if (disabled) return;
    const next = { ...value, [key]: cycleTriState(value[key]) };
    if (next[key] === undefined) delete next[key];
    onChange(next);
  };

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {keys.map((key) => {
        const state = value[key];
        const Icon = ICONS[key] ?? Building2;
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => toggle(key)}
            className={clsx(
              'flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-xs transition',
              state === true && 'border-primary bg-primary/10 text-primary',
              state === false && 'border-border bg-muted/30 text-muted-foreground line-through',
              state === undefined && 'border-border bg-muted/20 hover:border-primary/40',
            )}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden />
            <span className="font-medium leading-tight">{AMENITY_LABELS[key]}</span>
            <span className="text-[10px] text-muted-foreground">{stateLabel(state)}</span>
          </button>
        );
      })}
    </div>
  );
}