import { Calendar, CheckCircle2, Circle, ListTodo } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { filterTasksByStatus } from '../../lib/listFilterEngine';
import type { TaskStatusFilter } from '../../lib/workspaceFilterParams';
import { applyKpiFilter, toggleKpiFilter } from '../../lib/kpiDrillDown';
import { KpiActiveFilterBar } from '../dashboard/KpiActiveFilterBar';
import { BrokerWorkspaceShell } from './BrokerWorkspaceShell';
import { CrmDetailModal, type CrmDetailView } from './CrmDetailModal';
import { StatCard, StatCardGrid } from '../dashboard/StatCard';
import { KanbanBoard } from '../ui/KanbanBoard';
import { Badge } from '../ui/Badge';
import { ViewToggle } from '../ui/Tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';
import { useAuth } from '../../contexts/AuthContext';
import { useAsyncData } from '../../hooks/useAsyncData';
import { useEntityCreated } from '../../hooks/useEntityCreated';
import { fetchTasks } from '../../lib/services';
import { formatBusinessDate } from '../../lib/datetimeIl';
import type { Task, TaskStatus } from '../../types/domain';
import {
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from '../../types/domain';

const STATUSES: TaskStatus[] = ['open', 'in_progress', 'done'];

export function PropertyTasksSection({
  propertyId,
  propertyTitle,
}: {
  propertyId: string;
  propertyTitle: string;
}) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'table' | 'kanban'>('kanban');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [detailView, setDetailView] = useState<CrmDetailView | null>(null);
  const { data: allTasks, loading, reload } = useAsyncData(
    () => (user ? fetchTasks(user.id) : Promise.resolve([])),
    [user?.id],
  );

  useEntityCreated('task', reload);

  const tasks = useMemo(() => {
    const rows = allTasks ?? [];
    return rows.filter((t) => {
      if (t.property_id) return t.property_id === propertyId;
      if (!propertyTitle || !t.property_title) return false;
      return t.property_title.trim() === propertyTitle.trim();
    });
  }, [allTasks, propertyId, propertyTitle]);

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

  const statusBanner =
    statusFilter === 'open'
      ? 'משימות פתוחות'
      : statusFilter === 'in_progress'
        ? 'משימות בתהליך'
        : statusFilter === 'done'
          ? 'משימות שהושלמו'
          : statusFilter === 'not_done'
            ? 'משימות שלא הושלמו'
            : null;

  const filtered = useMemo(() => {
    const byStatus = filterTasksByStatus(tasks, statusFilter);
    return byStatus.filter((t) => t.title.includes(search) || t.client_name?.includes(search));
  }, [tasks, search, statusFilter]);

  const kanbanColumns = STATUSES.map((status) => ({
    id: status,
    title: TASK_STATUS_LABELS[status],
    color: status === 'done' ? '#10b981' : status === 'in_progress' ? '#f59e0b' : '#3b82f6',
    items: filtered.filter((t) => t.status === status),
  }));

  const counts = useMemo(() => {
    const open = tasks.filter((t) => t.status === 'open').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const done = tasks.filter((t) => t.status === 'done').length;
    return { open, inProgress, done, notDone: open + inProgress };
  }, [tasks]);

  const listBody =
    tasks.length > 0 ? (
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
      <BrokerWorkspaceShell
        scope="property"
        scopeDescription="משימות המשויכות לנכס זה"
        scopeLinks={{
          propertyId,
          allItemsHref: '/broker/tasks',
          allItemsLabel: 'כל המשימות',
        }}
        loading={loading}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="חיפוש משימה..."
        filters={<ViewToggle view={view} onChange={setView} />}
        kpis={
          !loading ? (
            <StatCardGrid className="sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="משימות פתוחות"
                value={counts.notDone}
                icon={ListTodo}
                color="#6366f1"
                loading={loading}
                active={statusFilter === 'not_done'}
                onClick={() => toggleKpiFilter(statusFilter, 'not_done', 'all', applyStatus)}
              />
              <StatCard
                label="פתוחות"
                value={counts.open}
                icon={Circle}
                color="#3b82f6"
                loading={loading}
                active={statusFilter === 'open'}
                onClick={() => toggleKpiFilter(statusFilter, 'open', 'all', applyStatus)}
              />
              <StatCard
                label="בתהליך"
                value={counts.inProgress}
                icon={ListTodo}
                color="#f59e0b"
                loading={loading}
                active={statusFilter === 'in_progress'}
                onClick={() => toggleKpiFilter(statusFilter, 'in_progress', 'all', applyStatus)}
              />
              <StatCard
                label="הושלמו"
                value={counts.done}
                icon={CheckCircle2}
                color="#10b981"
                loading={loading}
                active={statusFilter === 'done'}
                onClick={() => toggleKpiFilter(statusFilter, 'done', 'all', applyStatus)}
              />
            </StatCardGrid>
          ) : null
        }
        empty={{
          icon: ListTodo,
          title: 'אין משימות לנכס',
          description: 'צרו משימה מהירה והקצו אותה לנכס זה מה-CRM.',
        }}
        footer={
          <p className="text-center text-xs text-muted-foreground">
            <Link to="/broker/tasks" className="text-primary hover:underline">
              מעבר לכל המשימות
            </Link>
          </p>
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
      <p className="text-sm font-medium">{task.title}</p>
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