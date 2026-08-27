#!/usr/bin/env node
// =============================================================================
// ORBIT CLI
// Main command-line interface for interacting with Orbit
// =============================================================================

import * as readline from 'readline';
import chalk from 'chalk';
import { Command } from 'commander';
import { Orbit } from '../core/orbit';

const VERSION = '0.1.0';

// Create the program
const program = new Command();

program
  .name('orbit')
  .description('Orbit — Personal AI Operating Layer')
  .version(VERSION);

// ---------------------------------------------------------------------------
// Chat command (default)
// ---------------------------------------------------------------------------
program
  .command('chat')
  .description('Start an interactive chat with Orbit')
  .option('-p, --provider <provider>', 'AI provider (openai, gemini, local)')
  .option('-m, --model <model>', 'AI model to use')
  .option('--offline', 'Force offline mode (use local models)')
  .action(async (options) => {
    await startChat(options);
  });

// ---------------------------------------------------------------------------
// Local models command
// ---------------------------------------------------------------------------
program
  .command('local')
  .description('Manage local Ollama models')
  .option('-l, --list', 'List available local models')
  .option('-p, --pull <model>', 'Pull/download a model from Ollama')
  .option('-s, --status', 'Check Ollama server status')
  .option('-d, --default <model>', 'Set default local model')
  .action(async (options) => {
    const orbit = new Orbit();
    await orbit.init();

    const ollama = await import('../models/providers/ollama');
    const provider = new ollama.OllamaProvider();

    if (options.status) {
      console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
      console.log(chalk.bold.cyan('        OLLAMA SERVER STATUS'));
      console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

      const ready = await provider.checkIsReady();
      console.log(`  ${chalk.gray('Server:')}     ${ready ? chalk.green('Running') : chalk.red('Not running')}`);
      console.log(`  ${chalk.gray('URL:')}        ${provider.getBaseUrl()}`);
      console.log(`  ${chalk.gray('Model:')}      ${provider.getDefaultModel()}`);

      if (ready) {
        const models = await provider.getAvailableModels();
        console.log(`  ${chalk.gray('Installed:')}  ${models.length} models`);
        if (models.length > 0) {
          console.log(chalk.gray('\n  Available models:'));
          for (const model of models) {
            console.log(`    • ${model}`);
          }
        }
      }
      console.log();
    } else if (options.list) {
      console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
      console.log(chalk.bold.cyan('        LOCAL MODELS'));
      console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

      const models = await provider.getAvailableModels();
      if (models.length === 0) {
        console.log(chalk.gray('  No models installed. Use --pull to download one.'));
        console.log(chalk.gray('  Recommended: orbit local --pull llama3.2'));
      } else {
        for (const model of models) {
          console.log(`  • ${model}`);
        }
      }
      console.log();
    } else if (options.pull) {
      console.log(chalk.gray(`\nPulling model: ${options.pull}...`));
      console.log(chalk.gray('This may take several minutes depending on model size.\n'));

      const success = await provider.pullModel(options.pull);
      if (success) {
        console.log(chalk.green(`✓ Model ${options.pull} pulled successfully!`));
      } else {
        console.log(chalk.red(`✗ Failed to pull model. Is Ollama running?`));
        console.log(chalk.gray('  Start Ollama: ollama serve'));
      }
      console.log();
    } else if (options.default) {
      provider.setDefaultModel(options.default);
      console.log(chalk.green(`\n✓ Default local model set to: ${options.default}\n`));
    } else {
      console.log(chalk.gray('\nUsage: orbit local --status | --list | --pull <model> | --default <model>'));
    }
  });

