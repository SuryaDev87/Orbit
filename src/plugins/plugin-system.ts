// =============================================================================
// PLUGIN / SKILL SYSTEM
// Allows Orbit to extend itself with new tools and capabilities
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { Tool, PermissionLevel, ToolResult, ToolParameter } from '../core/types';

/**
 * Plugin manifest - describes a plugin
 */
export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author: string;
  permissions: PermissionLevel[];
  tools: ToolDefinition[];
  hooks?: PluginHook[];
}

/**
 * Tool definition within a plugin manifest
 */
export interface ToolDefinition {
  name: string;
  description: string;
  category: string;
  permissionLevel: PermissionLevel;
  parameters: ToolParameter[];
}

/**
 * Plugin hooks - lifecycle events
 */
export interface PluginHook {
  event: 'init' | 'ready' | 'shutdown' | 'tool:before' | 'tool:after';
  handler: string; // Function name to call
}

/**
 * Plugin interface - what every plugin must implement
 */
export interface Plugin {
  manifest: PluginManifest;
  init?(): Promise<void>;
  destroy?(): Promise<void>;
  getTools(): Tool[];
}

/**
 * Plugin configuration stored on disk
 */
interface PluginConfig {
  enabled: boolean;
  settings: Record<string, unknown>;
}

/**
 * Plugin Manager - discovers, loads, and manages plugins
 */
export class PluginManager {
  private pluginsDir: string;
  private loadedPlugins: Map<string, Plugin> = new Map();
  private pluginConfigs: Map<string, PluginConfig> = new Map();

  constructor(pluginsDir: string) {
    this.pluginsDir = pluginsDir;
    this.ensureDir(pluginsDir);
  }

  /**
   * Initialize the plugin manager
   */
  async init(): Promise<void> {
    this.loadPluginConfigs();
    await this.discoverPlugins();
  }

