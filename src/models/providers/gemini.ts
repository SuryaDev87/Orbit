// =============================================================================
// GEMINI PROVIDER
// Implements AI model generation using Google Gemini's API
// =============================================================================

import { GoogleGenerativeAI, Content, Part } from '@google/generative-ai';
import {
  ChatMessage,
  ChatOptions,
  ChatResponse,
  ModelProvider,
  ToolDefinition,
} from '../../core/types';
import { BaseProvider } from './base';

export class GeminiProvider extends BaseProvider {
  readonly providerName: ModelProvider = 'gemini';
  private genAI: GoogleGenerativeAI | null = null;
  private apiKey: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.GEMINI_API_KEY || '';
    if (this.apiKey) {
      this.genAI = new GoogleGenerativeAI(this.apiKey);
    }
  }

  /**
   * Check if the provider is configured and ready
   */
  isReady(): boolean {
    return !!this.genAI;
  }

  /**
   * Update the API key
   */
  setApiKey(key: string): void {
    this.apiKey = key;
    this.genAI = new GoogleGenerativeAI(key);
  }

  /**
   * Generate a chat response
   */
  async generate(
    messages: ChatMessage[],
    options: ChatOptions = {},
    model: string = 'gemini-1.5-flash'
  ): Promise<ChatResponse> {
    if (!this.genAI) {
      throw new Error('Gemini client not initialized. Set API key first.');
    }

    const generativeModel = this.genAI.getGenerativeModel({
      model,
      systemInstruction: messages.find((m) => m.role === 'system')?.content || undefined,
    });

    // Convert messages to Gemini format
    const history: Content[] = [];
    const userMessages: ChatMessage[] = [];

    for (const msg of messages) {
      if (msg.role === 'user') {
        userMessages.push(msg);
      } else if (msg.role === 'assistant' && msg.content) {
        history.push({
          role: 'model',
          parts: [{ text: msg.content } as Part],
        });
      }
    }

    // Start a chat session
    const chat = generativeModel.startChat({ history });

    // Send the last user message
    const lastUserMessage = userMessages[userMessages.length - 1];
    if (!lastUserMessage) {
      throw new Error('No user message found');
    }

    const result = await chat.sendMessage(lastUserMessage.content);
    const response = result.response;

    // Parse tool calls if present (Gemini 1.5+ supports function calling)
    const text = response.text();

    // Estimate token usage (Gemini doesn't always provide exact counts)
    const estimatedTokens = Math.ceil(text.length / 4);

    return {
      content: text,
      model,
      provider: 'gemini',
      usage: {
        promptTokens: estimatedTokens,
        completionTokens: estimatedTokens,
        totalTokens: estimatedTokens * 2,
      },
    };
  }
}
