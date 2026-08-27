// =============================================================================
// DEVELOPER TOOLS
// Tools for development workflow - VS Code, project management, testing, building
// =============================================================================

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to run a command
 */
function runCmd(command: string, cwd?: string, timeout: number = 60000): { stdout: string; stderr: string; exitCode: number } {
  try {
    const stdout = execSync(command, {
      cwd,
      encoding: 'utf-8',
      timeout,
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
// Tool: dev.open_vscode
// ---------------------------------------------------------------------------
export class DevOpenVscodeTool implements Tool {
  name = 'dev.open_vscode';
  description = 'Open a project or file in VS Code';
  category = 'developer';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to project or file to open in VS Code',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const targetPath = params.path as string;

    try {
      execSync(`code "${targetPath}"`, { windowsHide: true, stdio: 'ignore' });
      return { success: true, data: { opened: targetPath } };
    } catch (error) {
      return { success: false, error: `Failed to open VS Code: ${String(error)}. Is VS Code installed and in PATH?` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: dev.detect_project
// ---------------------------------------------------------------------------
export class DevDetectProjectTool implements Tool {
  name = 'dev.detect_project';
  description = 'Detect the type of a project and its available scripts (package.json, requirements.txt, etc.)';
  category = 'developer';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the project directory',
      required: false,
      default: '.',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const projectPath = path.resolve((params.path as string) || '.');

    if (!fs.existsSync(projectPath)) {
      return { success: false, error: `Path not found: ${projectPath}` };
    }

    const info: Record<string, unknown> = {
      path: projectPath,
      type: 'unknown',
      files: [],
      scripts: [],
      hasGit: false,
      hasTests: false,
    };

    // Check for various project types
    const checks = [
      { file: 'package.json', type: 'node' },
      { file: 'requirements.txt', type: 'python' },
      { file: 'pyproject.toml', type: 'python' },
      { file: 'Cargo.toml', type: 'rust' },
      { file: 'go.mod', type: 'go' },
      { file: 'Gemfile', type: 'ruby' },
      { file: 'pom.xml', type: 'java' },
      { file: 'build.gradle', type: 'java' },
      { file: 'CMakeLists.txt', type: 'cpp' },
      { file: '.csproj', type: 'dotnet' },
    ];

    for (const check of checks) {
      const matches = fs.readdirSync(projectPath).filter((f) =>
        f === check.file || f.endsWith(check.file)
      );
      if (matches.length > 0) {
        info.type = check.type;
        break;
      }
    }

    // Check for package.json scripts
    const pkgPath = path.join(projectPath, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        info.name = pkg.name;
        info.version = pkg.version;
        info.scripts = Object.keys(pkg.scripts || {});
        info.dependencies = Object.keys(pkg.dependencies || {});
        info.devDependencies = Object.keys(pkg.devDependencies || {});
      } catch { /* ignore parse errors */ }
    }

    // Check for .git
    info.hasGit = fs.existsSync(path.join(projectPath, '.git'));

    // Check for test directories/files
    const testPatterns = ['test', 'tests', '__tests__', 'spec', 'specs', '*.test.*', '*.spec.*'];
    const files = fs.readdirSync(projectPath);
    info.hasTests = testPatterns.some((p) =>
      files.some((f) => f.includes(p.replace('*', '')))
    ) || files.some((f) => f.includes('.test.') || f.includes('.spec.'));

    // List top-level files
    info.files = files.filter((f) => !f.startsWith('.') && f !== 'node_modules');

    return { success: true, data: info };
  }
}

// ---------------------------------------------------------------------------
// Tool: dev.run_tests
// ---------------------------------------------------------------------------
export class DevRunTestsTool implements Tool {
  name = 'dev.run_tests';
  description = 'Run tests for a project using the appropriate test runner';
  category = 'developer';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the project directory',
      required: false,
      default: '.',
    },
    {
      name: 'script',
      type: 'string' as const,
      description: 'Specific test script to run (e.g., "test", "test:unit")',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const projectPath = path.resolve((params.path as string) || '.');
    const script = params.script as string | undefined;

    // Detect project type and run appropriate test command
    let testCmd = '';

    const pkgPath = path.join(projectPath, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      const testScript = script || (pkg.scripts?.test ? 'test' : null);

      if (testScript && pkg.scripts?.[testScript]) {
        testCmd = `npm run ${testScript}`;
      } else if (pkg.scripts?.vitest) {
        testCmd = 'npx vitest run';
      } else if (pkg.scripts?.jest) {
        testCmd = 'npx jest';
      } else {
        testCmd = 'npm test';
      }
    } else if (fs.existsSync(path.join(projectPath, 'requirements.txt')) || fs.existsSync(path.join(projectPath, 'pyproject.toml'))) {
      testCmd = 'python -m pytest';
    } else {
      return { success: false, error: 'No recognized test framework found. Detect the project first.' };
    }

    const result = runCmd(testCmd, projectPath, 120000);

    return {
      success: result.exitCode === 0,
      data: {
        command: testCmd,
        exitCode: result.exitCode,
        stdout: result.stdout.substring(0, 5000),
        stderr: result.stderr.substring(0, 2000),
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: dev.build
// ---------------------------------------------------------------------------
export class DevBuildTool implements Tool {
  name = 'dev.build';
  description = 'Build a project using the appropriate build system';
  category = 'developer';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the project directory',
      required: false,
      default: '.',
    },
    {
      name: 'script',
      type: 'string' as const,
      description: 'Specific build script (default: auto-detect)',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const projectPath = path.resolve((params.path as string) || '.');
    const script = params.script as string | undefined;

    let buildCmd = '';

    const pkgPath = path.join(projectPath, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      const buildScript = script || 'build';

      if (pkg.scripts?.[buildScript]) {
        buildCmd = `npm run ${buildScript}`;
      } else {
        return { success: false, error: `No build script found in package.json. Available: ${Object.keys(pkg.scripts || {}).join(', ')}` };
      }
    } else if (fs.existsSync(path.join(projectPath, 'pyproject.toml'))) {
      buildCmd = 'python -m build';
    } else if (fs.existsSync(path.join(projectPath, 'Cargo.toml'))) {
      buildCmd = 'cargo build --release';
    } else if (fs.existsSync(path.join(projectPath, 'go.mod'))) {
      buildCmd = 'go build ./...';
    } else {
      return { success: false, error: 'No recognized build system found.' };
    }

    const result = runCmd(buildCmd, projectPath, 120000);

    return {
      success: result.exitCode === 0,
      data: {
        command: buildCmd,
        exitCode: result.exitCode,
        stdout: result.stdout.substring(0, 5000),
        stderr: result.stderr.substring(0, 2000),
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: dev.install_deps
// ---------------------------------------------------------------------------
export class DevInstallDepsTool implements Tool {
  name = 'dev.install_deps';
  description = 'Install project dependencies';
  category = 'developer';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the project directory',
      required: false,
      default: '.',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const projectPath = path.resolve((params.path as string) || '.');

    let installCmd = '';

    if (fs.existsSync(path.join(projectPath, 'package.json'))) {
      // Check for lock files to determine package manager
      if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) {
        installCmd = 'pnpm install';
      } else if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) {
        installCmd = 'yarn install';
      } else if (fs.existsSync(path.join(projectPath, 'bun.lockb'))) {
        installCmd = 'bun install';
      } else {
        installCmd = 'npm install';
      }
    } else if (fs.existsSync(path.join(projectPath, 'requirements.txt'))) {
      installCmd = 'pip install -r requirements.txt';
    } else if (fs.existsSync(path.join(projectPath, 'pyproject.toml'))) {
      installCmd = 'pip install -e .';
    } else if (fs.existsSync(path.join(projectPath, 'Cargo.toml'))) {
      installCmd = 'cargo build';
    } else if (fs.existsSync(path.join(projectPath, 'go.mod'))) {
      installCmd = 'go mod download';
    } else {
      return { success: false, error: 'No recognized dependency file found.' };
    }

    const result = runCmd(installCmd, projectPath, 180000);

    return {
      success: result.exitCode === 0,
      data: {
        command: installCmd,
        exitCode: result.exitCode,
        stdout: result.stdout.substring(0, 5000),
        stderr: result.stderr.substring(0, 2000),
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: dev.create_project
// ---------------------------------------------------------------------------
export class DevCreateProjectTool implements Tool {
  name = 'dev.create_project';
  description = 'Create a new project from a template (node, python, etc.)';
  category = 'developer';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'name',
      type: 'string' as const,
      description: 'Project name',
      required: true,
    },
    {
      name: 'type',
      type: 'string' as const,
      description: 'Project type: node, python, react, express',
      required: false,
      default: 'node',
      enum: ['node', 'python', 'react', 'express'],
    },
    {
      name: 'path',
      type: 'string' as const,
      description: 'Parent directory (default: current directory)',
      required: false,
      default: '.',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const name = params.name as string;
    const type = (params.type as string) || 'node';
    const parentPath = path.resolve((params.path as string) || '.');
    const projectPath = path.join(parentPath, name);

    if (fs.existsSync(projectPath)) {
      return { success: false, error: `Directory already exists: ${projectPath}` };
    }

    let cmd = '';
    switch (type) {
      case 'node':
        cmd = `npm init -y`;
        break;
      case 'python':
        cmd = `mkdir -p ${name} && cd ${name} && python -m venv venv`;
        break;
      case 'react':
        cmd = `npx create-react-app ${name}`;
        break;
      case 'express':
        cmd = `mkdir -p ${name} && cd ${name} && npm init -y && npm install express`;
        break;
      default:
        return { success: false, error: `Unknown project type: ${type}` };
    }

    const result = runCmd(cmd, parentPath, 60000);

    return {
      success: result.exitCode === 0,
      data: {
        name,
        type,
        path: projectPath,
        command: cmd,
        output: result.stdout.substring(0, 2000),
      },
    };
  }
}

/**
 * Create all developer tools
 */
export function createDeveloperTools(): Tool[] {
  return [
    new DevOpenVscodeTool(),
    new DevDetectProjectTool(),
    new DevRunTestsTool(),
    new DevBuildTool(),
    new DevInstallDepsTool(),
    new DevCreateProjectTool(),
  ];
}
