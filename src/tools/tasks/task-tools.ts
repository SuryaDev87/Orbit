// =============================================================================
// TASK TOOLS
// Tools for creating, managing, and tracking tasks
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { Tool, PermissionLevel, ToolResult, Task, TaskPriority, TaskStatus } from '../../core/types';

const TASKS_FILE = 'Tasks/tasks.json';

/**
 * Task manager - handles persistence of tasks
 */
class TaskManager {
  private tasksPath: string;
  private tasks: Task[] = [];

  constructor(vaultPath: string) {
    this.tasksPath = path.join(vaultPath, TASKS_FILE);
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.tasksPath)) {
        const data = fs.readFileSync(this.tasksPath, 'utf-8');
        this.tasks = JSON.parse(data);
      }
    } catch {
      this.tasks = [];
    }
  }

  private save(): void {
    const dir = path.dirname(this.tasksPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.tasksPath, JSON.stringify(this.tasks, null, 2), 'utf-8');
  }

  create(title: string, options: {
    description?: string;
    priority?: TaskPriority;
    dueDate?: Date;
    tags?: string[];
    project?: string;
  } = {}): Task {
    const task: Task = {
      id: uuidv4(),
      title,
      description: options.description || '',
      status: 'pending',
      priority: options.priority || 'medium',
      dueDate: options.dueDate,
      tags: options.tags || [],
      project: options.project,
      created: new Date(),
      modified: new Date(),
    };

    this.tasks.push(task);
    this.save();
    return task;
  }

  complete(taskId: string): Task | null {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return null;

    task.status = 'completed';
    task.completedAt = new Date();
    task.modified = new Date();
    this.save();
    return task;
  }

  update(taskId: string, updates: Partial<Task>): Task | null {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return null;

    Object.assign(task, updates, { modified: new Date() });
    this.save();
    return task;
  }

  cancel(taskId: string): Task | null {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return null;

    task.status = 'cancelled';
    task.modified = new Date();
    this.save();
    return task;
  }

  list(filters?: { status?: TaskStatus; priority?: TaskPriority; project?: string }): Task[] {
    let results = [...this.tasks];

    if (filters?.status) {
      results = results.filter((t) => t.status === filters.status);
    }
    if (filters?.priority) {
      results = results.filter((t) => t.priority === filters.priority);
    }
    if (filters?.project) {
      results = results.filter((t) => t.project === filters.project);
    }

    // Sort by priority, then due date
    const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
    results.sort((a, b) => {
      const pa = priorityOrder[a.priority] ?? 4;
      const pb = priorityOrder[b.priority] ?? 4;
      if (pa !== pb) return pa - pb;

      if (a.dueDate && b.dueDate) return a.dueDate.getTime() - b.dueDate.getTime();
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return b.created.getTime() - a.created.getTime();
    });

    return results;
  }

  get(taskId: string): Task | null {
    return this.tasks.find((t) => t.id === taskId) || null;
  }

  search(query: string): Task[] {
    const lowerQuery = query.toLowerCase();
    return this.tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(lowerQuery) ||
        t.description.toLowerCase().includes(lowerQuery) ||
        t.tags.some((tag) => tag.toLowerCase().includes(lowerQuery))
    );
  }

  getStats(): { total: number; pending: number; completed: number; cancelled: number; overdue: number } {
    const now = new Date();
    return {
      total: this.tasks.length,
      pending: this.tasks.filter((t) => t.status === 'pending').length,
      completed: this.tasks.filter((t) => t.status === 'completed').length,
      cancelled: this.tasks.filter((t) => t.status === 'cancelled').length,
      overdue: this.tasks.filter(
        (t) => t.status === 'pending' && t.dueDate && t.dueDate < now
      ).length,
    };
  }
}

// Shared instance
let taskManager: TaskManager | null = null;

function getTaskManager(vaultPath: string): TaskManager {
  if (!taskManager) {
    taskManager = new TaskManager(vaultPath);
  }
  return taskManager;
}

