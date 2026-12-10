import type { Client, Lead, Task } from '../../types/domain';
import { LEAD_STATUS_LABELS, TASK_STATUS_LABELS } from '../../types/domain';
import { isDemoMode, requireSupabase, throwIfError } from './serviceHelpers';
import { fetchTasksForClient } from './tasksService';

export type CrmActivityKind =
  | 'client_created'
  | 'lead_created'
  | 'lead_converted'
  | 'task_created'
  | 'task_updated';

export type CrmActivityItem = {
  id: string;
  at: string;
  kind: CrmActivityKind;
  title: string;
  detail?: string;
};

function sortNewestFirst(items: CrmActivityItem[]): CrmActivityItem[] {
  return [...items].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

export async function fetchClientActivity(
  brokerId: string,
  userId: string,
  client: Client,
  limit = 24,
): Promise<CrmActivityItem[]> {
  const items: CrmActivityItem[] = [
    {
      id: `client-created-${client.id}`,
      at: client.created_at,
      kind: 'client_created',
      title: 'נוצר כרטיס לקוח',
      detail: client.full_name,
    },
  ];

  const tasks = await fetchTasksForClient(userId, client.id, limit);
  for (const task of tasks) {
    items.push(taskToActivity(task));
  }

  if (!isDemoMode()) {
    const db = requireSupabase();
    const { data: linkedLeads, error } = await db
      .from('leads')
      .select('id, full_name, status, created_at, converted_client_id')
      .eq('broker_id', brokerId)
      .eq('converted_client_id', client.id)
      .order('created_at', { ascending: false })
      .limit(limit);
    throwIfError(error);
    for (const row of linkedLeads ?? []) {
      items.push({
        id: `lead-${row.id}`,
        at: row.created_at as string,
        kind: 'lead_converted',
        title: 'ליד הומר ללקוח',
        detail: `${row.full_name as string} · ${LEAD_STATUS_LABELS[row.status as Lead['status']]}`,
      });
    }
  }

  return sortNewestFirst(items).slice(0, limit);
}

export async function fetchLeadActivity(
  brokerId: string,
  userId: string,
  lead: Lead,
  limit = 24,
): Promise<CrmActivityItem[]> {
  const items: CrmActivityItem[] = [
    {
      id: `lead-created-${lead.id}`,
      at: lead.created_at,
      kind: 'lead_created',
      title: 'ליד נקלט במערכת',
      detail: lead.property_title ?? lead.source,
    },
  ];

  if (lead.converted_client_id) {
    items.push({
      id: `lead-converted-${lead.id}`,
      at: lead.created_at,
      kind: 'lead_converted',
      title: 'הומר ללקוח',
    });
  }

  if (!isDemoMode() && lead.property_id) {
    const db = requireSupabase();
    const { data: tasks, error } = await db
      .from('tasks')
      .select('id, title, status, created_at, due_date')
      .eq('user_id', userId)
      .eq('property_id', lead.property_id)
      .order('created_at', { ascending: false })
      .limit(limit);
    throwIfError(error);
    for (const row of tasks ?? []) {
      items.push({
        id: `task-${row.id}`,
        at: row.created_at as string,
        kind: 'task_created',
        title: `משימה: ${row.title as string}`,
        detail: TASK_STATUS_LABELS[row.status as Task['status']],
      });
    }
  }

  void brokerId;
  return sortNewestFirst(items).slice(0, limit);
}

function taskToActivity(task: Task): CrmActivityItem {
  return {
    id: `task-${task.id}`,
    at: task.created_at ?? task.due_date ?? new Date().toISOString(),
    kind: 'task_created',
    title: `משימה: ${task.title}`,
    detail: TASK_STATUS_LABELS[task.status],
  };
}