  /**
   * Discover and load all plugins from the plugins directory
   */
  private async discoverPlugins(): Promise<void> {
    if (!fs.existsSync(this.pluginsDir)) return;

    const entries = fs.readdirSync(this.pluginsDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const pluginDir = path.join(this.pluginsDir, entry.name);
        const manifestPath = path.join(pluginDir, 'manifest.json');

        if (fs.existsSync(manifestPath)) {
          try {
            await this.loadPlugin(pluginDir, entry.name);
          } catch (error) {
            console.error(`Failed to load plugin "${entry.name}":`, error);
          }
        }
      }
    }
  }

  /**
   * Load a single plugin
   */
  private async loadPlugin(pluginDir: string, name: string): Promise<void> {
    const manifestPath = path.join(pluginDir, 'manifest.json');
    const manifest: PluginManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    // Check if plugin is enabled
    const config = this.pluginConfigs.get(name);
    if (config && !config.enabled) {
      return;
    }

    // Load the plugin module
    const entryPath = path.join(pluginDir, manifest.name + '.js');
    if (!fs.existsSync(entryPath)) {
      // Try index.js
      const indexPath = path.join(pluginDir, 'index.js');
      if (!fs.existsSync(indexPath)) {
        console.warn(`Plugin "${name}" has no entry file`);
        return;
      }
    }

    // For now, plugins are registered via manifest
    // In the future, this would dynamically load the module
    console.log(`  ✓ Loaded plugin: ${manifest.name} v${manifest.version}`);
  }

  /**
   * Register a plugin manually (for built-in plugins)
   */
  register(plugin: Plugin): void {
    this.loadedPlugins.set(plugin.manifest.name, plugin);
  }

  /**
   * Unregister a plugin
   */
  unregister(name: string): boolean {
    return this.loadedPlugins.delete(name);
  }

  /**
   * Get a plugin by name
   */
  getPlugin(name: string): Plugin | undefined {
    return this.loadedPlugins.get(name);
  }

  /**
   * Get all tools from all loaded plugins
   */
  getAllPluginTools(): Tool[] {
    const tools: Tool[] = [];
    for (const plugin of this.loadedPlugins.values()) {
      tools.push(...plugin.getTools());
    }
    return tools;
  }

  /**
   * Get all loaded plugin names
   */
  getLoadedPlugins(): string[] {
    return Array.from(this.loadedPlugins.keys());
  }

  /**
   * Create a new plugin from a manifest
   */
  async createPlugin(
    name: string,
    manifest: PluginManifest,
    tools: Tool[]
  ): Promise<void> {
    const pluginDir = path.join(this.pluginsDir, name);
    this.ensureDir(pluginDir);

    // Write manifest
    fs.writeFileSync(
      path.join(pluginDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    // Create plugin class
    const pluginCode = this.generatePluginCode(manifest, tools);
    fs.writeFileSync(path.join(pluginDir, `${name}.js`), pluginCode, 'utf-8');

    // Create README
    const readme = this.generateReadme(manifest);
    fs.writeFileSync(path.join(pluginDir, 'README.md'), readme, 'utf-8');

    console.log(`  ✓ Created plugin: ${name} at ${pluginDir}`);
  }

  /**
   * Generate plugin JavaScript code
   */
  private generatePluginCode(manifest: PluginManifest, tools: Tool[]): string {
    const toolImplementations = tools.map((tool) => {
      return `
  getTools() {
    return [${tools.map((t) => `new ${t.constructor.name}()`).join(', ')}];
  }`;
    }).join('');

    return `// Plugin: ${manifest.name}
// Auto-generated by Orbit Plugin Manager

class ${manifest.name.charAt(0).toUpperCase() + manifest.name.slice(1)}Plugin {
  constructor() {
    this.manifest = ${JSON.stringify(manifest, null, 2)};
  }

  async init() {
    console.log('Plugin ${manifest.name} initialized');
  }

  async destroy() {
    console.log('Plugin ${manifest.name} destroyed');
  }

  getTools() {
    return [];
  }
}

module.exports = ${manifest.name.charAt(0).toUpperCase() + manifest.name.slice(1)}Plugin;
`;
  }

  /**
   * Generate README for a plugin
   */
  private generateReadme(manifest: PluginManifest): string {
    return `# ${manifest.name}

${manifest.description}

## Version
${manifest.version}

## Author
${manifest.author}

## Tools
${manifest.tools.map((t) => `- **${t.name}**: ${t.description} [${t.permissionLevel}]`).join('\n')}

## Installation
Place this plugin directory in the Orbit plugins folder.

## Configuration
Edit \`config.json\` in this directory to configure the plugin.
`;
  }

  /**
   * Load plugin configs
   */
  private loadPluginConfigs(): void {
    const configPath = path.join(this.pluginsDir, 'plugins.json');
    if (fs.existsSync(configPath)) {
      try {
        const configs = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        for (const [name, config] of Object.entries(configs)) {
          this.pluginConfigs.set(name, config as PluginConfig);
        }
      } catch { /* ignore */ }
    }
  }

  /**
   * Save plugin configs
   */
  private savePluginConfigs(): void {
    const configPath = path.join(this.pluginsDir, 'plugins.json');
    const configs: Record<string, PluginConfig> = {};
    for (const [name, config] of this.pluginConfigs) {
      configs[name] = config;
    }
    fs.writeFileSync(configPath, JSON.stringify(configs, null, 2), 'utf-8');
  }

  /**
   * Enable a plugin
   */
  enablePlugin(name: string): void {
    this.pluginConfigs.set(name, { enabled: true, settings: {} });
    this.savePluginConfigs();
  }

  /**
   * Disable a plugin
   */
  disablePlugin(name: string): void {
    this.pluginConfigs.set(name, { enabled: false, settings: {} });
    this.savePluginConfigs();
  }

  /**
   * Get plugin stats
   */
  getStats(): { loaded: number; totalTools: number } {
    let totalTools = 0;
    for (const plugin of this.loadedPlugins.values()) {
      totalTools += plugin.getTools().length;
    }
    return { loaded: this.loadedPlugins.size, totalTools };
  }

  private ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}