// ---------------------------------------------------------------------------
// Tool: tasks.create
// ---------------------------------------------------------------------------
export class CreateTaskTool implements Tool {
  name = 'tasks.create';
  description = 'Create a new task';
  category = 'tasks';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'title',
      type: 'string' as const,
      description: 'Task title',
      required: true,
    },
    {
      name: 'description',
      type: 'string' as const,
      description: 'Task description',
      required: false,
      default: '',
    },
    {
      name: 'priority',
      type: 'string' as const,
      description: 'Task priority: low, medium, high, urgent',
      required: false,
      default: 'medium',
      enum: ['low', 'medium', 'high', 'urgent'],
    },
    {
      name: 'dueDate',
      type: 'string' as const,
      description: 'Due date in ISO format (e.g., "2024-01-15")',
      required: false,
    },
    {
      name: 'tags',
      type: 'array' as const,
      description: 'Tags for the task',
      required: false,
      default: [],
    },
    {
      name: 'project',
      type: 'string' as const,
      description: 'Project name',
      required: false,
    },
  ];

  private vaultPath: string;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const title = params.title as string;
    const manager = getTaskManager(this.vaultPath);

    try {
      const task = manager.create(title, {
        description: params.description as string,
        priority: params.priority as TaskPriority,
        dueDate: params.dueDate ? new Date(params.dueDate as string) : undefined,
        tags: params.tags as string[],
        project: params.project as string,
      });

      return { success: true, data: task };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: tasks.complete
// ---------------------------------------------------------------------------
export class CompleteTaskTool implements Tool {
  name = 'tasks.complete';
  description = 'Mark a task as completed';
  category = 'tasks';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'taskId',
      type: 'string' as const,
      description: 'ID of the task to complete',
      required: true,
    },
  ];

  private vaultPath: string;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const manager = getTaskManager(this.vaultPath);
    const task = manager.complete(params.taskId as string);

    if (!task) {
      return { success: false, error: `Task not found: ${params.taskId}` };
    }

    return { success: true, data: task };
  }
}

// ---------------------------------------------------------------------------
// Tool: tasks.list
// ---------------------------------------------------------------------------
export class ListTasksTool implements Tool {
  name = 'tasks.list';
  description = 'List tasks with optional filters';
  category = 'tasks';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'status',
      type: 'string' as const,
      description: 'Filter by status: pending, in_progress, completed, cancelled',
      required: false,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
    },
    {
      name: 'priority',
      type: 'string' as const,
      description: 'Filter by priority: low, medium, high, urgent',
      required: false,
      enum: ['low', 'medium', 'high', 'urgent'],
    },
    {
      name: 'project',
      type: 'string' as const,
      description: 'Filter by project name',
      required: false,
    },
  ];

  private vaultPath: string;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const manager = getTaskManager(this.vaultPath);
    const tasks = manager.list({
      status: params.status as TaskStatus | undefined,
      priority: params.priority as TaskPriority | undefined,
      project: params.project as string | undefined,
    });

    return { success: true, data: { count: tasks.length, tasks } };
  }
}

// ---------------------------------------------------------------------------
// Tool: tasks.search
// ---------------------------------------------------------------------------
export class SearchTasksTool implements Tool {
  name = 'tasks.search';
  description = 'Search tasks by keyword';
  category = 'tasks';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query',
      required: true,
    },
  ];

  private vaultPath: string;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const manager = getTaskManager(this.vaultPath);
    const tasks = manager.search(params.query as string);

    return { success: true, data: { count: tasks.length, tasks } };
  }
}

// ---------------------------------------------------------------------------
// Tool: tasks.stats
// ---------------------------------------------------------------------------
export class TaskStatsTool implements Tool {
  name = 'tasks.stats';
  description = 'Get task statistics';
  category = 'tasks';
  permissionLevel = PermissionLevel.LOW;

  parameters = [];

  private vaultPath: string;

  constructor(vaultPath: string) {
    this.vaultPath = vaultPath;
  }

  async execute(): Promise<ToolResult> {
    const manager = getTaskManager(this.vaultPath);
    const stats = manager.getStats();

    return { success: true, data: stats };
  }
}

/**
 * Create all task tools
 */
export function createTaskTools(vaultPath: string): Tool[] {
  return [
    new CreateTaskTool(vaultPath),
    new CompleteTaskTool(vaultPath),
    new ListTasksTool(vaultPath),
    new SearchTasksTool(vaultPath),
    new TaskStatsTool(vaultPath),
  ];
}
