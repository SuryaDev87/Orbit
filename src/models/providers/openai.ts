// =============================================================================
// OPENAI PROVIDER
// Implements AI model generation using OpenAI's API
// =============================================================================

import OpenAI from 'openai';
import {
  ChatMessage,
  ChatOptions,
  ChatResponse,
  ModelProvider,
  ToolDefinition,
} from '../../core/types';
import { BaseProvider } from './base';

export class OpenAIProvider extends BaseProvider {
  readonly providerName: ModelProvider = 'openai';
  private client: OpenAI | null = null;
  private apiKey: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.OPENAI_API_KEY || '';
    if (this.apiKey) {
      this.client = new OpenAI({ apiKey: this.apiKey });
    }
  }

  /**
   * Check if the provider is configured and ready
   */
  isReady(): boolean {
    return !!this.client;
  }

  /**
   * Update the API key
   */
  setApiKey(key: string): void {
    this.apiKey = key;
    this.client = new OpenAI({ apiKey: key });
  }

  /**
   * Generate a chat response
   */
  async generate(
    messages: ChatMessage[],
    options: ChatOptions = {},
    model: string = 'gpt-4o-mini'
  ): Promise<ChatResponse> {
    if (!this.client) {
      throw new Error('OpenAI client not initialized. Set API key first.');
    }

    const formattedMessages = messages.map((m) => ({
      role: m.role as 'system' | 'user' | 'assistant',
      content: m.content,
    }));

    const requestParams: OpenAI.ChatCompletionCreateParams = {
      model,
      messages: formattedMessages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 2048,
    };

    // Add tools if provided
    if (options.tools && options.tools.length > 0) {
      requestParams.tools = options.tools.map((t) => this.formatTool(t));
      requestParams.tool_choice = (options.toolChoice as any) || 'auto';
    }

    const response = await this.client.chat.completions.create(requestParams);

    const choice = response.choices[0];
    const toolCalls = choice.message.tool_calls?.map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      arguments: JSON.parse(tc.function.arguments || '{}'),
    }));

    return {
      content: choice.message.content || '',
      model: response.model,
      provider: 'openai',
      toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens: response.usage?.prompt_tokens || 0,
        completionTokens: response.usage?.completion_tokens || 0,
        totalTokens: response.usage?.total_tokens || 0,
      },
    };
  }

  /**
   * Format a tool for OpenAI's API
   */
  private formatTool(tool: ToolDefinition): OpenAI.ChatCompletionTool {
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
          required: required.length > 0 ? required : undefined,
        },
      },
    };
  }
}
