// =============================================================================
// SELF-EXTENSION SYSTEM
// Allows Orbit to create its own plugins from natural language descriptions
// Uses AI to generate tool implementations based on user requests
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { Tool, PermissionLevel, ToolResult, ToolParameter, ChatMessage } from '../core/types';
import { PluginManager, Plugin, PluginManifest, ToolDefinition } from './plugin-system';
import { ModelRouter } from '../models/router';

/**
 * Extension request - what the user wants to create
 */
export interface ExtensionRequest {
  description: string;
  category?: string;
  permissionLevel?: PermissionLevel;
  examples?: string[];
}

/**
 * Generated extension result
 */
export interface ExtensionResult {
  success: boolean;
  pluginName?: string;
  tools: ToolDefinition[];
  code?: string;
  error?: string;
  suggestions?: string[];
}

/**
 * Self-Extension System
 * Enables AI-driven creation of new tools and plugins
 */
export class SelfExtensionSystem {
  private pluginManager: PluginManager;
  private modelRouter: ModelRouter;
  private extensionsDir: string;

  constructor(pluginManager: PluginManager, modelRouter: ModelRouter, extensionsDir: string) {
    this.pluginManager = pluginManager;
    this.modelRouter = modelRouter;
    this.extensionsDir = extensionsDir;
    this.ensureDir(extensionsDir);
  }

  /**
   * Create a new tool from natural language description
   */
  async createTool(request: ExtensionRequest): Promise<ExtensionResult> {
    // Generate tool specification using AI
    const spec = await this.generateToolSpec(request);

    if (!spec) {
      return {
        success: false,
        tools: [],
        error: 'Failed to generate tool specification',
      };
    }

    // Generate implementation code
    const code = await this.generateToolCode(spec);

    if (!code) {
      return {
        success: false,
        tools: [spec],
        error: 'Failed to generate tool implementation',
      };
    }

    // Create the plugin
    const pluginName = this.sanitizeName(request.description);
    const toolName = spec.name;

    try {
      await this.saveTool(pluginName, spec, code);

      return {
        success: true,
        pluginName,
        tools: [spec],
        code,
      };
    } catch (error) {
      return {
        success: false,
        tools: [spec],
        code,
        error: `Failed to save tool: ${error}`,
      };
    }
  }

