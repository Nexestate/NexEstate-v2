import { describe, expect, it } from 'vitest';
import { preventiveRemindersFromTasks } from './preventiveReminders';
import type { Task } from '../../types/domain';

describe('preventiveRemindersFromTasks', () => {
  it('keeps open maintenance tasks and hides completed or unrelated work', () => {
    const tasks = [
      { id: '1', title: 'בדיקת מעלית', status: 'open', due_date: '2026-12-20', property_id: 'p1' },
      { id: '4', title: 'בדיקת יחידה 12 לפני הצגה', status: 'open', due_date: '2026-08-22' },
      { id: '2', title: 'שיחת ליד', status: 'open', due_date: '2026-12-20' },
      { id: '3', title: 'תחזוקת דוד', status: 'done', due_date: '2026-12-10', property_id: 'p1' },
    ] as Task[];
    expect(preventiveRemindersFromTasks(tasks).map((row) => row.id)).toEqual(['1', '4']);
  });
});
