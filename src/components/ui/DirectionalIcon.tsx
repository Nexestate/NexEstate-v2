import type { LucideIcon } from 'lucide-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type Direction = 'forward' | 'back';

type Props = {
  direction: Direction;
  className?: string;
};

/** RTL-aware navigation chevron (forward = visually toward reading direction). */
export function DirectionalChevron({ direction, className }: Props) {
  const Icon: LucideIcon = direction === 'forward' ? ChevronLeft : ChevronRight;
  return <Icon className={className} aria-hidden />;
}