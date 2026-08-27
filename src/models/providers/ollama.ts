// =============================================================================
// OLLAMA PROVIDER
// Implements AI model generation using local Ollama API
// =============================================================================

import {
  ChatMessage,
  ChatOptions,
  ChatResponse,
  ModelProvider,
  ToolDefinition,
} from '../../core/types';
import { BaseProvider } from './base';

export interface OllamaConfig {
  baseUrl?: string;
  model?: string;
}

export class OllamaProvider extends BaseProvider {
  readonly providerName: ModelProvider = 'local';
  private baseUrl: string;
  private defaultModel: string;
  private _isReady: boolean = false;
  private _lastCheck: number = 0;
  private static readonly CHECK_INTERVAL = 10000; // 10 seconds

  constructor(config?: OllamaConfig) {
    super();
    this.baseUrl = config?.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.defaultModel = config?.model || process.env.OLLAMA_MODEL || 'llama3.2';
    // Start async check in background
    this.checkReady();
  }

  /**
   * Check if Ollama is running and ready (synchronous, cached)
   */
  isReady(): boolean {
    // Refresh cache if stale
    if (Date.now() - this._lastCheck > OllamaProvider.CHECK_INTERVAL) {
      this.checkReady(); // Fire and forget
    }
    return this._isReady;
  }

  /**
   * Async check for ready status (updates cached value)
   */
  private async checkReady(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: controller.signal,
      });
      
      clearTimeout(timeout);
      this._isReady = response.ok;
    } catch {
      this._isReady = false;
    }
    this._lastCheck = Date.now();
  }

  /**
   * Force a ready check and return the result
   */
  async checkIsReady(): Promise<boolean> {
    await this.checkReady();
    return this._isReady;
  }

  /**
   * Get available models from Ollama
   */
  async getAvailableModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      if (!response.ok) return [];

      const data = await response.json() as { models?: Array<{ name: string }> };
      return data.models?.map((m) => m.name) || [];
    } catch {
      return [];
    }
  }

  /**
   * Pull/download a model from Ollama
   */
  async pullModel(model: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: model }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Generate a chat response
   */
  async generate(
    messages: ChatMessage[],
    options: ChatOptions = {},
    model?: string
  ): Promise<ChatResponse> {
    const selectedModel = model || this.defaultModel;

    // Convert messages to Ollama format
    const ollamaMessages = messages.map((m) => ({
      role: m.role as 'system' | 'user' | 'assistant',
      content: m.content,
    }));

    const requestBody: Record<string, unknown> = {
      model: selectedModel,
      messages: ollamaMessages,
      stream: false,
      options: {
        temperature: options.temperature ?? 0.7,
        num_predict: options.maxTokens ?? 2048,
      },
    };

    // Add tool formatting if tools are provided
    if (options.tools && options.tools.length > 0) {
      requestBody.tools = options.tools.map((t) => this.formatToolForOllama(t));
    }

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Ollama request failed: ${error}`);
    }

    const data = await response.json() as {
      message?: { content: string; tool_calls?: Array<{ function: { name: string; arguments: Record<string, unknown> } }> };
      eval_count?: number;
      eval_duration?: number;
    };

    const message = data.message;

    // Parse tool calls if present
    const toolCalls = message?.tool_calls?.map((tc, i) => ({
      id: `ollama_call_${i}_${Date.now()}`,
      name: tc.function.name,
      arguments: tc.function.arguments || {},
    }));

    // Estimate token usage
    const completionTokens = data.eval_count || Math.ceil((message?.content?.length || 0) / 4);
    const promptTokens = Math.ceil(
      messages.reduce((acc, m) => acc + m.content.length, 0) / 4
    );

    return {
      content: message?.content || '',
      model: selectedModel,
      provider: 'local',
      toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    };
  }

  /**
   * Format a tool for Ollama's API
   */
  private formatToolForOllama(tool: ToolDefinition): {
    type: string;
    function: {
      name: string;
      description: string;
      parameters: {
        type: string;
        properties: Record<string, unknown>;
        required: string[];
      };
    };
  } {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const param of tool.parameters) {
      properties[param.name] = {
        type: param.type,
        description: param.description,
        ...(param.enum ? { enum: param.enum } : {}),
        ...(param.default !== undefined ? { default: param.default } : {}),
      };
      if (param.required) {
        required.push(param.name);
      }
    }

    return {
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: 'object',
          properties,
          required,
        },
      },
    };
  }

  /**
   * Set the base URL
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url;
    this._lastCheck = 0; // Force recheck
  }

  /**
   * Set the default model
   */
  setDefaultModel(model: string): void {
    this.defaultModel = model;
  }

  /**
   * Get the base URL
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Get the default model
   */
  getDefaultModel(): string {
    return this.defaultModel;
  }
}
