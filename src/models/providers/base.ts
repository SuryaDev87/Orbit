// =============================================================================
// BASE MODEL PROVIDER
// Abstract base class for all AI model providers
// =============================================================================

import {
  ChatMessage,
  ChatOptions,
  ChatResponse,
  ModelDefinition,
  ModelCapabilities,
  ModelProvider,
} from '../../core/types';

export abstract class BaseProvider {
  abstract readonly providerName: ModelProvider;

  /**
   * Generate a chat response
   */
  abstract generate(
    messages: ChatMessage[],
    options?: ChatOptions,
    model?: string
  ): Promise<ChatResponse>;

  /**
   * Check if the provider is configured and ready
   */
  abstract isReady(): boolean;

  /**
   * Get provider name
   */
  getProviderName(): string {
    return this.providerName;
  }

  /**
   * Helper: Create a system message
   */
  protected systemMessage(content: string): ChatMessage {
    return { role: 'system', content };
  }

  /**
   * Helper: Create a user message
   */
  protected userMessage(content: string): ChatMessage {
    return { role: 'user', content };
  }

  /**
   * Helper: Create an assistant message
   */
  protected assistantMessage(content: string): ChatMessage {
    return { role: 'assistant', content };
  }
}

/**
 * Registry of available model definitions
 */
export const MODEL_REGISTRY: ModelDefinition[] = [
  // OpenAI models
  {
    provider: 'openai',
    model: 'gpt-4o',
    displayName: 'GPT-4o',
    capabilities: { chat: true, vision: true, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.005,
    costPer1kOutput: 0.015,
    contextWindow: 128000,
    maxOutput: 16384,
  },
  {
    provider: 'openai',
    model: 'gpt-4o-mini',
    displayName: 'GPT-4o Mini',
    capabilities: { chat: true, vision: true, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
    contextWindow: 128000,
    maxOutput: 16384,
  },
  {
    provider: 'openai',
    model: 'gpt-3.5-turbo',
    displayName: 'GPT-3.5 Turbo',
    capabilities: { chat: true, vision: false, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.0005,
    costPer1kOutput: 0.0015,
    contextWindow: 16385,
    maxOutput: 4096,
  },
  // Gemini models
  {
    provider: 'gemini',
    model: 'gemini-1.5-pro',
    displayName: 'Gemini 1.5 Pro',
    capabilities: { chat: true, vision: true, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.00125,
    costPer1kOutput: 0.005,
    contextWindow: 2097152,
    maxOutput: 8192,
  },
  {
    provider: 'gemini',
    model: 'gemini-1.5-flash',
    displayName: 'Gemini 1.5 Flash',
    capabilities: { chat: true, vision: true, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.000075,
    costPer1kOutput: 0.0003,
    contextWindow: 1048576,
    maxOutput: 8192,
  },
  {
    provider: 'gemini',
    model: 'gemini-2.0-flash',
    displayName: 'Gemini 2.0 Flash',
    capabilities: { chat: true, vision: true, code: true, functionCalling: true, streaming: true },
    costPer1kInput: 0.0001,
    costPer1kOutput: 0.0004,
    contextWindow: 1048576,
    maxOutput: 8192,
  },
  // Local Ollama models
  {
    provider: 'local',
    model: 'llama3.2',
    displayName: 'Llama 3.2 (Local)',
    capabilities: { chat: true, vision: false, code: true, functionCalling: true, streaming: false },
    costPer1kInput: 0,
    costPer1kOutput: 0,
    contextWindow: 131072,
    maxOutput: 8192,
  },
  {
    provider: 'local',
    model: 'llama3.1',
    displayName: 'Llama 3.1 (Local)',
    capabilities: { chat: true, vision: false, code: true, functionCalling: true, streaming: false },
    costPer1kInput: 0,
    costPer1kOutput: 0,
    contextWindow: 131072,
    maxOutput: 8192,
  },
  {
    provider: 'local',
    model: 'codellama',
    displayName: 'Code Llama (Local)',
    capabilities: { chat: true, vision: false, code: true, functionCalling: false, streaming: false },
    costPer1kInput: 0,
    costPer1kOutput: 0,
    contextWindow: 16384,
    maxOutput: 4096,
  },
  {
    provider: 'local',
    model: 'mistral',
    displayName: 'Mistral (Local)',
    capabilities: { chat: true, vision: false, code: true, functionCalling: true, streaming: false },
    costPer1kInput: 0,
    costPer1kOutput: 0,
    contextWindow: 32768,
    maxOutput: 8192,
  },
  {
    provider: 'local',
    model: 'phi3',
    displayName: 'Phi-3 (Local)',
    capabilities: { chat: true, vision: false, code: true, functionCalling: true, streaming: false },
    costPer1kInput: 0,
    costPer1kOutput: 0,
    contextWindow: 131072,
    maxOutput: 4096,
  },
];

/**
 * Get model definition by provider and model name
 */
export function getModelDefinition(provider: string, model: string): ModelDefinition | undefined {
  return MODEL_REGISTRY.find(
    (m) => m.provider === provider && m.model === model
  );
}

/**
 * Get all models for a provider
 */
export function getModelsForProvider(provider: string): ModelDefinition[] {
  return MODEL_REGISTRY.filter((m) => m.provider === provider);
}
