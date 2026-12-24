export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'on_hold';
export type TaskPriority = 'low' | 'medium' | 'high';

export type Task = {
  id: string;
  workspace_id: string;
  project_id: string | null;
  category_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string; // YYYY-MM-DD
  assignee_id: string | null; // null = in the shared pool, anyone can take it
  created_by: string;
  updated_by: string | null;
  completed_at: string | null;
  archived_at: string | null;
  position: number;
  version: number;
  created_at: string;
  updated_at: string;
};

export type Member = { id: string; name: string; role: 'admin' | 'member'; isActive: boolean };
export type Project = {
  id: string; name: string; color: string; icon: string; position: number; description: string | null;
  status: string; archived_at: string | null;
};
export const PROJECT_COLUMNS = 'id, name, color, icon, position, description, status, archived_at';
export type Category = { id: string; name: string; color: string };

export type ChecklistItem = { id: string; task_id: string; title: string; is_done: boolean; position: number };
export type Comment = {
  id: string; task_id: string; author_id: string; body: string; mentions: string[];
  edited_at: string | null; created_at: string;
};
export type Activity = {
  id: string; actor_id: string | null; action: string; entity_type: string; entity_id: string;
  entity_title: string | null; project_id: string | null; changes: Record<string, unknown>; created_at: string;
};
export type Notification = {
  id: string; type: string; title: string; entity_type: string; entity_id: string;
  read_at: string | null; created_at: string;
};

export const TASK_COLUMNS =
  'id, workspace_id, project_id, category_id, title, description, status, priority, due_date, assignee_id, created_by, updated_by, completed_at, archived_at, position, version, created_at, updated_at';
