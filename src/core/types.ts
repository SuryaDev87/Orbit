// =============================================================================
// ORBIT CORE TYPES
// Central type definitions for the entire Orbit system
// =============================================================================

// ---------------------------------------------------------------------------
// Permission Levels
// ---------------------------------------------------------------------------

export enum PermissionLevel {
  /** Can execute automatically - read operations, search, drafts */
  LOW = 'LOW',
  /** Normally requires confirmation - sends, installs, commits */
  MEDIUM = 'MEDIUM',
  /** Explicit confirmation required - destructive, irreversible, financial */
  HIGH = 'HIGH',
}

// ---------------------------------------------------------------------------
// Tool Interface
// ---------------------------------------------------------------------------

export interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  required: boolean;
  default?: unknown;
  enum?: string[];
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  category: string;
  parameters: ToolParameter[];
  permissionLevel: PermissionLevel;
}

export interface Tool extends ToolDefinition {
  execute(params: Record<string, unknown>): Promise<ToolResult>;
}

// ---------------------------------------------------------------------------
// Model Interface
// ---------------------------------------------------------------------------

export type ModelProvider =
  | 'openai'
  | 'gemini'
  | 'anthropic'
  | 'local'
  | 'custom';

export interface ModelCapabilities {
  chat: boolean;
  vision: boolean;
  code: boolean;
  functionCalling: boolean;
  streaming: boolean;
}

export interface ModelDefinition {
  provider: ModelProvider;
  model: string;
  displayName: string;
  capabilities: ModelCapabilities;
  costPer1kInput: number;
  costPer1kOutput: number;
  contextWindow: number;
  maxOutput: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'function' | 'tool';
  content: string;
  name?: string;
  toolCallId?: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none' | 'required' | { name: string };
}

export interface ChatResponse {
  content: string;
  model: string;
  provider: ModelProvider;
  toolCalls?: ToolCall[];
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Memory Interface
// ---------------------------------------------------------------------------

export interface MemoryNote {
  path: string;
  title: string;
  content: string;
  tags: string[];
  links: string[];
  created: Date;
  modified: Date;
  metadata: Record<string, unknown>;
}

export interface MemorySearchResult {
  note: MemoryNote;
  score: number;
  snippet: string;
}

// ---------------------------------------------------------------------------
// Task Interface
// ---------------------------------------------------------------------------

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: Date;
  tags: string[];
  project?: string;
  created: Date;
  modified: Date;
  completedAt?: Date;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface OrbitConfig {
  // Model settings
  defaultProvider: ModelProvider;
  defaultModel: string;
  apiKeys: {
    openai?: string;
    gemini?: string;
    anthropic?: string;
  };

  // Memory settings
  vaultPath: string;
  memoryPath: string;

  // Permission settings
  autoApproveLow: boolean;
  confirmMedium: boolean;
  confirmHigh: boolean;

  // UI settings
  verbose: boolean;
  theme: 'light' | 'dark' | 'auto';

  // Offline mode
  offlineMode: boolean;

  // Plugin settings
  enabledTools: string[];
  disabledTools: string[];
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export type OrbitEventType =
  | 'message'
  | 'tool:start'
  | 'tool:complete'
  | 'tool:error'
  | 'permission:request'
  | 'permission:granted'
  | 'permission:denied'
  | 'memory:read'
  | 'memory:write'
  | 'model:request'
  | 'model:response'
  | 'model:offline'
  | 'model:online'
  | 'model:fallback'
  | 'error'
  | 'system:ready'
  | 'system:shutdown';

export interface OrbitEvent {
  type: OrbitEventType;
  timestamp: Date;
  data: Record<string, unknown>;
  source?: string;
}

export type EventHandler = (event: OrbitEvent) => void | Promise<void>;

// ---------------------------------------------------------------------------
// Audit Log
// ---------------------------------------------------------------------------

export interface AuditEntry {
  timestamp: Date;
  action: string;
  tool?: string;
  model?: string;
  data?: Record<string, unknown>;
  result: 'success' | 'error' | 'denied';
}

// ---------------------------------------------------------------------------
// Platform
// ---------------------------------------------------------------------------

export type Platform = 'pc' | 'android' | 'web';

export interface PlatformCapabilities {
  platform: Platform;
  features: string[];
  limitations: string[];
}
