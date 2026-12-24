import { Calendar, CheckCircle2, Circle, ListTodo, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { filterTasksByStatus } from '../../lib/listFilterEngine';
import type { TaskStatusFilter } from '../../lib/workspaceFilterParams';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { CrmDetailModal, type CrmDetailView } from '../../components/broker/CrmDetailModal';
import { StatCard, StatCardGrid } from '../../components/dashboard/StatCard';
import { KanbanBoard } from '../../components/ui/KanbanBoard';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { Badge } from '../../components/ui/Badge';
import { ViewToggle } from '../../components/ui/Tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { useQuickAdd } from '../../contexts/QuickAddContext';
import { Button } from '../../components/ui/Button';
import { formatBusinessDate } from '../../lib/datetimeIl';
import { fetchTasks } from '../../lib/services';
import { isDemoMode } from '../../lib/services/serviceHelpers';
import type { Task, TaskStatus } from '../../types/domain';
import {
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from '../../types/domain';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { KpiActiveFilterBar } from '../../components/dashboard/KpiActiveFilterBar';

const STATUSES: TaskStatus[] = ['open', 'in_progress', 'done'];

export function TasksPage() {
  useSetPageHeader('כל המשימות', 'מעקב משימות לפי סטטוס, נכס ועדיפות');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'table' | 'kanban'>('kanban');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [detailView, setDetailView] = useState<CrmDetailView | null>(null);
  const { openQuickAdd } = useQuickAdd();
  const { data: tasks, loading, reload } = useAsyncData(() => fetchTasks(user?.id), [user?.id]);

  useEntityCreated('task', reload);

  useEffect(() => {
    const raw = searchParams.get('taskStatus');
    const allowed: TaskStatusFilter[] = ['open', 'in_progress', 'done', 'not_done'];
    setStatusFilter(raw && allowed.includes(raw as TaskStatusFilter) ? (raw as TaskStatusFilter) : 'all');
  }, [searchParams]);

  const applyStatus = (status: TaskStatusFilter) => {
    applyKpiFilter(() => {
      setStatusFilter(status);
      const next = new URLSearchParams(searchParams);
      if (status === 'all') next.delete('taskStatus');
      else next.set('taskStatus', status);
      setSearchParams(next, { replace: true });
    });
  };

  const toggleStatus = (target: TaskStatusFilter) => {
    if (target === 'all') {
      applyStatus('all');
      return;
    }
    toggleKpiFilter(statusFilter, target, 'all', applyStatus);
  };

  const statusBanner =
    statusFilter === 'open'
      ? 'משימות פתוחות'
      : statusFilter === 'in_progress'
        ? 'משימות בתהליך'
        : statusFilter === 'done'
          ? 'משימות שהושלמו'
          : statusFilter === 'not_done'
            ? 'משימות פתוחות (סה״כ)'
            : null;

  const filtered = useMemo(() => {
    const list = tasks ?? [];
    const byStatus = filterTasksByStatus(list, statusFilter);
    return byStatus.filter((t) => t.title.includes(search) || t.client_name?.includes(search));
  }, [tasks, search, statusFilter]);

  const kanbanColumns = STATUSES.map((status) => ({
    id: status,
    title: TASK_STATUS_LABELS[status],
    color: status === 'done' ? '#10b981' : status === 'in_progress' ? '#f59e0b' : '#3b82f6',
    items: filtered.filter((t) => t.status === status),
  }));

  const counts = useMemo(() => {
    const list = tasks ?? [];
    const open = list.filter((t) => t.status === 'open').length;
    const inProgress = list.filter((t) => t.status === 'in_progress').length;
    const done = list.filter((t) => t.status === 'done').length;
    return {
      open,
      inProgress,
      done,
      notDone: open + inProgress,
    };
  }, [tasks]);

  const listBody =
    tasks && tasks.length > 0 ? (
      view === 'kanban' ? (
        <KanbanBoard
          columns={kanbanColumns}
          onCardClick={(task) => setDetailView({ kind: 'task', data: task })}
          renderCard={(task: Task) => <TaskCard task={task} />}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>משימה</TableHead>
              <TableHead>לקוח</TableHead>
              <TableHead>נכס</TableHead>
              <TableHead>עדיפות</TableHead>
              <TableHead>סטטוס</TableHead>
              <TableHead>תאריך יעד</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((task) => (
              <TableRow
                key={task.id}
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => setDetailView({ kind: 'task', data: task })}
              >
                <TableCell className="font-medium">{task.title}</TableCell>
                <TableCell>{task.client_name ?? '—'}</TableCell>
                <TableCell className="text-muted-foreground">{task.property_title ?? '—'}</TableCell>
                <TableCell>
                  <Badge
                    style={{
                      backgroundColor: `${TASK_PRIORITY_COLORS[task.priority]}1f`,
                      color: TASK_PRIORITY_COLORS[task.priority],
                    }}
                  >
                    {TASK_PRIORITY_LABELS[task.priority]}
                  </Badge>
                </TableCell>
                <TableCell>{TASK_STATUS_LABELS[task.status]}</TableCell>
                <TableCell>{task.due_date ? formatBusinessDate(task.due_date) : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )
    ) : null;

  return (
    <>
      {isDemoMode() ? (
        <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
          מצב הדגמה — המשימות במסך זה אינן נתוני פרודקשן.
        </p>
      ) : null}
      <BrokerWorkspaceShell
        scope="global"
        loading={loading || tasks === undefined}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="חיפוש משימה..."
        actions={
          <Button type="button" size="sm" onClick={() => openQuickAdd('task')}>
            <Plus className="h-4 w-4" />
            משימה חדשה
          </Button>
        }
        filters={<ViewToggle view={view} onChange={setView} />}
        kpis={
          tasks && tasks.length > 0 ? (
            <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="משימות פתוחות"
                value={counts.notDone}
                icon={ListTodo}
                color="#6366f1"
                loading={loading}
                active={statusFilter === 'not_done'}
                onClick={() => toggleStatus('not_done')}
              />
              <StatCard
                label="פתוחות"
                value={counts.open}
                icon={Circle}
                color="#3b82f6"
                loading={loading}
                active={statusFilter === 'open'}
                onClick={() => toggleStatus('open')}
              />
              <StatCard
                label="בתהליך"
                value={counts.inProgress}
                icon={ListTodo}
                color="#f59e0b"
                loading={loading}
                active={statusFilter === 'in_progress'}
                onClick={() => toggleStatus('in_progress')}
              />
              <StatCard
                label="הושלמו"
                value={counts.done}
                icon={CheckCircle2}
                color="#10b981"
                loading={loading}
                active={statusFilter === 'done'}
                onClick={() => toggleStatus('done')}
              />
            </StatCardGrid>
          ) : null
        }
        empty={
          tasks && tasks.length === 0
            ? {
                icon: ListTodo,
                title: 'אין משימות',
                actionLabel: 'משימה חדשה',
                onAction: () => openQuickAdd('task'),
                description: 'לחצו על «משימה חדשה» או הוסיפו משימה מכרטיס לקוח.',
              }
            : null
        }
      >
        {statusBanner ? (
          <KpiActiveFilterBar label={statusBanner} onClear={() => applyStatus('all')} className="mb-2" />
        ) : null}
        {listBody}
      </BrokerWorkspaceShell>

      <CrmDetailModal view={detailView} onClose={() => setDetailView(null)} onUpdated={reload} />
    </>
  );
}

function TaskCard({ task }: { task: Task }) {
  return (
    <div className="space-y-2">
      <p className="font-medium text-sm">{task.title}</p>
      {task.client_name && <p className="text-xs text-muted-foreground">{task.client_name}</p>}
      <div className="flex items-center justify-between">
        <Badge
          style={{
            backgroundColor: `${TASK_PRIORITY_COLORS[task.priority]}1f`,
            color: TASK_PRIORITY_COLORS[task.priority],
          }}
          className="text-[10px]"
        >
          {TASK_PRIORITY_LABELS[task.priority]}
        </Badge>
        {task.due_date && (
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Calendar className="h-3 w-3" />
            {formatBusinessDate(task.due_date)}
          </span>
        )}
      </div>
    </div>
  );
}