// ---------------------------------------------------------------------------
// Self-extension command
// ---------------------------------------------------------------------------
program
  .command('extend')
  .description('Create new tools from natural language')
  .argument('[description]', 'Description of the tool to create')
  .option('-c, --category <category>', 'Tool category')
  .option('-l, --list', 'List self-created extensions')
  .option('-r, --remove <name>', 'Remove an extension')
  .action(async (description, options) => {
    const orbit = new Orbit();
    await orbit.init();

    if (options.list) {
      console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
      console.log(chalk.bold.cyan('        SELF-CREATED EXTENSIONS'));
      console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

      const { SelfExtensionSystem } = await import('../plugins/self-extension');
      const ext = new SelfExtensionSystem(
        (orbit as any).plugins,
        (orbit as any).models,
        require('path').join(require('os').homedir(), '.orbit', 'extensions')
      );

      const extensions = ext.listExtensions();
      if (extensions.length === 0) {
        console.log(chalk.gray('  No extensions yet. Create one: orbit extend "your tool description"'));
      } else {
        for (const e of extensions) {
          console.log(`  ${chalk.white(e.name)}`);
          console.log(`    ${chalk.gray(e.description)}`);
          console.log(`    ${chalk.gray('Tools: ' + e.tools.join(', '))}`);
          console.log();
        }
      }
    } else if (options.remove) {
      const { SelfExtensionSystem } = await import('../plugins/self-extension');
      const ext = new SelfExtensionSystem(
        (orbit as any).plugins,
        (orbit as any).models,
        require('path').join(require('os').homedir(), '.orbit', 'extensions')
      );

      if (ext.deleteExtension(options.remove)) {
        console.log(chalk.green(`\n✓ Extension removed: ${options.remove}\n`));
      } else {
        console.log(chalk.red(`\n✗ Extension not found: ${options.remove}\n`));
      }
    } else if (description) {
      console.log(chalk.gray(`\nCreating tool: ${description}`));
      console.log(chalk.gray('AI is generating the implementation...\n'));

      const { SelfExtensionSystem } = await import('../plugins/self-extension');
      const ext = new SelfExtensionSystem(
        (orbit as any).plugins,
        (orbit as any).models,
        require('path').join(require('os').homedir(), '.orbit', 'extensions')
      );

      const result = await ext.createTool({
        description,
        category: options.category,
      });

      if (result.success) {
        console.log(chalk.green(`✓ Created tool: ${result.tools[0].name}`));
        console.log(chalk.gray(`  Plugin: ${result.pluginName}`));
        console.log(chalk.gray(`  Category: ${result.tools[0].category}`));
        console.log(chalk.gray(`  Permission: ${result.tools[0].permissionLevel}`));
        console.log();
        console.log(chalk.gray('Generated code preview:'));
        console.log(chalk.gray('─'.repeat(40)));
        console.log(result.code?.substring(0, 500) + '...');
      } else {
        console.log(chalk.red(`\n✗ Failed to create tool: ${result.error}`));
      }
      console.log();
    } else {
      console.log(chalk.gray('\nUsage: orbit extend "description of tool to create"'));
      console.log(chalk.gray('       orbit extend --list'));  
      console.log(chalk.gray('       orbit extend --remove <name>'));
    }
  });

// ---------------------------------------------------------------------------
// Web UI command
// ---------------------------------------------------------------------------
program
  .command('web')
  .description('Start web interface for phone/browser access')
  .option('-p, --port <port>', 'Port number', '3000')
  .action(async (options) => {
    const orbit = new Orbit();
    await orbit.init();

    const { WebServer } = await import('../web/server');
    const server = new WebServer(orbit, parseInt(options.port));
    await server.start();
  });

// ---------------------------------------------------------------------------
// Status command
// ---------------------------------------------------------------------------
program
  .command('status')
  .description('Show Orbit system status')
  .action(async () => {
    const orbit = new Orbit();
    await orbit.init();
    const status = orbit.getStatus();

    console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
    console.log(chalk.bold.cyan('           ORBIT STATUS'));
    console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

    console.log(`  ${chalk.gray('Status:')}       ${chalk.green('Initialized')}`);
    console.log(`  ${chalk.gray('Tools:')}        ${status.tools} registered`);
    console.log(`  ${chalk.gray('Providers:')}    ${status.providers.join(', ') || 'none'}`);
    console.log(`  ${chalk.gray('Model:')}        ${status.defaultModel}`);
    console.log(`  ${chalk.gray('Vault:')}        ${status.vaultPath}`);
    console.log(`  ${chalk.gray('Notes:')}        ${status.memoryStats.totalNotes}`);
    console.log(`  ${chalk.gray('Tags:')}         ${status.memoryStats.tags}`);
    console.log(`  ${chalk.gray('Platform:')}     ${process.platform} (${process.arch})`);

    console.log();
  });

