// =============================================================================
// GIT TOOLS
// Tools for interacting with Git repositories
// =============================================================================

import { execSync } from 'child_process';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to run a git command and return output
 */
function gitExec(command: string, cwd?: string): { stdout: string; stderr: string; exitCode: number } {
  try {
    const stdout = execSync(`git ${command}`, {
      cwd,
      encoding: 'utf-8',
      timeout: 30000,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return { stdout: stdout.trim(), stderr: '', exitCode: 0 };
  } catch (error: any) {
    return {
      stdout: error.stdout?.toString().trim() || '',
      stderr: error.stderr?.toString().trim() || error.message,
      exitCode: error.status || 1,
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.status
// ---------------------------------------------------------------------------
export class GitStatusTool implements Tool {
  name = 'git.status';
  description = 'Show the working tree status of a Git repository';
  category = 'git';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const cwd = params.cwd as string | undefined;
    const result = gitExec('status --porcelain', cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Not a Git repository or Git error: ${result.stderr}` };
    }

    const files = result.stdout
      ? result.stdout.split('\n').map((line) => {
          const status = line.substring(0, 2).trim();
          const file = line.substring(3);
          return { status, file };
        })
      : [];

    return {
      success: true,
      data: {
        clean: files.length === 0,
        files,
        summary: files.length === 0 ? 'Working tree is clean' : `${files.length} file(s) changed`,
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.diff
// ---------------------------------------------------------------------------
export class GitDiffTool implements Tool {
  name = 'git.diff';
  description = 'Show changes in the working tree or between commits';
  category = 'git';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
    {
      name: 'staged',
      type: 'boolean' as const,
      description: 'Show staged changes (--staged)',
      required: false,
      default: false,
    },
    {
      name: 'file',
      type: 'string' as const,
      description: 'Show diff for a specific file',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const cwd = params.cwd as string | undefined;
    const staged = params.staged === true;
    const file = params.file as string | undefined;

    let cmd = 'diff';
    if (staged) cmd += ' --staged';
    if (file) cmd += ` -- "${file}"`;

    const result = gitExec(cmd, cwd);

    return {
      success: true,
      data: {
        diff: result.stdout || '(no changes)',
        hasChanges: result.stdout.length > 0,
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.log
// ---------------------------------------------------------------------------
export class GitLogTool implements Tool {
  name = 'git.log';
  description = 'Show recent commit history';
  category = 'git';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
    {
      name: 'count',
      type: 'number' as const,
      description: 'Number of commits to show (default: 10)',
      required: false,
      default: 10,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const cwd = params.cwd as string | undefined;
    const count = (params.count as number) || 10;

    const result = gitExec(`log --oneline -${count}`, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Git error: ${result.stderr}` };
    }

    const commits = result.stdout
      ? result.stdout.split('\n').map((line) => {
          const match = line.match(/^([a-f0-9]+)\s+(.+)$/);
          return {
            hash: match?.[1] || '',
            message: match?.[2] || line,
          };
        })
      : [];

    return {
      success: true,
      data: { commits, count: commits.length },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.branch
// ---------------------------------------------------------------------------
export class GitBranchTool implements Tool {
  name = 'git.branch';
  description = 'List branches or create a new branch';
  category = 'git';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
    {
      name: 'name',
      type: 'string' as const,
      description: 'Branch name to create (omit to list branches)',
      required: false,
    },
    {
      name: 'from',
      type: 'string' as const,
      description: 'Create branch from this ref (default: current HEAD)',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const cwd = params.cwd as string | undefined;
    const name = params.name as string | undefined;
    const from = params.from as string | undefined;

    if (name) {
      // Create a new branch
      let cmd = `checkout -b "${name}"`;
      if (from) cmd = `checkout -b "${name}" "${from}"`;

      const result = gitExec(cmd, cwd);
      if (result.exitCode !== 0) {
        return { success: false, error: `Failed to create branch: ${result.stderr}` };
      }
      return { success: true, data: { created: name, from: from || 'HEAD' } };
    }

    // List branches
    const result = gitExec('branch -a', cwd);
    if (result.exitCode !== 0) {
      return { success: false, error: `Git error: ${result.stderr}` };
    }

    const branches = result.stdout
      ? result.stdout.split('\n').map((line) => {
          const isCurrent = line.startsWith('* ');
          const name = line.replace(/^\*\s*/, '').trim();
          return { name, current: isCurrent };
        })
      : [];

    return { success: true, data: { branches } };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.checkout
// ---------------------------------------------------------------------------
export class GitCheckoutTool implements Tool {
  name = 'git.checkout';
  description = 'Switch to a branch or commit';
  category = 'git';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'target',
      type: 'string' as const,
      description: 'Branch name, tag, or commit hash to checkout',
      required: true,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const target = params.target as string;
    const cwd = params.cwd as string | undefined;

    const result = gitExec(`checkout "${target}"`, cwd);
    if (result.exitCode !== 0) {
      return { success: false, error: `Checkout failed: ${result.stderr}` };
    }

    return { success: true, data: { checkedOut: target } };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.add
// ---------------------------------------------------------------------------
export class GitAddTool implements Tool {
  name = 'git.add';
  description = 'Stage files for commit';
  category = 'git';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'files',
      type: 'array' as const,
      description: 'Files to stage (use ["."] for all)',
      required: false,
      default: ['.'],
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const files = (params.files as string[]) || ['.'];
    const cwd = params.cwd as string | undefined;

    const fileArgs = files.map((f) => `"${f}"`).join(' ');
    const result = gitExec(`add ${fileArgs}`, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Git add failed: ${result.stderr}` };
    }

    return { success: true, data: { staged: files } };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.commit
// ---------------------------------------------------------------------------
export class GitCommitTool implements Tool {
  name = 'git.commit';
  description = 'Create a new commit with staged changes';
  category = 'git';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'message',
      type: 'string' as const,
      description: 'Commit message',
      required: true,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const message = params.message as string;
    const cwd = params.cwd as string | undefined;

    const result = gitExec(`commit -m "${message.replace(/"/g, '\\"')}"`, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Commit failed: ${result.stderr || result.stdout}` };
    }

    // Extract commit hash from output
    const hashMatch = result.stdout.match(/\[[a-f0-9]+ ([^\]]+)\]/);
    const hash = hashMatch?.[1] || '';

    return {
      success: true,
      data: { message, hash, output: result.stdout },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.push
// ---------------------------------------------------------------------------
export class GitPushTool implements Tool {
  name = 'git.push';
  description = 'Push commits to a remote repository';
  category = 'git';
  permissionLevel = PermissionLevel.HIGH;

  parameters = [
    {
      name: 'remote',
      type: 'string' as const,
      description: 'Remote name (default: origin)',
      required: false,
      default: 'origin',
    },
    {
      name: 'branch',
      type: 'string' as const,
      description: 'Branch to push (default: current branch)',
      required: false,
    },
    {
      name: 'force',
      type: 'boolean' as const,
      description: 'Force push (use with caution!)',
      required: false,
      default: false,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const remote = (params.remote as string) || 'origin';
    const branch = params.branch as string | undefined;
    const force = params.force === true;
    const cwd = params.cwd as string | undefined;

    let cmd = `push ${remote}`;
    if (branch) cmd += ` ${branch}`;
    if (force) cmd += ' --force-with-lease';

    const result = gitExec(cmd, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Push failed: ${result.stderr}` };
    }

    return {
      success: true,
      data: { remote, branch: branch || 'current', force, output: result.stdout },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.pull
// ---------------------------------------------------------------------------
export class GitPullTool implements Tool {
  name = 'git.pull';
  description = 'Pull changes from a remote repository';
  category = 'git';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'remote',
      type: 'string' as const,
      description: 'Remote name (default: origin)',
      required: false,
      default: 'origin',
    },
    {
      name: 'branch',
      type: 'string' as const,
      description: 'Branch to pull (default: current branch)',
      required: false,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const remote = (params.remote as string) || 'origin';
    const branch = params.branch as string | undefined;
    const cwd = params.cwd as string | undefined;

    let cmd = `pull ${remote}`;
    if (branch) cmd += ` ${branch}`;

    const result = gitExec(cmd, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `Pull failed: ${result.stderr}` };
    }

    return {
      success: true,
      data: { remote, branch: branch || 'current', output: result.stdout },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: git.create_pr
// ---------------------------------------------------------------------------
export class GitCreatePrTool implements Tool {
  name = 'git.create_pr';
  description = 'Create a pull request using GitHub CLI (gh)';
  category = 'git';
  permissionLevel = PermissionLevel.HIGH;

  parameters = [
    {
      name: 'title',
      type: 'string' as const,
      description: 'PR title',
      required: true,
    },
    {
      name: 'body',
      type: 'string' as const,
      description: 'PR description/body',
      required: false,
      default: '',
    },
    {
      name: 'base',
      type: 'string' as const,
      description: 'Base branch (default: main)',
      required: false,
      default: 'main',
    },
    {
      name: 'head',
      type: 'string' as const,
      description: 'Head branch (default: current branch)',
      required: false,
    },
    {
      name: 'cwd',
      type: 'string' as const,
      description: 'Path to the Git repository',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const title = params.title as string;
    const body = (params.body as string) || '';
    const base = (params.base as string) || 'main';
    const head = params.head as string | undefined;
    const cwd = params.cwd as string | undefined;

    let cmd = `gh pr create --title "${title.replace(/"/g, '\\"')}" --base "${base}"`;
    if (body) cmd += ` --body "${body.replace(/"/g, '\\"')}"`;
    if (head) cmd += ` --head "${head}"`;

    const result = gitExec(cmd, cwd);

    if (result.exitCode !== 0) {
      return { success: false, error: `PR creation failed: ${result.stderr || result.stdout}` };
    }

    // Try to extract PR URL
    const urlMatch = result.stdout.match(/(https:\/\/github\.com\/[^\s]+)/);
    const prUrl = urlMatch?.[1] || '';

    return {
      success: true,
      data: { title, base, head: head || 'current', prUrl, output: result.stdout },
    };
  }
}

/**
 * Create all Git tools
 */
export function createGitTools(): Tool[] {
  return [
    new GitStatusTool(),
    new GitDiffTool(),
    new GitLogTool(),
    new GitBranchTool(),
    new GitCheckoutTool(),
    new GitAddTool(),
    new GitCommitTool(),
    new GitPushTool(),
    new GitPullTool(),
    new GitCreatePrTool(),
  ];
}
