// =============================================================================
// CROSS-DEVICE SYNC
// Communication layer for syncing Orbit state between PC and Android
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { EventEmitter } from 'events';

/**
 * Device information
 */
export interface DeviceInfo {
  id: string;
  name: string;
  platform: 'pc' | 'android';
  lastSeen: Date;
  capabilities: string[];
}

/**
 * Sync message
 */
export interface SyncMessage {
  id: string;
  type: 'memory' | 'task' | 'command' | 'status' | 'heartbeat';
  from: string;
  to: string;
  data: Record<string, unknown>;
  timestamp: Date;
}

/**
 * Sync configuration
 */
export interface SyncConfig {
  enabled: boolean;
  syncPath: string;
  deviceId: string;
  deviceName: string;
  autoSync: boolean;
  syncInterval: number; // seconds
}

/**
 * Cross-device sync manager
 * Uses a shared filesystem path for synchronization
 * (Can be replaced with WebSocket/P2P in the future)
 */
export class SyncManager extends EventEmitter {
  private config: SyncConfig;
  private devices: Map<string, DeviceInfo> = new Map();
  private messageQueue: SyncMessage[] = [];
  private syncTimer: ReturnType<typeof setInterval> | null = null;

  constructor(config: SyncConfig) {
    super();
    this.config = config;
    this.ensureDir(config.syncPath);
    this.ensureDir(path.join(config.syncPath, '.orbit-sync'));
  }

  /**
   * Initialize sync
   */
  async init(): Promise<void> {
    // Register this device
    this.registerDevice({
      id: this.config.deviceId,
      name: this.config.deviceName,
      platform: process.platform === 'win32' || process.platform === 'darwin' ? 'pc' : 'android',
      lastSeen: new Date(),
      capabilities: ['memory', 'tasks', 'files'],
    });

    // Load existing devices
    this.loadDevices();

    // Start auto-sync if enabled
    if (this.config.autoSync) {
      this.startAutoSync();
    }

    // Process any pending messages
    await this.processPendingMessages();
  }

  /**
   * Register a device
   */
  registerDevice(device: DeviceInfo): void {
    this.devices.set(device.id, device);
    this.saveDevices();
  }

  /**
   * Get all known devices
   */
  getDevices(): DeviceInfo[] {
    return Array.from(this.devices.values());
  }

  /**
   * Send a sync message to another device
   */
  async sendMessage(to: string, type: SyncMessage['type'], data: Record<string, unknown>): Promise<void> {
    const message: SyncMessage = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      type,
      from: this.config.deviceId,
      to,
      data,
      timestamp: new Date(),
    };

    // Write message to shared sync directory
    const messagePath = path.join(
      this.config.syncPath,
      '.orbit-sync',
      'messages',
      `${message.id}.json`
    );

    this.ensureDir(path.dirname(messagePath));
    fs.writeFileSync(messagePath, JSON.stringify(message, null, 2), 'utf-8');

    this.emit('message:sent', message);
  }

  /**
   * Process pending messages addressed to this device
   */
  private async processPendingMessages(): Promise<void> {
    const messagesDir = path.join(this.config.syncPath, '.orbit-sync', 'messages');

    if (!fs.existsSync(messagesDir)) return;

    const files = fs.readdirSync(messagesDir).filter((f) => f.endsWith('.json'));

    for (const file of files) {
      try {
        const messagePath = path.join(messagesDir, file);
        const message: SyncMessage = JSON.parse(fs.readFileSync(messagePath, 'utf-8'));

        if (message.to === this.config.deviceId || message.to === '*') {
          this.emit('message:received', message);

          // Process based on type
          switch (message.type) {
            case 'memory':
              this.emit('sync:memory', message.data);
              break;
            case 'task':
              this.emit('sync:task', message.data);
              break;
            case 'command':
              this.emit('sync:command', message.data);
              break;
            case 'heartbeat':
              this.updateDeviceLastSeen(message.from);
              break;
          }
        }

        // Delete processed message
        fs.unlinkSync(messagePath);
      } catch (error) {
        console.error(`Failed to process message ${file}:`, error);
      }
    }
  }

  /**
   * Start automatic sync
   */
  private startAutoSync(): void {
    this.syncTimer = setInterval(async () => {
      await this.processPendingMessages();
      await this.sendHeartbeat();
    }, this.config.syncInterval * 1000);
  }

  /**
   * Stop automatic sync
   */
  stopAutoSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  /**
   * Send heartbeat
   */
  private async sendHeartbeat(): Promise<void> {
    // Broadcast heartbeat to all known devices
    for (const device of this.devices.values()) {
      if (device.id !== this.config.deviceId) {
        await this.sendMessage(device.id, 'heartbeat', {
          platform: process.platform,
          uptime: process.uptime(),
        });
      }
    }
  }

  /**
   * Update device last seen
   */
  private updateDeviceLastSeen(deviceId: string): void {
    const device = this.devices.get(deviceId);
    if (device) {
      device.lastSeen = new Date();
      this.saveDevices();
    }
  }

  /**
   * Sync memory notes to another device
   */
  async syncMemory(targetDevice: string, notes: Record<string, unknown>): Promise<void> {
    await this.sendMessage(targetDevice, 'memory', {
      action: 'sync',
      notes,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Sync tasks to another device
   */
  async syncTasks(targetDevice: string, tasks: Record<string, unknown>): Promise<void> {
    await this.sendMessage(targetDevice, 'task', {
      action: 'sync',
      tasks,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Send a command to another device
   */
  async sendCommand(targetDevice: string, command: string, params: Record<string, unknown>): Promise<void> {
    await this.sendMessage(targetDevice, 'command', {
      command,
      params,
    });
  }

  /**
   * Get sync stats
   */
  getStats(): { devices: number; pendingMessages: number; lastSync: Date | null } {
    const messagesDir = path.join(this.config.syncPath, '.orbit-sync', 'messages');
    let pendingMessages = 0;

    if (fs.existsSync(messagesDir)) {
      pendingMessages = fs.readdirSync(messagesDir).filter((f) => f.endsWith('.json')).length;
    }

    return {
      devices: this.devices.size,
      pendingMessages,
      lastSync: new Date(),
    };
  }

  /**
   * Save devices to disk
   */
  private saveDevices(): void {
    const devicesPath = path.join(this.config.syncPath, '.orbit-sync', 'devices.json');
    const devices: Record<string, DeviceInfo> = {};
    for (const [id, device] of this.devices) {
      devices[id] = { ...device, lastSeen: device.lastSeen };
    }
    fs.writeFileSync(devicesPath, JSON.stringify(devices, null, 2), 'utf-8');
  }

  /**
   * Load devices from disk
   */
  private loadDevices(): void {
    const devicesPath = path.join(this.config.syncPath, '.orbit-sync', 'devices.json');
    if (fs.existsSync(devicesPath)) {
      try {
        const devices = JSON.parse(fs.readFileSync(devicesPath, 'utf-8'));
        for (const [id, device] of Object.entries(devices)) {
          this.devices.set(id, device as DeviceInfo);
        }
      } catch { /* ignore */ }
    }
  }

  private ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Shutdown sync
   */
  async shutdown(): Promise<void> {
    this.stopAutoSync();
    this.removeAllListeners();
  }
}