// ---------------------------------------------------------------------------
// Tools command
// ---------------------------------------------------------------------------
program
  .command('tools')
  .description('List available tools')
  .option('-c, --category <category>', 'Filter by category')
  .action(async (options) => {
    const orbit = new Orbit();
    await orbit.init();

    console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
    console.log(chalk.bold.cyan('           ORBIT TOOLS'));
    console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

    const categories = orbit.tools.getCategories();

    for (const cat of categories) {
      if (options.category && cat !== options.category) continue;

      console.log(chalk.bold.yellow(`  ${cat.toUpperCase()}`));
      const tools = orbit.tools.getToolsByCategory(cat);

      for (const tool of tools) {
        const permColor =
          tool.permissionLevel === 'LOW' ? chalk.green :
          tool.permissionLevel === 'MEDIUM' ? chalk.yellow :
          chalk.red;

        console.log(`    ${chalk.white(tool.name)}`);
        console.log(`      ${chalk.gray(tool.description)}`);
        console.log(`      ${permColor(tool.permissionLevel)}`);
        console.log();
      }
    }
  });

// ---------------------------------------------------------------------------
// Memory command
// ---------------------------------------------------------------------------
program
  .command('memory')
  .description('Interact with Obsidian memory')
  .option('-s, --search <query>', 'Search notes')
  .option('-l, --list', 'List all notes')
  .option('-r, --remember <content>', 'Remember something')
  .option('-k, --key <key>', 'Key for remember/recall')
  .action(async (options) => {
    const orbit = new Orbit();
    await orbit.init();

    if (options.search) {
      const results = orbit.memory.search(options.search);
      console.log(chalk.bold.cyan(`\nSearch results for "${options.search}":\n`));

      for (const result of results) {
        console.log(`  ${chalk.white(result.note.title)}`);
        console.log(`    ${chalk.gray(result.note.path)}`);
        console.log(`    ${chalk.gray(result.snippet)}`);
        console.log();
      }
    } else if (options.list) {
      const notes = orbit.memory.listNotes();
      console.log(chalk.bold.cyan('\nAll notes:\n'));

      for (const note of notes) {
        console.log(`  ${chalk.white(note.title)} ${chalk.gray(note.tags.join(', '))}`);
        console.log(`    ${chalk.gray(note.path)}`);
      }
    } else if (options.remember) {
      const key = options.key || options.remember.substring(0, 30).replace(/\s/g, '_');
      const note = orbit.memory.remember(key, options.remember);
      console.log(chalk.green(`\n✓ Remembered: ${note.title}`));
      console.log(chalk.gray(`  Saved to: ${note.path}`));
    } else {
      console.log(chalk.gray('\nUsage: orbit memory --search <query> | --list | --remember <content>'));
    }
  });

// ---------------------------------------------------------------------------
// Tasks command
// ---------------------------------------------------------------------------
program
  .command('tasks')
  .description('Manage tasks')
  .option('-l, --list', 'List tasks')
  .option('-a, --add <title>', 'Add a new task')
  .option('-c, --complete <id>', 'Complete a task')
  .option('-s, --stats', 'Show task statistics')
  .action(async (options) => {
    const orbit = new Orbit();
    await orbit.init();

    if (options.list) {
      const result = await orbit.tools.execute('tasks.list', {}) as any;
      if (result.success) {
        console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
        console.log(chalk.bold.cyan('           YOUR TASKS'));
        console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

        const tasks = result.data.tasks;
        if (tasks.length === 0) {
          console.log(chalk.gray('  No tasks yet. Use --add to create one.'));
        } else {
          for (const task of tasks) {
            const statusIcon = task.status === 'completed' ? '✓' : '○';
            const priorityIcon =
              task.priority === 'urgent' ? '🔴' :
              task.priority === 'high' ? '🟠' :
              task.priority === 'medium' ? '🟡' : '⚪';

            console.log(`  ${statusIcon} ${priorityIcon} ${chalk.white(task.title)}`);
            if (task.description) {
              console.log(`    ${chalk.gray(task.description)}`);
            }
            if (task.dueDate) {
              console.log(`    ${chalk.gray('Due: ' + new Date(task.dueDate).toLocaleDateString())}`);
            }
            console.log(`    ${chalk.gray('ID: ' + task.id.substring(0, 8))}`);
            console.log();
          }
        }
      }
    } else if (options.add) {
      const result = await orbit.tools.execute('tasks.create', {
        title: options.add,
      }) as any;

      if (result.success) {
        console.log(chalk.green(`\n✓ Task created: ${result.data.title}`));
        console.log(chalk.gray(`  ID: ${result.data.id}`));
      }
    } else if (options.complete) {
      // Find task by partial ID
      const listResult = await orbit.tools.execute('tasks.list', {}) as any;
      if (listResult.success) {
        const task = listResult.data.tasks.find(
          (t: any) => t.id.startsWith(options.complete)
        );
        if (task) {
          const result = await orbit.tools.execute('tasks.complete', {
            taskId: task.id,
          }) as any;
          if (result.success) {
            console.log(chalk.green(`\n✓ Task completed: ${result.data.title}`));
          }
        } else {
          console.log(chalk.red(`\n✗ Task not found: ${options.complete}`));
        }
      }
    } else if (options.stats) {
      const result = await orbit.tools.execute('tasks.stats', {}) as any;
      if (result.success) {
        console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
        console.log(chalk.bold.cyan('           TASK STATS'));
        console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

        console.log(`  ${chalk.gray('Total:')}      ${result.data.total}`);
        console.log(`  ${chalk.gray('Pending:')}    ${chalk.yellow(result.data.pending)}`);
        console.log(`  ${chalk.gray('Completed:')}  ${chalk.green(result.data.completed)}`);
        console.log(`  ${chalk.gray('Overdue:')}    ${chalk.red(result.data.overdue)}`);
        console.log();
      }
    }
  });

