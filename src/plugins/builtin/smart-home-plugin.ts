// =============================================================================
// SMART HOME PLUGIN (Example Built-in Plugin)
// Demonstrates the plugin system with a smart home control plugin
// =============================================================================

import { Tool, PermissionLevel, ToolResult } from '../../core/types';
import { PluginManifest } from '../plugin-system';
import { Plugin } from '../plugin-system';

/**
 * Tool: home.get_devices
 */
export class HomeGetDevicesTool implements Tool {
  name = 'home.get_devices';
  description = 'List all available smart home devices';
  category = 'smart-home';
  permissionLevel = PermissionLevel.LOW;
  parameters = [];

  async execute(): Promise<ToolResult> {
    // Placeholder - would connect to actual smart home API
    return {
      success: true,
      data: {
        devices: [
          { id: 'light-1', name: 'Living Room Light', type: 'light', state: 'off' },
          { id: 'light-2', name: 'Bedroom Light', type: 'light', state: 'on' },
          { id: 'thermostat-1', name: 'Main Thermostat', type: 'thermostat', state: '72°F' },
          { id: 'lock-1', name: 'Front Door Lock', type: 'lock', state: 'locked' },
        ],
        note: 'This is a placeholder. Connect a real smart home API to use actual devices.',
      },
    };
  }
}

/**
 * Tool: home.turn_on
 */
export class HomeTurnOnTool implements Tool {
  name = 'home.turn_on';
  description = 'Turn on a smart home device';
  category = 'smart-home';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'deviceId',
      type: 'string' as const,
      description: 'ID of the device to turn on',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const deviceId = params.deviceId as string;
    return {
      success: true,
      data: {
        deviceId,
        action: 'turn_on',
        note: 'Placeholder - connect a real smart home API',
      },
    };
  }
}

/**
 * Tool: home.turn_off
 */
export class HomeTurnOffTool implements Tool {
  name = 'home.turn_off';
  description = 'Turn off a smart home device';
  category = 'smart-home';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'deviceId',
      type: 'string' as const,
      description: 'ID of the device to turn off',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const deviceId = params.deviceId as string;
    return {
      success: true,
      data: {
        deviceId,
        action: 'turn_off',
        note: 'Placeholder - connect a real smart home API',
      },
    };
  }
}

/**
 * Smart Home Plugin
 */
export class SmartHomePlugin implements Plugin {
  manifest: PluginManifest = {
    name: 'smart-home',
    version: '0.1.0',
    description: 'Smart home device control (placeholder - connect your own API)',
    author: 'Orbit',
    permissions: [PermissionLevel.LOW, PermissionLevel.MEDIUM],
    tools: [
      {
        name: 'home.get_devices',
        description: 'List all available smart home devices',
        category: 'smart-home',
        permissionLevel: PermissionLevel.LOW,
        parameters: [],
      },
      {
        name: 'home.turn_on',
        description: 'Turn on a smart home device',
        category: 'smart-home',
        permissionLevel: PermissionLevel.MEDIUM,
        parameters: [
          { name: 'deviceId', type: 'string', description: 'Device ID', required: true },
        ],
      },
      {
        name: 'home.turn_off',
        description: 'Turn off a smart home device',
        category: 'smart-home',
        permissionLevel: PermissionLevel.MEDIUM,
        parameters: [
          { name: 'deviceId', type: 'string', description: 'Device ID', required: true },
        ],
      },
    ],
  };

  async init(): Promise<void> {
    console.log('Smart Home plugin initialized');
  }

  getTools(): Tool[] {
    return [
      new HomeGetDevicesTool(),
      new HomeTurnOnTool(),
      new HomeTurnOffTool(),
    ];
  }
}
