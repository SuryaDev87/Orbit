// =============================================================================
// ORBIT CORE
// Main orchestrator that ties together all Orbit components
// =============================================================================

import * as path from 'path';
import { Config } from '../config/config';
import { EventSystem } from './event-system';
import { PermissionSystem } from './permissions';
import { ToolRouter } from './tool-router';
import { ModelRouter } from '../models/router';
import { ObsidianMemory } from '../memory/obsidian';
import { OpenAIProvider } from '../models/providers/openai';
import { GeminiProvider } from '../models/providers/gemini';
import { createObsidianTools } from '../tools/obsidian/obsidian-tools';
import { createFilesystemTools } from '../tools/filesystem/filesystem-tools';
import { createTerminalTools } from '../tools/terminal/terminal-tools';
import { createTaskTools } from '../tools/tasks/task-tools';
import { createGitTools } from '../tools/git/git-tools';
import { createWebTools } from '../tools/web/web-tools';
import { createBrowserTools } from '../tools/browser/browser-tools';
import { createDeveloperTools } from '../tools/developer/developer-tools';
import { createOfficeTools } from '../tools/office/office-tools';
import { createAndroidTools } from '../android/android-tools';
import { createGoogleTools } from '../tools/google/google-tools';
import { createYoutubeTools } from '../tools/youtube/youtube-tools';
import { createMapsTools } from '../tools/maps/maps-tools';
import { createAutomationTools } from '../tools/automation/automation-tools';
import { createAdvancedWebTools } from '../tools/web/advanced-web-tools';
import { createNotificationTools } from '../notifications/notifications';
import { createVoiceTools, VoiceConfig, detectVoiceEngines } from '../voice/voice';
import { PluginManager } from '../plugins/plugin-system';
import { SmartHomePlugin } from '../plugins/builtin/smart-home-plugin';
import {
  ChatMessage,
  ChatResponse,
  OrbitConfig,
  AuditEntry,
  ModelProvider,
} from './types';

export interface OrbitMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export class Orbit {
  readonly config: Config;
  readonly events: EventSystem;
  readonly permissions: PermissionSystem;
  readonly tools: ToolRouter;
  readonly models: ModelRouter;
  readonly memory: ObsidianMemory;
  readonly plugins: PluginManager;

  private conversationHistory: ChatMessage[] = [];
  private systemPrompt: string;
  private initialized: boolean = false;

  constructor(configPath?: string) {
    this.config = new Config(configPath);
    this.events = new EventSystem();
    this.permissions = new PermissionSystem();
    this.memory = new ObsidianMemory({
      vaultPath: '', // Will be set during init
      memoryPath: '',
    });
    this.tools = new ToolRouter(this.permissions, this.events);
    this.models = new ModelRouter(
      { defaultProvider: 'openai', defaultModel: 'gpt-4o-mini' },
      this.events
    );
    this.plugins = new PluginManager(path.join(configPath || '', 'plugins') || 'plugins');

    this.systemPrompt = this.buildSystemPrompt();
  }

