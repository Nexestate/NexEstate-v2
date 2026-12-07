import { Activity, Building2, Home, Users, Wrench } from 'lucide-react';
import { propertySubNavUrl, type PropertySubNavSection } from '../../lib/propertyNav';
import { StickyWorkspaceNav, type WorkspaceNavItem } from '../ui/StickyWorkspaceNav';

const TABS: { id: PropertySubNavSection; label: string; icon: typeof Home }[] = [
  { id: 'overview', label: 'סקירה', icon: Building2 },
  { id: 'units', label: 'יחידות', icon: Home },
  { id: 'tenants', label: 'שוכרים', icon: Users },
  { id: 'maintenance', label: 'תחזוקה', icon: Wrench },
  { id: 'activity', label: 'פעילות', icon: Activity },
];

interface PropertySubNavProps {
  propertyId: string;
  className?: string;
}

export function PropertySubNav({ propertyId, className }: PropertySubNavProps) {
  const items: WorkspaceNavItem[] = TABS.map(({ id, label, icon }) => ({
    type: 'link',
    key: id,
    label,
    icon,
    to: propertySubNavUrl(id, propertyId),
    end: id === 'overview',
  }));

  return <StickyWorkspaceNav items={items} ariaLabel="ניווט נכס" className={className} />;
}