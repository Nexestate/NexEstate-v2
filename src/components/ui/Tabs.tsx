import { cn } from '../../lib/utils';
import { StickyWorkspaceNav, type WorkspaceNavItem } from './StickyWorkspaceNav';

interface TabsProps {
  tabs: { id: string; label: string; count?: number }[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
  sticky?: boolean;
  stickyTier?: 0 | 1;
  variant?: 'page' | 'embedded';
}

export function Tabs({
  tabs,
  active,
  onChange,
  className,
  sticky = false,
  stickyTier = 0,
  variant = 'page',
}: TabsProps) {
  const items: WorkspaceNavItem[] = tabs.map((tab) => ({
    type: 'button',
    key: tab.id,
    label: tab.label,
    count: tab.count,
    active: active === tab.id,
    onClick: () => onChange(tab.id),
  }));

  return (
    <StickyWorkspaceNav
      items={items}
      ariaLabel="לשוניות עמוד"
      sticky={sticky}
      stickyTier={stickyTier}
      variant={variant}
      className={className}
    />
  );
}

interface ViewToggleProps {
  view: 'table' | 'kanban';
  onChange: (view: 'table' | 'kanban') => void;
}

export function ViewToggle({ view, onChange }: ViewToggleProps) {
  return (
    <div className="flex rounded-lg border border-border">
      <button
        type="button"
        onClick={() => onChange('table')}
        className={cn(
          'px-3 py-1.5 text-sm',
          view === 'table' ? 'bg-primary text-white rounded-s-lg' : 'text-muted-foreground',
        )}
      >
        טבלה
      </button>
      <button
        type="button"
        onClick={() => onChange('kanban')}
        className={cn(
          'px-3 py-1.5 text-sm',
          view === 'kanban' ? 'bg-primary text-white rounded-e-lg' : 'text-muted-foreground',
        )}
      >
        לוח משימות
      </button>
    </div>
  );
}