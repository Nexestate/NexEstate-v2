export type WorkOrderPriority = 'low' | 'normal' | 'urgent';
export type WorkOrderStatus = 'open' | 'scheduled' | 'done';

export type DemoWorkOrder = {
  id: string;
  propertyId: string;
  unitLabel: string;
  title: string;
  status: WorkOrderStatus;
  priority: WorkOrderPriority;
  openedAt: string;
  vendorName?: string;
};

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: 'פתוח',
  scheduled: 'מתוזמן',
  done: 'הושלם',
};

export const WORK_ORDER_PRIORITY_LABELS: Record<WorkOrderPriority, string> = {
  low: 'נמוך',
  normal: 'רגיל',
  urgent: 'דחוף',
};

const DEMO_ORDERS: DemoWorkOrder[] = [
  {
    id: 'wo-1',
    propertyId: 'prop-3',
    unitLabel: 'דירה 7',
    title: 'תיקון דליפה במטבח',
    status: 'open',
    priority: 'urgent',
    openedAt: '2026-12-14T08:00:00+02:00',
    vendorName: 'אבי אינסטלציה',
  },
  {
    id: 'wo-2',
    propertyId: 'prop-3',
    unitLabel: 'דירה 3',
    title: 'בדיקת מזגן שנתית',
    status: 'scheduled',
    priority: 'normal',
    openedAt: '2026-12-10T11:00:00+02:00',
    vendorName: 'קירור השרון',
  },
  {
    id: 'wo-3',
    propertyId: 'prop-3',
    unitLabel: 'לובי',
    title: 'תאורת חירום — החלפת סוללה',
    status: 'done',
    priority: 'low',
    openedAt: '2026-12-05T09:30:00+02:00',
  },
  {
    id: 'wo-4',
    propertyId: 'prop-1',
    unitLabel: 'משרד 2',
    title: 'נעילה חכמה — איפוס קוד',
    status: 'open',
    priority: 'normal',
    openedAt: '2026-12-16T15:00:00+02:00',
    vendorName: 'מערכות גישה בע״מ',
  },
];

export function workOrdersForProperty(propertyId: string): DemoWorkOrder[] {
  return DEMO_ORDERS.filter((o) => o.propertyId === propertyId).sort(
    (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime(),
  );
}

export type DemoVendor = {
  id: string;
  name: string;
  trade: string;
  phone: string;
  rating: number;
};

export const DEMO_VENDORS: DemoVendor[] = [
  { id: 'v-1', name: 'אבי אינסטלציה', trade: 'אינסטלציה', phone: '050-0000001', rating: 4.8 },
  { id: 'v-2', name: 'קירור השרון', trade: 'מיזוג אוויר', phone: '050-0000002', rating: 4.5 },
  { id: 'v-3', name: 'מערכות גישה בע״מ', trade: 'אבטחה ונעילות', phone: '050-0000003', rating: 4.2 },
  { id: 'v-4', name: 'חשמלאי דן', trade: 'חשמל', phone: '050-0000004', rating: 4.6 },
];