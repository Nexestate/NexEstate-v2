import { DirectionalChevron } from './DirectionalIcon';

type Props = {
  children: React.ReactNode;
  className?: string;
};

/** RTL-aware inline «המשך» label with chevron instead of LTR arrow glyph. */
export function ForwardLinkText({ children, className = '' }: Props) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`.trim()}>
      {children}
      <DirectionalChevron direction="forward" className="h-4 w-4 shrink-0" />
    </span>
  );
}