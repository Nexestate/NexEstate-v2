import { Activity, Building2, Home, ScrollText, Users, Wrench } from 'lucide-react';
import { isPropertySubNavActive, propertySubNavUrl, type PropertySubNavSection } from '../../lib/propertyNav';
import { StickyWorkspaceNav, type WorkspaceNavItem } from '../ui/StickyWorkspaceNav';

const TABS: { id: PropertySubNavSection; label: string; icon: typeof Home }[] = [
  { id: 'overview', label: 'סקירה', icon: Building2 },
  { id: 'units', label: 'יחידות', icon: Home },
  { id: 'tenants', label: 'שוכרים', icon: Users },
  { id: 'leases', label: 'חוזים', icon: ScrollText },
  { id: 'maintenance', label: 'תחזוקה', icon: Wrench },
  { id: 'activity', label: 'פעילות', icon: Activity },
];

interface PropertySubNavProps {
  propertyId: string;
  className?: string;
}

export function PropertySubNav({ propertyId, className }: PropertySubNavProps) {
  const items: WorkspaceNavItem[] = TABS.map(({ id, label, icon }) => {
    const to = propertySubNavUrl(id, propertyId);
    return {
      type: 'link' as const,
      key: id,
      label,
      icon,
      to,
      end: id === 'overview',
      resolveActive: ({ pathname, search }) =>
        isPropertySubNavActive(pathname, search, to, id === 'overview'),
    };
  });

  return (
    <StickyWorkspaceNav
      items={items}
      ariaLabel="ניווט נכס"
      className={className}
      stickyTier={0}
    />
  );
}