// =============================================================================
// FILESYSTEM TOOLS
// Tools for reading, writing, and managing files on the PC
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Tool: fs.read_file
 * Read a file from the filesystem
 */
export class ReadFileTool implements Tool {
  name = 'fs.read_file';
  description = 'Read the contents of a file from the filesystem';
  category = 'filesystem';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the file to read',
      required: true,
    },
    {
      name: 'encoding',
      type: 'string' as const,
      description: 'File encoding (default: utf-8)',
      required: false,
      default: 'utf-8',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = params.path as string;
    const encoding = (params.encoding as BufferEncoding) || 'utf-8';

    try {
      const resolvedPath = path.resolve(filePath);

      if (!fs.existsSync(resolvedPath)) {
        return { success: false, error: `File not found: ${filePath}` };
      }

      const stat = fs.statSync(resolvedPath);
      if (stat.isDirectory()) {
        return { success: false, error: `Path is a directory: ${filePath}` };
      }

      // Limit file size for safety (1MB)
      if (stat.size > 1024 * 1024) {
        return { success: false, error: `File too large: ${(stat.size / 1024 / 1024).toFixed(1)}MB (max 1MB)` };
      }

      const content = fs.readFileSync(resolvedPath, encoding);

      return {
        success: true,
        data: {
          path: filePath,
          content,
          size: stat.size,
          modified: stat.mtime,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: fs.write_file
 * Write content to a file
 */
export class WriteFileTool implements Tool {
  name = 'fs.write_file';
  description = 'Write content to a file on the filesystem';
  category = 'filesystem';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the file to write',
      required: true,
    },
    {
      name: 'content',
      type: 'string' as const,
      description: 'Content to write to the file',
      required: true,
    },
    {
      name: 'createDirs',
      type: 'boolean' as const,
      description: 'Create parent directories if they do not exist',
      required: false,
      default: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = params.path as string;
    const content = params.content as string;
    const createDirs = params.createDirs !== false;

    try {
      const resolvedPath = path.resolve(filePath);
      const dir = path.dirname(resolvedPath);

      if (createDirs && !fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(resolvedPath, content, 'utf-8');

      return {
        success: true,
        data: {
          path: filePath,
          bytesWritten: Buffer.byteLength(content, 'utf-8'),
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Tool: fs.list_directory
 * List files and directories
 */
export class ListDirectoryTool implements Tool {
  name = 'fs.list_directory';
  description = 'List files and directories at a given path';
  category = 'filesystem';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Directory path to list (default: current directory)',
      required: false,
      default: '.',
    },
    {
      name: 'recursive',
      type: 'boolean' as const,
      description: 'List recursively',
      required: false,
      default: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const dirPath = (params.path as string) || '.';
    const recursive = params.recursive === true;

    try {
      const resolvedPath = path.resolve(dirPath);

      if (!fs.existsSync(resolvedPath)) {
        return { success: false, error: `Directory not found: ${dirPath}` };
      }

      const stat = fs.statSync(resolvedPath);
      if (!stat.isDirectory()) {
        return { success: false, error: `Not a directory: ${dirPath}` };
      }

      const entries = this.readDir(resolvedPath, recursive, 0, 3);

      return {
        success: true,
        data: {
          path: dirPath,
          entries,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }

  private readDir(
    dirPath: string,
    recursive: boolean,
    depth: number,
    maxDepth: number
  ): Array<{ name: string; type: string; path: string; size?: number }> {
    const entries: Array<{ name: string; type: string; path: string; size?: number }> = [];

    try {
      const items = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const item of items) {
        const itemPath = path.join(dirPath, item.name);

        if (item.isDirectory()) {
          entries.push({
            name: item.name,
            type: 'directory',
            path: itemPath,
          });

          if (recursive && depth < maxDepth) {
            entries.push(...this.readDir(itemPath, recursive, depth + 1, maxDepth));
          }
        } else {
          const stat = fs.statSync(itemPath);
          entries.push({
            name: item.name,
            type: 'file',
            path: itemPath,
            size: stat.size,
          });
        }
      }
    } catch {
      // Skip directories we can't read
    }

    return entries;
  }
}

/**
 * Tool: fs.file_exists
 * Check if a file or directory exists
 */
export class FileExistsTool implements Tool {
  name = 'fs.exists';
  description = 'Check if a file or directory exists';
  category = 'filesystem';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to check',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = params.path as string;

    try {
      const resolvedPath = path.resolve(filePath);
      const exists = fs.existsSync(resolvedPath);

      if (exists) {
        const stat = fs.statSync(resolvedPath);
        return {
          success: true,
          data: {
            exists: true,
            type: stat.isDirectory() ? 'directory' : 'file',
            size: stat.size,
            modified: stat.mtime,
          },
        };
      }

      return { success: true, data: { exists: false } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all filesystem tools
 */
export function createFilesystemTools(): Tool[] {
  return [
    new ReadFileTool(),
    new WriteFileTool(),
    new ListDirectoryTool(),
    new FileExistsTool(),
  ];
}
