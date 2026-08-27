// =============================================================================
// ORBIT TOOL ROUTER
// Central system for managing, discovering, and executing tools
// =============================================================================

import { Tool, ToolDefinition, ToolResult } from './types';
import { PermissionSystem } from './permissions';
import { EventSystem } from './event-system';

export class ToolRouter {
  private tools: Map<string, Tool> = new Map();
  private permissions: PermissionSystem;
  private events: EventSystem;

  constructor(permissions: PermissionSystem, events: EventSystem) {
    this.permissions = permissions;
    this.events = events;
  }

  /**
   * Register a tool
   */
  register(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  /**
   * Unregister a tool
   */
  unregister(toolName: string): boolean {
    return this.tools.delete(toolName);
  }

  /**
   * Execute a tool by name with parameters
   */
  async execute(toolName: string, params: Record<string, unknown>): Promise<ToolResult> {
    const tool = this.tools.get(toolName);

    if (!tool) {
      return {
        success: false,
        error: `Tool "${toolName}" not found`,
      };
    }

    // Check permissions
    const allowed = await this.permissions.checkPermission(tool);

    if (!allowed) {
      await this.events.emit('permission:denied', { tool: toolName }, 'tool-router');
      return {
        success: false,
        error: `Permission denied for tool "${toolName}"`,
      };
    }

    // Emit start event
    await this.events.emit('tool:start', { tool: toolName, params }, 'tool-router');

    try {
      const result = await tool.execute(params);

      // Emit completion event
      await this.events.emit(
        result.success ? 'tool:complete' : 'tool:error',
        { tool: toolName, result },
        'tool-router'
      );

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await this.events.emit('tool:error', { tool: toolName, error: errorMessage }, 'tool-router');

      return {
        success: false,
        error: `Tool execution failed: ${errorMessage}`,
      };
    }
  }

  /**
   * Get a tool definition by name
   */
  getTool(toolName: string): Tool | undefined {
    return this.tools.get(toolName);
  }

  /**
   * Get all tool definitions (for sending to AI models)
   */
  getToolDefinitions(): ToolDefinition[] {
    return Array.from(this.tools.values()).map((tool) => ({
      name: tool.name,
      description: tool.description,
      category: tool.category,
      parameters: tool.parameters,
      permissionLevel: tool.permissionLevel,
    }));
  }

  /**
   * Get tools by category
   */
  getToolsByCategory(category: string): Tool[] {
    return Array.from(this.tools.values()).filter(
      (tool) => tool.category === category
    );
  }

  /**
   * Search tools by name or description
   */
  searchTools(query: string): Tool[] {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.tools.values()).filter(
      (tool) =>
        tool.name.toLowerCase().includes(lowerQuery) ||
        tool.description.toLowerCase().includes(lowerQuery)
    );
  }

  /**
   * List all registered tools
   */
  listTools(): ToolDefinition[] {
    return this.getToolDefinitions();
  }

  /**
   * Get all unique categories
   */
  getCategories(): string[] {
    const categories = new Set<string>();
    for (const tool of this.tools.values()) {
      categories.add(tool.category);
    }
    return Array.from(categories);
  }

  /**
   * Check if a tool exists
   */
  hasTool(toolName: string): boolean {
    return this.tools.has(toolName);
  }

  /**
   * Get tool count
   */
  getToolCount(): number {
    return this.tools.size;
  }
}