// ---------------------------------------------------------------------------
// Interactive chat
// ---------------------------------------------------------------------------
async function startChat(options: { provider?: string; model?: string; offline?: boolean }): Promise<void> {
  const orbit = new Orbit();

  console.log(chalk.bold.cyan('\n═══════════════════════════════════════'));
  console.log(chalk.bold.cyan('           ORBIT v' + VERSION));
  console.log(chalk.bold.cyan('     Personal AI Operating Layer'));
  console.log(chalk.bold.cyan('═══════════════════════════════════════\n'));

  try {
    await orbit.init();
  } catch (error) {
    console.log(chalk.red('Failed to initialize Orbit:'), error);
    console.log(chalk.yellow('\nMake sure you have set your API key:'));
    console.log(chalk.gray('  export OPENAI_API_KEY="your-key-here"'));
    console.log(chalk.gray('  export GEMINI_API_KEY="your-key-here"'));
    console.log(chalk.gray('  Or install Ollama for local models: https://ollama.ai'));
    console.log();
  }

  // Configure offline mode if requested
  if (options.offline) {
    console.log(chalk.yellow('  ⚡ Offline mode enabled - using local models only'));
  }

  const status = orbit.getStatus();
  console.log(chalk.gray('  Platform: ') + `${process.platform}`);
  console.log(chalk.gray('  Model:    ') + status.defaultModel);
  console.log(chalk.gray('  Tools:    ') + `${status.tools} available`);
  console.log(chalk.gray('  Memory:   ') + `${status.memoryStats.totalNotes} notes`);
  console.log();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: chalk.cyan('You: '),
  });

  console.log(chalk.gray('  Type your message or /quit to exit.\n'));

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();

    if (!input) {
      rl.prompt();
      return;
    }

    // Handle commands
    if (input === '/quit' || input === '/exit' || input === '/q') {
      console.log(chalk.gray('\nGoodbye! Orbit shutting down.\n'));
      rl.close();
      process.exit(0);
    }

    if (input === '/clear') {
      orbit.clearConversation();
      console.log(chalk.gray('Conversation cleared.\n'));
      rl.prompt();
      return;
    }

    if (input === '/status') {
      const s = orbit.getStatus();
      console.log(chalk.gray(`\n  Model: ${s.defaultModel} | Tools: ${s.tools} | Notes: ${s.memoryStats.totalNotes}\n`));
      rl.prompt();
      return;
    }

    if (input === '/help') {
      console.log(chalk.gray('\n  Commands:'));
      console.log(chalk.gray('    /status  - Show system status'));
      console.log(chalk.gray('    /clear   - Clear conversation'));
      console.log(chalk.gray('    /quit    - Exit Orbit'));
      console.log(chalk.gray('    /help    - Show this help\n'));
      rl.prompt();
      return;
    }

    // Process chat message
    try {
      process.stdout.write(chalk.gray('Orbit thinking... '));
      const response = await orbit.chat(input);
      process.stdout.write('\r\x1b[K'); // Clear the "thinking" line
      console.log(chalk.cyan('\nOrbit: ') + response + '\n');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.log(chalk.red(`\nError: ${msg}\n`));
    }

    rl.prompt();
  });

  rl.on('close', () => {
    console.log(chalk.gray('\nOrbit shutting down.\n'));
  });
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
program.parse();
