// =============================================================================
// OBSIDIAN TOOLS
// Tools for interacting with Obsidian vault / Markdown memory
// =============================================================================

import { Tool, PermissionLevel, ToolResult } from '../../core/types';
import { ObsidianMemory } from '../../memory/obsidian';

/**
 * Tool: obsidian.search
 * Search notes by query
 */
export class ObsidianSearchTool implements Tool {
  name = 'obsidian.search';
  description = 'Search Obsidian notes by keyword. Returns matching notes with relevance scores.';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query to find in notes',
      required: true,
    },
    {
      name: 'maxResults',
      type: 'number' as const,
      description: 'Maximum number of results to return',
      required: false,
      default: 5,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const maxResults = (params.maxResults as number) || 5;

    try {
      const results = this.memory.search(query, maxResults);
      return {
        success: true,
        data: results.map((r) => ({
          title: r.note.title,
          path: r.note.path,
          snippet: r.snippet,
          score: r.score,
          tags: r.note.tags,
        })),
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.read
 * Read a note by path
 */
export class ObsidianReadTool implements Tool {
  name = 'obsidian.read';
  description = 'Read the content of an Obsidian note by its path';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Relative path to the note in the vault',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const notePath = params.path as string;

    try {
      const note = this.memory.readNote(notePath);
      if (!note) {
        return { success: false, error: `Note not found: ${notePath}` };
      }
      return { success: true, data: note };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.create
 * Create a new note
 */
export class ObsidianCreateTool implements Tool {
  name = 'obsidian.create';
  description = 'Create a new note in the Obsidian vault';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Relative path for the new note (e.g., "Memory/Projects/my-project.md")',
      required: true,
    },
    {
      name: 'content',
      type: 'string' as const,
      description: 'Markdown content for the note',
      required: true,
    },
    {
      name: 'tags',
      type: 'array' as const,
      description: 'Tags for the note',
      required: false,
      default: [],
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const notePath = params.path as string;
    const content = params.content as string;
    const tags = (params.tags as string[]) || [];

    try {
      const note = this.memory.createNote(notePath, content, tags);
      return { success: true, data: note };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.update
 * Update an existing note
 */
export class ObsidianUpdateTool implements Tool {
  name = 'obsidian.update';
  description = 'Update the content of an existing Obsidian note';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Relative path to the note to update',
      required: true,
    },
    {
      name: 'content',
      type: 'string' as const,
      description: 'New markdown content for the note',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const notePath = params.path as string;
    const content = params.content as string;

    try {
      const note = this.memory.updateNote(notePath, content);
      if (!note) {
        return { success: false, error: `Note not found: ${notePath}` };
      }
      return { success: true, data: note };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.remember
 * Store an important memory
 */
export class ObsidianRememberTool implements Tool {
  name = 'obsidian.remember';
  description = 'Remember an important piece of information. Stores it as a note in Obsidian.';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'key',
      type: 'string' as const,
      description: 'A short key/name for this memory (e.g., "current-project")',
      required: true,
    },
    {
      name: 'content',
      type: 'string' as const,
      description: 'The content to remember',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const key = params.key as string;
    const content = params.content as string;

    try {
      const note = this.memory.remember(key, content);
      return {
        success: true,
        data: { path: note.path, title: note.title },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.recall
 * Recall a stored memory
 */
export class ObsidianRecallTool implements Tool {
  name = 'obsidian.recall';
  description = 'Recall a previously stored memory by its key';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'key',
      type: 'string' as const,
      description: 'The key/name of the memory to recall',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const key = params.key as string;

    try {
      const note = this.memory.recall(key);
      if (!note) {
        return { success: false, error: `No memory found with key: ${key}` };
      }
      return { success: true, data: note };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.store_project
 * Store project information
 */
export class ObsidianStoreProjectTool implements Tool {
  name = 'obsidian.store_project';
  description = 'Store project information in Obsidian memory';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'name',
      type: 'string' as const,
      description: 'Project name',
      required: true,
    },
    {
      name: 'details',
      type: 'string' as const,
      description: 'Project details in markdown',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const name = params.name as string;
    const details = params.details as string;

    try {
      const note = this.memory.storeProject(name, details);
      return {
        success: true,
        data: { path: note.path, title: note.title },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.store_preference
 * Store a user preference
 */
export class ObsidianStorePreferenceTool implements Tool {
  name = 'obsidian.store_preference';
  description = 'Store a user preference in Obsidian memory';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'key',
      type: 'string' as const,
      description: 'Preference name (e.g., "coding-style")',
      required: true,
    },
    {
      name: 'value',
      type: 'string' as const,
      description: 'Preference value',
      required: true,
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const key = params.key as string;
    const value = params.value as string;

    try {
      const note = this.memory.storePreference(key, value);
      return {
        success: true,
        data: { path: note.path, title: note.title },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: obsidian.list_notes
 * List notes in a directory
 */
export class ObsidianListNotesTool implements Tool {
  name = 'obsidian.list_notes';
  description = 'List all notes in a vault directory';
  category = 'obsidian';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'directory',
      type: 'string' as const,
      description: 'Directory to list (relative to vault root). Empty for root.',
      required: false,
      default: '',
    },
  ];

  private memory: ObsidianMemory;

  constructor(memory: ObsidianMemory) {
    this.memory = memory;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const directory = (params.directory as string) || '';

    try {
      const notes = this.memory.listNotes(directory);
      return {
        success: true,
        data: notes.map((n) => ({
          title: n.title,
          path: n.path,
          tags: n.tags,
        })),
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all Obsidian tools
 */
export function createObsidianTools(memory: ObsidianMemory): Tool[] {
  return [
    new ObsidianSearchTool(memory),
    new ObsidianReadTool(memory),
    new ObsidianCreateTool(memory),
    new ObsidianUpdateTool(memory),
    new ObsidianRememberTool(memory),
    new ObsidianRecallTool(memory),
    new ObsidianStoreProjectTool(memory),
    new ObsidianStorePreferenceTool(memory),
    new ObsidianListNotesTool(memory),
  ];
}
