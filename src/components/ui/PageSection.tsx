import { cn } from '../../lib/utils';

interface PageSectionProps {
  children: React.ReactNode;
  className?: string;
  /** Softer section without full card chrome */
  variant?: 'raised' | 'plain';
  title?: string;
  description?: string;
  action?: React.ReactNode;
  id?: string;
}

export function PageSection({
  children,
  className,
  variant = 'raised',
  title,
  description,
  action,
  id,
}: PageSectionProps) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section
      id={id}
      className={cn(
        variant === 'raised' && 'dashboard-section',
        variant === 'plain' && 'space-y-5',
        className,
      )}
    >
      {hasHeader ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {title ? <h3 className="text-section-title line-clamp-2">{title}</h3> : null}
            {description ? <p className="text-meta mt-1">{description}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}