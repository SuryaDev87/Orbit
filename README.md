# Orbit

**A personal AI operating layer built around memory, tools, and user-controlled actions.**

Orbit is a modular, TypeScript-based assistant that connects language models to local knowledge and practical tools. Its core combines a model router, persistent Markdown/Obsidian memory, a tool registry, an event system, and permission checks.

The project is built around a simple idea: an assistant should be useful because it can work with your environment—not just generate text—and consequential actions should remain under your control.

## What is implemented

The repository contains a command-line assistant and a modular tool architecture.

- **Model routing:** provider abstractions for OpenAI and Gemini, with Ollama integration for local models.
- **Persistent memory:** read, search, create, and update Markdown notes in an Obsidian vault.
- **Tool routing:** register, discover, and execute tools through a common interface.
- **Permissions:** LOW, MEDIUM, and HIGH action levels, with confirmation and audit-oriented handling.
- **Tasks:** create, complete, list, search, and inspect task statistics.
- **Developer workflows:** filesystem, terminal, Git, and VS Code-related tools.
- **Productivity tools:** browser, web search, office document creation, notifications, voice abstractions, and more.
- **Extensibility:** plugin infrastructure and a self-extension workflow.

The repository's progress document tracks implementation by phase. Some integrations are abstractions or stubs; consult the source and progress notes before assuming a device-specific capability is ready to use.

## Architecture

```text
                    User
                     |
                     v
                 Orbit CLI
                     |
                     v
                Orbit Core
           /         |          \
          v          v           v
     Model Router  Memory     Tool Router
          |       (Markdown)      |
     +----+----+                  v
     |         |              Permission Check
     v         v                  |
  Cloud      Ollama               v
 Providers   (local)          Tool Execution
                                /   |    \
                               v    v     v
                           Files  Git   Productivity
                                  and   integrations
                                  Dev
```

### Core modules

| Module | Responsibility |
|---|---|
| `src/core/orbit.ts` | Main orchestration and chat flow |
| `src/core/tool-router.ts` | Tool registration, discovery, and execution |
| `src/core/permissions.ts` | Permission levels and action checks |
| `src/core/event-system.ts` | Event-based component communication |
| `src/models/` | Provider abstraction and model selection |
| `src/memory/obsidian.ts` | Obsidian vault and Markdown memory operations |
| `src/tools/` | Modular tool implementations |
| `src/plugins/` | Plugin lifecycle and extension support |
| `src/cli/orbit-cli.ts` | Command-line interface |

See [docs/architecture.md](docs/architecture.md) for the architecture and [docs/PROGRESS.md](docs/PROGRESS.md) for the development history.

## Technology

- TypeScript and Node.js
- OpenAI and Google Gemini provider integrations
- Ollama for local model access
- Obsidian-compatible Markdown storage
- Commander and Inquirer for CLI interaction

## Getting started

### Requirements

- Node.js 20+
- npm
- An API key for a configured cloud provider, or a working local Ollama installation and model

### Install

```bash
git clone https://github.com/SuryaDev87/Orbit.git
cd Orbit
npm install
```

### Configure

Create a `.env` file in the repository root and add the credentials for the provider you intend to use. For example:

```env
OPENAI_API_KEY=your_openai_api_key
GEMINI_API_KEY=your_gemini_api_key
```

Only configure the provider you plan to use. Never commit real credentials.

For local inference, install and start Ollama separately, then pull a model:

```bash
ollama pull llama3.2
```

### Build and run

```bash
npm run build
npm start
```

For development:

```bash
npm run dev
```

To inspect available CLI commands:

```bash
orbit --help
```

The package currently exposes a CLI entry point. A separate `npm run web` script is not defined in `package.json`; the web server code should be treated as an in-progress interface rather than a supported quick-start path.

## Safety model

Orbit can interact with files, terminals, Git, and other parts of a user's environment. Those capabilities need careful permission boundaries.

- Review requested actions before allowing filesystem writes or command execution.
- Keep API keys in local environment files and out of source control.
- Use least-privilege permissions for tools and integrations.
- Treat external web pages, files, and model output as untrusted input.
- Do not enable destructive or externally visible actions without explicit confirmation.

## Current boundaries

Orbit is an actively evolving project. The repository includes a broad set of tool modules, but availability can depend on operating system, installed applications, provider credentials, and external services. Android, cross-device, and some integration modules should not be assumed to be fully operational simply because an abstraction or tool stub exists.

Automated tests are not yet implemented in the current package scripts.

## Project notes

- [Architecture](docs/architecture.md)
- [Development progress](docs/PROGRESS.md)
- [Setup notes](SETUP.md)

---

Built as an experiment in a more capable, local-first personal computing assistant.