  /**
   * Initialize Orbit and all its components
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    // 1. Load configuration
    await this.config.init();
    const cfg = this.config.getAll();

    // 2. Update memory paths from config
    (this.memory as any).vaultPath = cfg.vaultPath;
    (this.memory as any).memoryPath = cfg.memoryPath;

    // 3. Initialize model providers
    if (cfg.apiKeys.openai) {
      const openai = new OpenAIProvider(cfg.apiKeys.openai);
      this.models.registerProvider(openai);
    }
    if (cfg.apiKeys.gemini) {
      const gemini = new GeminiProvider(cfg.apiKeys.gemini);
      this.models.registerProvider(gemini);
    }

    // Set default model
    this.models.setDefault(cfg.defaultProvider as ModelProvider, cfg.defaultModel);

    // 4. Register tools
    this.registerTools(cfg);

    // 5. Set up event logging
    this.setupEventLogging();

    this.initialized = true;

    await this.events.emit('system:ready', {
      tools: this.tools.getToolCount(),
      providers: this.models.getAvailableProviders(),
    }, 'orbit');
  }

  /**
   * Register all tools
   */
  private registerTools(config: OrbitConfig): void {
    // Obsidian tools
    const obsidianTools = createObsidianTools(this.memory);
    obsidianTools.forEach((t) => this.tools.register(t));

    // Filesystem tools
    const fsTools = createFilesystemTools();
    fsTools.forEach((t) => this.tools.register(t));

    // Terminal tools
    const terminalTools = createTerminalTools();
    terminalTools.forEach((t) => this.tools.register(t));

    // Task tools
    const taskTools = createTaskTools(config.vaultPath);
    taskTools.forEach((t) => this.tools.register(t));

    // Git tools
    const gitTools = createGitTools();
    gitTools.forEach((t) => this.tools.register(t));

    // Web tools
    const webTools = createWebTools();
    webTools.forEach((t) => this.tools.register(t));

    // Browser tools
    const browserTools = createBrowserTools();
    browserTools.forEach((t) => this.tools.register(t));

    // Developer tools
    const devTools = createDeveloperTools();
    devTools.forEach((t) => this.tools.register(t));

    // Office tools
    const officeTools = createOfficeTools();
    officeTools.forEach((t) => this.tools.register(t));

    // Android tools (stubs - ready for Android client)
    const androidTools = createAndroidTools();
    androidTools.forEach((t) => this.tools.register(t));

    // Notification tools
    const notifTools = createNotificationTools();
    notifTools.forEach((t) => this.tools.register(t));

    // Voice tools (configurable)
    const voiceConfig: VoiceConfig = {
      enabled: true,
      sttEngine: 'none',
      ttsEngine: process.platform === 'win32' ? 'windows' : 'none',
      language: 'en-US',
    };
    const voiceTools = createVoiceTools(voiceConfig);
    voiceTools.forEach((t) => this.tools.register(t));

    // Google tools
    const googleTools = createGoogleTools();
    googleTools.forEach((t) => this.tools.register(t));

    // YouTube tools
    const youtubeTools = createYoutubeTools();
    youtubeTools.forEach((t) => this.tools.register(t));

    // Maps tools
    const mapsTools = createMapsTools();
    mapsTools.forEach((t) => this.tools.register(t));

    // Automation tools
    const autoTools = createAutomationTools();
    autoTools.forEach((t) => this.tools.register(t));

    // Advanced web tools
    const advWebTools = createAdvancedWebTools(config.vaultPath);
    advWebTools.forEach((t) => this.tools.register(t));

    // Plugin tools
    this.registerBuiltinPlugins();

    // Filter out disabled tools
    for (const disabled of config.disabledTools) {
      this.tools.unregister(disabled);
    }
  }

  /**
   * Register built-in plugins
   */
  private registerBuiltinPlugins(): void {
    const smartHome = new SmartHomePlugin();
    this.plugins.register(smartHome);
    smartHome.getTools().forEach((t) => this.tools.register(t));
  }

  /**
   * Set up event logging
   */
  private setupEventLogging(): void {
    if (!this.config.get('verbose')) return;

    this.events.on('tool:start', (e) => {
      console.log(`🔧 Tool: ${e.data.tool}`);
    });

    this.events.on('tool:complete', (e) => {
      console.log(`✅ Tool complete: ${e.data.tool}`);
    });

    this.events.on('tool:error', (e) => {
      console.log(`❌ Tool error: ${e.data.tool}`);
    });
  }

