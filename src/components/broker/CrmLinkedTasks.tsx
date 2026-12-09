import { CheckSquare } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchTasksForClient, fetchTasksForProperty } from '../../lib/services';
import type { Task } from '../../types/domain';
import { TASK_STATUS_LABELS } from '../../types/domain';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

type CrmLinkedTasksProps = {
  userId: string;
  clientId?: string;
  propertyId?: string;
  onOpenTask?: (task: Task) => void;
};

export function CrmLinkedTasks({ userId, clientId, propertyId, onOpenTask }: CrmLinkedTasksProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId || (!clientId && !propertyId)) {
      setTasks([]);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const rows = clientId
          ? await fetchTasksForClient(userId, clientId)
          : await fetchTasksForProperty(userId, propertyId!);
        setTasks(rows);
      } catch {
        setTasks([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [userId, clientId, propertyId]);

  if (!clientId && !propertyId) return null;

  return (
    <div className="rounded-xl border border-border p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-medium">
        <CheckSquare className="h-4 w-4 text-primary" />
        משימות ותזכורות
      </p>
      {loading ? (
        <p className="text-sm text-muted-foreground">טוען...</p>
      ) : tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">אין משימות מקושרות</p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium">{t.title}</span>
              <Badge variant="secondary">{TASK_STATUS_LABELS[t.status]}</Badge>
              {onOpenTask ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => onOpenTask(t)}>
                  פתח
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}