  /**
   * Create a complete plugin with multiple tools
   */
  async createPlugin(
    name: string,
    description: string,
    toolDescriptions: string[]
  ): Promise<ExtensionResult> {
    const tools: ToolDefinition[] = [];
    const codes: string[] = [];

    for (const toolDesc of toolDescriptions) {
      const result = await this.createTool({
        description: toolDesc,
        category: name,
      });

      if (result.success && result.tools[0]) {
        tools.push(result.tools[0]);
        if (result.code) {
          codes.push(result.code);
        }
      }
    }

    if (tools.length === 0) {
      return {
        success: false,
        tools: [],
        error: 'Failed to create any tools for the plugin',
      };
    }

    // Create plugin manifest
    const manifest: PluginManifest = {
      name,
      version: '1.0.0',
      description,
      author: 'Orbit Self-Extension',
      permissions: tools.map((t) => t.permissionLevel),
      tools,
    };

    // Save plugin
    const pluginDir = path.join(this.extensionsDir, name);
    this.ensureDir(pluginDir);

    fs.writeFileSync(
      path.join(pluginDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    // Combine all tool code
    const combinedCode = this.generatePluginModule(name, tools, codes);
    fs.writeFileSync(path.join(pluginDir, `${name}.js`), combinedCode, 'utf-8');

    return {
      success: true,
      pluginName: name,
      tools,
      code: combinedCode,
    };
  }

  /**
   * Generate tool specification from natural language
   */
  private async generateToolSpec(request: ExtensionRequest): Promise<ToolDefinition | null> {
    const messages: ChatMessage[] = [
      {
        role: 'system',
        content: `You are a tool specification generator for Orbit AI assistant.
Generate a JSON tool specification based on the user's description.

The output MUST be valid JSON with this exact structure:
{
  "name": "tool_name_in_snake_case",
  "description": "Clear description of what the tool does",
  "category": "category_name",
  "permissionLevel": "LOW" | "MEDIUM" | "HIGH",
  "parameters": [
    {
      "name": "param_name",
      "type": "string" | "number" | "boolean" | "object" | "array",
      "description": "What this parameter does",
      "required": true | false,
      "default": optional_default_value,
      "enum": ["optional", "enum", "values"]
    }
  ]
}

Rules:
- Use snake_case for tool names
- Permission levels: LOW for read-only, MEDIUM for modifications, HIGH for destructive
- Keep descriptions concise but clear
- Include all necessary parameters
- Return ONLY the JSON, no explanation`,
      },
      {
        role: 'user',
        content: `Create a tool that: ${request.description}${request.category ? `\nCategory: ${request.category}` : ''}${request.permissionLevel ? `\nPermission level: ${request.permissionLevel}` : ''}${request.examples ? `\nExamples: ${request.examples.join(', ')}` : ''}`,
      },
    ];

    try {
      const response = await this.modelRouter.generate(messages, {
        temperature: 0.3,
        maxTokens: 1000,
      });

      // Parse the JSON response
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return null;
      }

      const spec = JSON.parse(jsonMatch[0]) as ToolDefinition;
      return spec;
    } catch (error) {
      console.error('Failed to generate tool spec:', error);
      return null;
    }
  }

  /**
   * Generate tool implementation code
   */
  private async generateToolCode(spec: ToolDefinition): Promise<string | null> {
    const messages: ChatMessage[] = [
      {
        role: 'system',
        content: `You are a TypeScript code generator for Orbit AI tools.
Generate a complete, working TypeScript implementation for the tool.

The tool must:
1. Export a class that implements the Tool interface
2. Have a constructor that sets up the tool definition
3. Have an execute(params) method that returns Promise<ToolResult>
4. Include proper error handling
5. Use only Node.js built-in modules (fs, path, https, etc.) or fetch API
6. Be self-contained and ready to use

Here's the Tool interface:
\`\`\`typescript
interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  metadata?: Record<string, unknown>;
}
\`\`\`

Return ONLY the TypeScript code, no explanation.`,
      },
      {
        role: 'user',
        content: `Generate implementation for this tool:

Name: ${spec.name}
Description: ${spec.description}
Category: ${spec.category}
Permission Level: ${spec.permissionLevel}
Parameters: ${JSON.stringify(spec.parameters, null, 2)}`,
      },
    ];

    try {
      const response = await this.modelRouter.generate(messages, {
        temperature: 0.2,
        maxTokens: 3000,
      });

      // Extract code block if present
      const codeMatch = response.content.match(/```(?:typescript|ts)?\n?([\s\S]*?)```/);
      if (codeMatch) {
        return codeMatch[1].trim();
      }

      // Otherwise return the whole response (assuming it's code)
      return response.content.trim();
    } catch (error) {
      console.error('Failed to generate tool code:', error);
      return null;
    }
  }

  /**
   * Save a tool to disk
   */
  private async saveTool(pluginName: string, spec: ToolDefinition, code: string): Promise<void> {
    const pluginDir = path.join(this.extensionsDir, pluginName);
    this.ensureDir(pluginDir);

    // Create manifest
    const manifest: PluginManifest = {
      name: pluginName,
      version: '1.0.0',
      description: spec.description,
      author: 'Orbit Self-Extension',
      permissions: [spec.permissionLevel],
      tools: [spec],
    };

    fs.writeFileSync(
      path.join(pluginDir, 'manifest.json'),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    // Save implementation
    fs.writeFileSync(path.join(pluginDir, `${pluginName}.ts`), code, 'utf-8');

    // Create README
    const readme = `# ${pluginName}

${spec.description}

## Tool: ${spec.name}

**Permission Level:** ${spec.permissionLevel}

### Parameters

${spec.parameters.map((p) => `- **${p.name}** (${p.type}${p.required ? ', required' : ''}): ${p.description}`).join('\n')}

### Usage

\`\`\`typescript
await orbit.tools.execute('${spec.name}', { /* params */ });
\`\`\`

## Installation

This plugin was auto-generated by Orbit's self-extension system.
Place this directory in the Orbit plugins folder.
`;

    fs.writeFileSync(path.join(pluginDir, 'README.md'), readme, 'utf-8');
  }

  /**
   * Generate plugin module code
   */
  private generatePluginModule(
    name: string,
    tools: ToolDefinition[],
    codes: string[]
  ): string {
    const className = name.charAt(0).toUpperCase() + name.slice(1) + 'Plugin';

    return `// =============================================================================
// ${name.toUpperCase()} PLUGIN
// Auto-generated by Orbit Self-Extension System
// =============================================================================

${codes.join('\n\n')}

class ${className} {
  manifest = {
    name: '${name}',
    version: '1.0.0',
    description: '${tools.map((t) => t.description).join('; ')}',
    author: 'Orbit Self-Extension',
    permissions: [${tools.map((t) => `'${t.permissionLevel}'`).join(', ')}],
    tools: ${JSON.stringify(tools, null, 4)},
  };

  async init() {
    console.log('Plugin ${name} initialized');
  }

  async destroy() {
    console.log('Plugin ${name} destroyed');
  }

  getTools() {
    return [${tools.map((t) => `new ${t.name.charAt(0).toUpperCase() + t.name.slice(1).replace(/_([a-z])/g, (_, c) => c.toUpperCase())}Tool()`).join(', ')}];
  }
}

module.exports = ${className};
`;
  }

  /**
   * Sanitize a string for use as a name
   */
  private sanitizeName(input: string): string {
    return input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 50);
  }

  /**
   * Ensure a directory exists
   */
  private ensureDir(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * List all self-created extensions
   */
  listExtensions(): Array<{ name: string; description: string; tools: string[] }> {
    const extensions: Array<{ name: string; description: string; tools: string[] }> = [];

    if (!fs.existsSync(this.extensionsDir)) {
      return extensions;
    }

    const entries = fs.readdirSync(this.extensionsDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const manifestPath = path.join(this.extensionsDir, entry.name, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          try {
            const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as PluginManifest;
            extensions.push({
              name: manifest.name,
              description: manifest.description,
              tools: manifest.tools.map((t) => t.name),
            });
          } catch {
            // Skip invalid manifests
          }
        }
      }
    }

    return extensions;
  }

  /**
   * Delete a self-created extension
   */
  deleteExtension(name: string): boolean {
    const dir = path.join(this.extensionsDir, name);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
      return true;
    }
    return false;
  }
}