  /**
   * Build the system prompt for the AI
   */
  private buildSystemPrompt(): string {
    const toolList = this.tools.listTools();
    const toolDescriptions = toolList
      .map((t) => `  - ${t.name}: ${t.description} [${t.permissionLevel}]`)
      .join('\n');

    return `You are Orbit, a personal AI assistant and AI operating layer.

Your role is to help the user manage their digital life, memory, tasks, and projects.

You have access to the following tools:
${toolDescriptions}

IMPORTANT RULES:
1. Always use tools to interact with the user's data and system.
2. Never make up information - use tools to search, read, and verify.
3. When the user asks you to remember something, use obsidian.remember.
4. When the user asks about their tasks, use tasks.list or tasks.search.
5. When the user asks about their projects, search Obsidian memory.
6. Be concise and helpful.
7. If a tool fails, explain what happened and suggest alternatives.
8. For dangerous operations (deletes, pushes, etc.), warn the user first.

You are running on ${process.platform} (${process.arch}).
Current date: ${new Date().toISOString().split('T')[0]}.`;
  }

  /**
   * Process a user message and generate a response
   */
  async chat(userMessage: string): Promise<string> {
    if (!this.initialized) {
      throw new Error('Orbit not initialized. Call init() first.');
    }

    // Add user message to history
    this.conversationHistory.push({
      role: 'user',
      content: userMessage,
    });

    // Build messages for the model
    const messages: ChatMessage[] = [
      { role: 'system', content: this.systemPrompt },
      ...this.conversationHistory,
    ];

    // Generate response
    const response = await this.models.generate(messages, {
      tools: this.tools.getToolDefinitions(),
    });

    // Handle tool calls
    if (response.toolCalls && response.toolCalls.length > 0) {
      const toolResults = await this.executeToolCalls(response.toolCalls);

      // Add assistant message with tool calls
      this.conversationHistory.push({
        role: 'assistant',
        content: response.content || '',
      });

      // Add tool results
      for (const result of toolResults) {
        this.conversationHistory.push({
          role: 'tool',
          content: JSON.stringify(result),
          toolCallId: result.toolCallId,
        });
      }

      // Generate follow-up response with tool results
      const followUpMessages: ChatMessage[] = [
        { role: 'system', content: this.systemPrompt },
        ...this.conversationHistory,
      ];

      const followUp = await this.models.generate(followUpMessages);

      this.conversationHistory.push({
        role: 'assistant',
        content: followUp.content,
      });

      return followUp.content;
    }

    // No tool calls - just a regular response
    this.conversationHistory.push({
      role: 'assistant',
      content: response.content,
    });

    return response.content;
  }

  /**
   * Execute tool calls from the model
   */
  private async executeToolCalls(
    toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>
  ): Promise<Array<{ toolCallId: string; name: string; result: unknown }>> {
    const results: Array<{ toolCallId: string; name: string; result: unknown }> = [];

    for (const call of toolCalls) {
      const result = await this.tools.execute(call.name, call.arguments);
      results.push({
        toolCallId: call.id,
        name: call.name,
        result,
      });
    }

    return results;
  }

  /**
   * Clear conversation history
   */
  clearConversation(): void {
    this.conversationHistory = [];
  }

  /**
   * Get conversation history
   */
  getHistory(): OrbitMessage[] {
    return this.conversationHistory.map((msg) => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content,
      timestamp: new Date(),
    }));
  }

  /**
   * Get system status
   */
  getStatus(): {
    initialized: boolean;
    tools: number;
    providers: string[];
    defaultModel: string;
    vaultPath: string;
    memoryStats: { totalNotes: number; totalSize: number; tags: number };
  } {
    return {
      initialized: this.initialized,
      tools: this.tools.getToolCount(),
      providers: this.models.getAvailableProviders(),
      defaultModel: `${this.models.getDefaultInfo().provider}/${this.models.getDefaultInfo().model}`,
      vaultPath: this.config.get('vaultPath') as string,
      memoryStats: this.memory.getStats(),
    };
  }

  /**
   * Get audit log
   */
  getAuditLog(count?: number): AuditEntry[] {
    return this.permissions.getAuditLog(count);
  }
}
