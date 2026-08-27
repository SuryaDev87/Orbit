// =============================================================================
// TERMINAL TOOLS
// Tools for running shell commands on the PC
// =============================================================================

import { exec, execSync } from 'child_process';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Tool: terminal.run
 * Execute a shell command
 */
export class RunCommandTool implements Tool {
  name = 'terminal.run';
  description = 'Execute a shell command and return its output. Use with caution.';
  category = 'terminal';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'command',
      type: 'string' as const,
      description: 'Shell command to execute',
      required: true,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Working directory (optional, defaults to current)',
      required: false,
    },
    {
      name: 'timeout',
      type: 'number' as const,
      description: 'Timeout in seconds (default: 30)',
      required: false,
      default: 30,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const command = params.command as string;
    const cwd = params.cwd as string | undefined;
    const timeout = ((params.timeout as number) || 30) * 1000;

    return new Promise((resolve) => {
      const child = exec(
        command,
        {
          cwd,
          timeout,
          maxBuffer: 1024 * 1024, // 1MB buffer
          windowsHide: true,
        },
        (error, stdout, stderr) => {
          if (error && !stdout && !stderr) {
            resolve({
              success: false,
              error: `Command failed: ${error.message}`,
              data: { exitCode: error.code },
            });
          } else {
            resolve({
              success: true,
              data: {
                stdout: stdout?.trim() || '',
                stderr: stderr?.trim() || '',
                exitCode: error?.code || 0,
              },
            });
          }
        }
      );

      // Safety: kill if timeout exceeded
      setTimeout(() => {
        try {
          child.kill('SIGTERM');
        } catch {
          // Process may have already exited
        }
      }, timeout + 1000);
    });
  }
}

/**
 * Tool: terminal.get_info
 * Get system information
 */
export class GetSystemInfoTool implements Tool {
  name = 'terminal.get_info';
  description = 'Get basic system information (OS, hostname, etc.)';
  category = 'terminal';
  permissionLevel = PermissionLevel.LOW;

  parameters = [];

  async execute(): Promise<ToolResult> {
    try {
      const platform = process.platform;
      const arch = process.arch;
      const nodeVersion = process.version;
      const hostname = require('os').hostname();
      const userInfo = require('os').userInfo();
      const cwd = process.cwd();

      return {
        success: true,
        data: {
          platform,
          arch,
          nodeVersion,
          hostname,
          username: userInfo.username,
          homeDirectory: userInfo.homedir,
          cwd,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all terminal tools
 */
export function createTerminalTools(): Tool[] {
  return [
    new RunCommandTool(),
    new GetSystemInfoTool(),
  ];
}
