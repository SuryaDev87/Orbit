// =============================================================================
// MODEL ROUTER
// Selects and routes AI requests to the appropriate model provider
// Supports offline mode with automatic fallback to local models
// =============================================================================

import {
  ChatMessage,
  ChatOptions,
  ChatResponse,
  ModelProvider,
  ModelCapabilities,
} from '../core/types';
import { BaseProvider, getModelDefinition, MODEL_REGISTRY } from './providers/base';
import { OpenAIProvider } from './providers/openai';
import { GeminiProvider } from './providers/gemini';
import { OllamaProvider } from './providers/ollama';
import { EventSystem } from '../core/event-system';

export interface RouterConfig {
  defaultProvider: ModelProvider;
  defaultModel: string;
  offlineMode?: boolean;
  autoFallback?: boolean;
}

export interface OfflineState {
  isOffline: boolean;
  lastOnlineCheck: Date | null;
  localModelAvailable: boolean;
}

export class ModelRouter {
  private providers: Map<ModelProvider, BaseProvider> = new Map();
  private config: RouterConfig;
  private events: EventSystem;
  private offlineState: OfflineState = {
    isOffline: false,
    lastOnlineCheck: null,
    localModelAvailable: false,
  };
  private onlineCheckInterval: NodeJS.Timeout | null = null;

  constructor(config: RouterConfig, events: EventSystem) {
    this.config = {
      autoFallback: true,
      ...config,
    };
    this.events = events;
  }

  /**
   * Register a model provider
   */
  registerProvider(provider: BaseProvider): void {
    this.providers.set(provider.providerName, provider);
  }

  /**
   * Set the default provider and model
   */
  setDefault(provider: ModelProvider, model: string): void {
    this.config.defaultProvider = provider;
    this.config.defaultModel = model;
  }

  /**
   * Enable or disable offline mode
   */
  setOfflineMode(enabled: boolean): void {
    this.config.offlineMode = enabled;
    if (enabled) {
      this.offlineState.isOffline = true;
      this.events.emit('model:offline', { enabled }, 'model-router');
    } else {
      this.offlineState.isOffline = false;
      this.events.emit('model:online', { enabled }, 'model-router');
    }
  }

  /**
   * Get current offline state
   */
  getOfflineState(): OfflineState {
    return { ...this.offlineState };
  }

  /**
   * Get the local Ollama provider if registered
   */
  private getLocalProvider(): OllamaProvider | undefined {
    const provider = this.providers.get('local');
    if (provider instanceof OllamaProvider) {
      return provider;
    }
    return undefined;
  }

  /**
   * Start automatic online/offline detection
   */
  startOnlineDetection(intervalMs: number = 30000): void {
    this.stopOnlineDetection();

    // Check immediately
    this.checkOnlineStatus();

    // Then check periodically
    this.onlineCheckInterval = setInterval(() => {
      this.checkOnlineStatus();
    }, intervalMs);
  }

  /**
   * Stop automatic online/offline detection
   */
  stopOnlineDetection(): void {
    if (this.onlineCheckInterval) {
      clearInterval(this.onlineCheckInterval);
      this.onlineCheckInterval = null;
    }
  }

  /**
   * Check if we're online by testing cloud providers
   */
  private async checkOnlineStatus(): Promise<void> {
    const wasOffline = this.offlineState.isOffline;

    try {
      // Try to reach a cloud provider endpoint
      const response = await fetch('https://api.openai.com/v1/models', {
        method: 'HEAD',
        signal: AbortSignal.timeout(5000),
      });
      this.offlineState.isOffline = !response.ok;
    } catch {
      this.offlineState.isOffline = true;
    }

    this.offlineState.lastOnlineCheck = new Date();

    // Check if local model is available
    const localProvider = this.getLocalProvider();
    if (localProvider) {
      this.offlineState.localModelAvailable = localProvider.isReady();
    }

    // Emit events on state change
    if (wasOffline && !this.offlineState.isOffline) {
      await this.events.emit('model:online', {}, 'model-router');
    } else if (!wasOffline && this.offlineState.isOffline) {
      await this.events.emit('model:offline', {}, 'model-router');
    }
  }

  /**
   * Generate a response using the default model
   */
  async generate(
    messages: ChatMessage[],
    options?: ChatOptions
  ): Promise<ChatResponse> {
    return this.generateWithModel(
      this.config.defaultProvider,
      this.config.defaultModel,
      messages,
      options
    );
  }

