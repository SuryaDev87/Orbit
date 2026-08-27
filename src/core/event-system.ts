// =============================================================================
// ORBIT EVENT SYSTEM
// Decoupled event bus for communication between Orbit components
// =============================================================================

import { OrbitEvent, OrbitEventType, EventHandler } from './types';

export class EventSystem {
  private handlers: Map<OrbitEventType, Set<EventHandler>> = new Map();
  private eventLog: OrbitEvent[] = [];
  private maxLogSize: number = 1000;

  constructor() {}

  /**
   * Subscribe to an event type
   */
  on(type: OrbitEventType, handler: EventHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);

    // Return unsubscribe function
    return () => {
      this.handlers.get(type)?.delete(handler);
    };
  }

  /**
   * Subscribe to an event type (one-time)
   */
  once(type: OrbitEventType, handler: EventHandler): () => void {
    const wrapper: EventHandler = async (event) => {
      this.off(type, wrapper);
      await handler(event);
    };
    return this.on(type, wrapper);
  }

  /**
   * Unsubscribe from an event type
   */
  off(type: OrbitEventType, handler: EventHandler): void {
    this.handlers.get(type)?.delete(handler);
  }

  /**
   * Emit an event
   */
  async emit(type: OrbitEventType, data: Record<string, unknown> = {}, source?: string): Promise<void> {
    const event: OrbitEvent = {
      type,
      timestamp: new Date(),
      data,
      source,
    };

    // Log the event
    this.eventLog.push(event);
    if (this.eventLog.length > this.maxLogSize) {
      this.eventLog.shift();
    }

    // Notify handlers
    const handlers = this.handlers.get(type);
    if (handlers) {
      const promises = Array.from(handlers).map(async (handler) => {
        try {
          await handler(event);
        } catch (error) {
          console.error(`Event handler error for ${type}:`, error);
        }
      });
      await Promise.all(promises);
    }
  }

  /**
   * Get recent events
   */
  getRecentEvents(count: number = 50): OrbitEvent[] {
    return this.eventLog.slice(-count);
  }

  /**
   * Get events of a specific type
   */
  getEventsByType(type: OrbitEventType, count: number = 50): OrbitEvent[] {
    return this.eventLog
      .filter((e) => e.type === type)
      .slice(-count);
  }

  /**
   * Clear event log
   */
  clearLog(): void {
    this.eventLog = [];
  }

  /**
   * Get handler count for a type
   */
  handlerCount(type: OrbitEventType): number {
    return this.handlers.get(type)?.size ?? 0;
  }

  /**
   * Get all registered event types
   */
  registeredTypes(): OrbitEventType[] {
    return Array.from(this.handlers.keys());
  }

  /**
   * Remove all handlers
   */
  removeAllHandlers(): void {
    this.handlers.clear();
  }
}
