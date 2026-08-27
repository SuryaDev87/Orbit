// =============================================================================
// HOME AUTOMATION ADAPTERS
// Adapters for connecting to smart home systems (Philips Hue, generic)
// =============================================================================

import https from 'https';
import http from 'http';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to make HTTP requests
 */
function httpRequest(url: string, options: { method?: string; headers?: Record<string, string>; body?: string; timeout?: number } = {}): Promise<{ body: string; statusCode: number }> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const urlObj = new URL(url);

    const req = protocol.request({
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: options.timeout || 10000,
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ body, statusCode: res.statusCode || 200 }));
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });

    if (options.body) req.write(options.body);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Philips Hue Adapter
// ---------------------------------------------------------------------------

export interface HueConfig {
  bridgeIp: string;
  apiKey: string;
}

export class PhilipsHueAdapter {
  private config: HueConfig;

  constructor(config: HueConfig) {
    this.config = config;
  }

  private baseUrl(): string {
    return `http://${this.config.bridgeIp}/api/${this.config.apiKey}`;
  }

  async getLights(): Promise<any[]> {
    const res = await httpRequest(`${this.baseUrl()}/lights`);
    const data = JSON.parse(res.body);
    return Object.entries(data).map(([id, light]: [string, any]) => ({
      id,
      name: light.name,
      type: light.type,
      on: light.state.on,
      brightness: light.state.bri,
      hue: light.state.hue,
      reachable: light.state.reachable,
    }));
  }

  async setLightState(lightId: string, on: boolean, brightness?: number): Promise<any> {
    const state: Record<string, unknown> = { on };
    if (brightness !== undefined) state.bri = brightness;

    const res = await httpRequest(`${this.baseUrl()}/lights/${lightId}/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    });

    return JSON.parse(res.body);
  }

  async getScenes(): Promise<any[]> {
    const res = await httpRequest(`${this.baseUrl()}/scenes`);
    return Object.entries(JSON.parse(res.body)).map(([id, scene]: [string, any]) => ({
      id,
      name: scene.name,
      lights: scene.lights,
    }));
  }

  async activateScene(sceneId: string): Promise<any> {
    const res = await httpRequest(`${this.baseUrl()}/groups/0/action`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scene: sceneId }),
    });
    return JSON.parse(res.body);
  }
}

// ---------------------------------------------------------------------------
// Tool: automation.hue_lights
// ---------------------------------------------------------------------------
export class AutomationHueLightsTool implements Tool {
  name = 'automation.hue_lights';
  description = 'Get status of all Philips Hue lights';
  category = 'automation';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'bridgeIp', type: 'string' as const, description: 'Hue bridge IP address', required: true },
    { name: 'apiKey', type: 'string' as const, description: 'Hue API key', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const adapter = new PhilipsHueAdapter({
      bridgeIp: params.bridgeIp as string,
      apiKey: params.apiKey as string,
    });

    try {
      const lights = await adapter.getLights();
      return { success: true, data: { lights, count: lights.length } };
    } catch (error) {
      return { success: false, error: `Failed to connect to Hue bridge: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: automation.hue_set
// ---------------------------------------------------------------------------
export class AutomationHueSetTool implements Tool {
  name = 'automation.hue_set';
  description = 'Turn Hue lights on/off or set brightness';
  category = 'automation';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    { name: 'bridgeIp', type: 'string' as const, description: 'Hue bridge IP address', required: true },
    { name: 'apiKey', type: 'string' as const, description: 'Hue API key', required: true },
    { name: 'lightId', type: 'string' as const, description: 'Light ID (1, 2, 3, etc.)', required: true },
    { name: 'on', type: 'boolean' as const, description: 'Turn on (true) or off (false)', required: true },
    { name: 'brightness', type: 'number' as const, description: 'Brightness 0-254 (optional)', required: false },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const adapter = new PhilipsHueAdapter({
      bridgeIp: params.bridgeIp as string,
      apiKey: params.apiKey as string,
    });

    try {
      const result = await adapter.setLightState(
        params.lightId as string,
        params.on as boolean,
        params.brightness as number | undefined
      );
      return { success: true, data: { lightId: params.lightId, on: params.on, brightness: params.brightness, result } };
    } catch (error) {
      return { success: false, error: `Failed to control light: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: automation.hue_scene
// ---------------------------------------------------------------------------
export class AutomationHueSceneTool implements Tool {
  name = 'automation.hue_scene';
  description = 'List or activate Philips Hue scenes';
  category = 'automation';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    { name: 'bridgeIp', type: 'string' as const, description: 'Hue bridge IP address', required: true },
    { name: 'apiKey', type: 'string' as const, description: 'Hue API key', required: true },
    { name: 'sceneId', type: 'string' as const, description: 'Scene ID to activate (omit to list)', required: false },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const adapter = new PhilipsHueAdapter({
      bridgeIp: params.bridgeIp as string,
      apiKey: params.apiKey as string,
    });

    try {
      if (params.sceneId) {
        await adapter.activateScene(params.sceneId as string);
        return { success: true, data: { activated: params.sceneId } };
      } else {
        const scenes = await adapter.getScenes();
        return { success: true, data: { scenes, count: scenes.length } };
      }
    } catch (error) {
      return { success: false, error: `Hue scene error: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Generic Automation Tools
// ---------------------------------------------------------------------------

/**
 * Tool: automation.http_device
 * Send HTTP commands to any smart home device with a REST API
 */
export class AutomationHttpDeviceTool implements Tool {
  name = 'automation.http_device';
  description = 'Send HTTP commands to any smart home device with a REST API';
  category = 'automation';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    { name: 'url', type: 'string' as const, description: 'Device API URL', required: true },
    { name: 'method', type: 'string' as const, description: 'HTTP method (GET, POST, PUT)', required: false, default: 'GET', enum: ['GET', 'POST', 'PUT'] },
    { name: 'body', type: 'string' as const, description: 'JSON body for POST/PUT', required: false },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    try {
      const res = await httpRequest(params.url as string, {
        method: (params.method as string) || 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: params.body as string | undefined,
      });

      let data: unknown;
      try { data = JSON.parse(res.body); } catch { data = res.body; }

      return {
        success: res.statusCode >= 200 && res.statusCode < 300,
        data: { statusCode: res.statusCode, body: data },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all automation tools
 */
export function createAutomationTools(): Tool[] {
  return [
    new AutomationHueLightsTool(),
    new AutomationHueSetTool(),
    new AutomationHueSceneTool(),
    new AutomationHttpDeviceTool(),
  ];
}