  /**
   * Generate a response with a specific model, with automatic fallback
   */
  async generateWithModel(
    provider: ModelProvider,
    model: string,
    messages: ChatMessage[],
    options?: ChatOptions
  ): Promise<ChatResponse> {
    // If offline mode is enabled or we're offline, force local model
    if (this.offlineState.isOffline || this.config.offlineMode) {
      if (provider !== 'local') {
        const localProvider = this.getLocalProvider();
        if (localProvider && this.offlineState.localModelAvailable) {
          await this.events.emit(
            'model:fallback',
            { from: provider, to: 'local', reason: 'offline' },
            'model-router'
          );
          provider = 'local';
          model = localProvider.getDefaultModel();
        } else if (!this.config.autoFallback) {
          throw new Error(
            'Offline mode is enabled but no local model is available. Install Ollama and pull a model.'
          );
        }
      }
    }

    const providerInstance = this.providers.get(provider);

    if (!providerInstance) {
      // If provider not found and auto-fallback is enabled, try local
      if (this.config.autoFallback) {
        const localProvider = this.getLocalProvider();
        if (localProvider && this.offlineState.localModelAvailable) {
          await this.events.emit(
            'model:fallback',
            { from: provider, to: 'local', reason: 'provider-not-found' },
            'model-router'
          );
          return this.generateWithModel('local', localProvider.getDefaultModel(), messages, options);
        }
      }

      throw new Error(
        `Provider "${provider}" not registered. Available: ${Array.from(this.providers.keys()).join(', ')}`
      );
    }

    // Check if provider is ready
    const isReady = providerInstance.isReady();
    if (!isReady) {
      // If provider not ready and auto-fallback is enabled, try local
      if (this.config.autoFallback) {
        const localProvider = this.getLocalProvider();
        if (localProvider && this.offlineState.localModelAvailable) {
          await this.events.emit(
            'model:fallback',
            { from: provider, to: 'local', reason: 'provider-not-ready' },
            'model-router'
          );
          return this.generateWithModel('local', localProvider.getDefaultModel(), messages, options);
        }
      }

      throw new Error(
        `Provider "${provider}" is not ready. Check configuration.`
      );
    }

    await this.events.emit('model:request', { provider, model }, 'model-router');

    try {
      const response = await providerInstance.generate(messages, options, model);

      await this.events.emit(
        'model:response',
        { provider, model, tokens: response.usage },
        'model-router'
      );

      return response;
    } catch (error) {
      // If request fails and auto-fallback is enabled, try local
      if (this.config.autoFallback && provider !== 'local') {
        const localProvider = this.getLocalProvider();
        if (localProvider && this.offlineState.localModelAvailable) {
          await this.events.emit(
            'model:fallback',
            { from: provider, to: 'local', reason: 'request-failed' },
            'model-router'
          );
          return this.generateWithModel('local', localProvider.getDefaultModel(), messages, options);
        }
      }
      throw error;
    }
  }

  /**
   * Auto-select a model based on task requirements
   */
  async selectModel(requirements: {
    needVision?: boolean;
    needCode?: boolean;
    needFunctionCalling?: boolean;
    preferOffline?: boolean;
    maxCost?: number;
  }): Promise<{ provider: ModelProvider; model: string }> {
    // If prefer offline or currently offline, prefer local models
    if (requirements.preferOffline || this.offlineState.isOffline) {
      if (this.offlineState.localModelAvailable) {
        const localProvider = this.getLocalProvider();
        if (localProvider) {
          return {
            provider: 'local',
            model: localProvider.getDefaultModel(),
          };
        }
      }
    }

    // Find models that match requirements
    const candidates = MODEL_REGISTRY.filter((m) => {
      if (requirements.needVision && !m.capabilities.vision) return false;
      if (requirements.needCode && !m.capabilities.code) return false;
      if (requirements.needFunctionCalling && !m.capabilities.functionCalling) return false;
      return true;
    });

    // Filter to only registered providers
    const available: typeof candidates = [];
    for (const m of candidates) {
      const provider = this.providers.get(m.provider);
      if (provider && provider.isReady()) {
        available.push(m);
      }
    }

    if (available.length === 0) {
      // Fallback to local if available
      const localProvider = this.getLocalProvider();
      if (localProvider && this.offlineState.localModelAvailable) {
        return {
          provider: 'local',
          model: localProvider.getDefaultModel(),
        };
      }

      // Fallback to default
      return {
        provider: this.config.defaultProvider,
        model: this.config.defaultModel,
      };
    }

    // Sort by cost (cheapest first)
    available.sort((a, b) => {
      const costA = a.costPer1kInput + a.costPer1kOutput;
      const costB = b.costPer1kInput + b.costPer1kOutput;
      return costA - costB;
    });

    return {
      provider: available[0].provider,
      model: available[0].model,
    };
  }

  /**
   * Get available providers
   */
  getAvailableProviders(): string[] {
    const available: string[] = [];
    for (const [name, provider] of this.providers.entries()) {
      if (provider.isReady()) {
        available.push(name);
      }
    }
    return available;
  }

  /**
   * Check if a provider is available
   */
  isProviderAvailable(provider: ModelProvider): boolean {
    const p = this.providers.get(provider);
    if (!p) return false;
    return p.isReady();
  }

  /**
   * Get current default model info
   */
  getDefaultInfo(): { provider: ModelProvider; model: string; definition: ReturnType<typeof getModelDefinition> } {
    return {
      provider: this.config.defaultProvider,
      model: this.config.defaultModel,
      definition: getModelDefinition(this.config.defaultProvider, this.config.defaultModel),
    };
  }

  /**
   * Get offline configuration
   */
  getConfig(): RouterConfig {
    return { ...this.config };
  }
}
