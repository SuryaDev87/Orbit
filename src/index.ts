// =============================================================================
// ORBIT — Personal AI Operating Layer
// Main entry point for programmatic use
// =============================================================================

export { Orbit } from './core/orbit';
export { EventSystem } from './core/event-system';
export { PermissionSystem } from './core/permissions';
export { ToolRouter } from './core/tool-router';
export { ModelRouter } from './models/router';
export { ObsidianMemory } from './memory/obsidian';
export { Config } from './config/config';

// Types
export {
  Tool,
  ToolDefinition,
  ToolParameter,
  ToolResult,
  ChatMessage,
  ChatResponse,
  ModelProvider,
  ModelDefinition,
  ModelCapabilities,
  MemoryNote,
  MemorySearchResult,
  Task,
  TaskPriority,
  TaskStatus,
  OrbitConfig,
  PermissionLevel,
  OrbitEvent,
  OrbitEventType,
} from './core/types';
