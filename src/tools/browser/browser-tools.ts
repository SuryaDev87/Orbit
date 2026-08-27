// =============================================================================
// BROWSER TOOLS
// Tools for browser interaction and web browsing
// =============================================================================

import { execSync, exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to open a URL in the system's default browser
 */
function openUrl(url: string): void {
  const platform = process.platform;
  if (platform === 'win32') {
    execSync(`start "" "${url}"`, { windowsHide: true });
  } else if (platform === 'darwin') {
    execSync(`open "${url}"`, { windowsHide: true });
  } else {
    execSync(`xdg-open "${url}"`, { windowsHide: true });
  }
}

// ---------------------------------------------------------------------------
// Tool: browser.open
// ---------------------------------------------------------------------------
export class BrowserOpenTool implements Tool {
  name = 'browser.open';
  description = 'Open a URL in the system default browser';
  category = 'browser';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'url',
      type: 'string' as const,
      description: 'URL to open in the browser',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;

    try {
      openUrl(url);
      return {
        success: true,
        data: { url, message: `Opened ${url} in default browser` },
      };
    } catch (error) {
      return { success: false, error: `Failed to open URL: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: browser.search_and_open
// ---------------------------------------------------------------------------
export class BrowserSearchOpenTool implements Tool {
  name = 'browser.search_open';
  description = 'Search for something and open the results in the browser';
  category = 'browser';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query to open in the browser',
      required: true,
    },
    {
      name: 'engine',
      type: 'string' as const,
      description: 'Search engine: google (default), bing, duckduckgo',
      required: false,
      default: 'google',
      enum: ['google', 'bing', 'duckduckgo'],
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const engine = (params.engine as string) || 'google';

    const engines: Record<string, string> = {
      google: 'https://www.google.com/search?q=',
      bing: 'https://www.bing.com/search?q=',
      duckduckgo: 'https://duckduckgo.com/?q=',
    };

    const searchUrl = (engines[engine] || engines.google) + encodeURIComponent(query);

    try {
      openUrl(searchUrl);
      return {
        success: true,
        data: { query, engine, url: searchUrl },
      };
    } catch (error) {
      return { success: false, error: `Failed to open search: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: browser.open_maps
// ---------------------------------------------------------------------------
export class BrowserOpenMapsTool implements Tool {
  name = 'browser.open_maps';
  description = 'Open a location in Google Maps';
  category = 'browser';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Location or search query for Google Maps',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

    try {
      openUrl(url);
      return { success: true, data: { query, url } };
    } catch (error) {
      return { success: false, error: `Failed to open Maps: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: browser.open_youtube
// ---------------------------------------------------------------------------
export class BrowserOpenYoutubeTool implements Tool {
  name = 'browser.open_youtube';
  description = 'Search and open YouTube videos';
  category = 'browser';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query for YouTube',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

    try {
      openUrl(url);
      return { success: true, data: { query, url } };
    } catch (error) {
      return { success: false, error: `Failed to open YouTube: ${String(error)}` };
    }
  }
}

/**
 * Create all browser tools
 */
export function createBrowserTools(): Tool[] {
  return [
    new BrowserOpenTool(),
    new BrowserSearchOpenTool(),
    new BrowserOpenMapsTool(),
    new BrowserOpenYoutubeTool(),
  ];
}
