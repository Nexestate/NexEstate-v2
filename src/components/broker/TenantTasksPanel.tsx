import { useEffect, useState } from 'react';
import { ListTodo } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { DetailSection } from '../ui/DetailPanel';
import { NavLinkButton } from './NavLinkButton';
import { fetchOpenTasksForProperties } from '../../lib/services/tasksService';
import type { Task } from '../../types/domain';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../../types/domain';

type TenantTasksPanelProps = {
  propertyIds: string[];
  onNavigate?: () => void;
};

export function TenantTasksPanel({ propertyIds, onNavigate }: TenantTasksPanelProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const key = propertyIds.join(',');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchOpenTasksForProperties(key ? key.split(',') : [])
      .then((t) => !cancelled && setTasks(t))
      .catch(() => !cancelled && setTasks([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [key]);

  return (
    <DetailSection title={`משימות פתוחות בנכסי השוכר (${tasks.length})`}>
      {loading ? (
        <p className="text-meta text-sm">טוען…</p>
      ) : tasks.length === 0 ? (
        <p className="text-meta text-sm">אין משימות פתוחות בנכסים של שוכר זה.</p>
      ) : (
        <ul className="max-h-64 space-y-2 overflow-y-auto">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span className="font-medium">{t.title}</span>
              <span className="flex items-center gap-2 text-xs">
                {t.due_date ? <span className="text-meta">{new Date(t.due_date).toLocaleDateString('he-IL')}</span> : null}
                <Badge variant={t.priority === 'high' ? 'destructive' : 'outline'}>{TASK_PRIORITY_LABELS[t.priority]}</Badge>
                <Badge variant="outline">{TASK_STATUS_LABELS[t.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      <NavLinkButton to="/broker/tasks" onNavigate={onNavigate} variant="ghost" className="mt-3 w-full justify-center">
        <ListTodo className="h-4 w-4" />
        כל המשימות
      </NavLinkButton>
    </DetailSection>
  );
}
