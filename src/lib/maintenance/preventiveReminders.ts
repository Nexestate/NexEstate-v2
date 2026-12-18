import type { Task } from '../../types/domain';

const MAINTENANCE_HINT = /תחזוק|בדק|בדיק|תיקון|מיזוג|אינסטל|חשמל|מעלית|דוד|משאבה|גג|חלון/;

export type PreventiveReminder = {
  id: string;
  title: string;
  dueDate: string | null;
  to: string;
};

export function preventiveRemindersFromTasks(tasks: Task[]): PreventiveReminder[] {
  return tasks
    .filter((task) => task.status !== 'done')
    .filter((task) => MAINTENANCE_HINT.test(`${task.title} ${task.description ?? ''}`))
    .map((task) => ({
      id: task.id,
      title: task.title,
      dueDate: task.due_date ?? null,
      to: task.property_id ? `/broker/properties/${task.property_id}?tab=maintenance` : '/broker/tasks',
    }));
}
