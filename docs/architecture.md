# Orbit — Architecture Document

## Overview

Orbit is a personal AI operating layer designed to be a cross-platform personal AI that lives on your Windows PC and Android phone. It has persistent memory through Obsidian, can use devices and applications as tools, works with multiple AI models, and can extend its own capabilities through controlled feature development.

## Core Principles

1. **Local-first data** — Your data belongs to you.
2. **Obsidian-first memory** — Memory lives in human-readable Markdown.
3. **No data lock-in** — No proprietary databases.
4. **Model-agnostic** — AI providers are replaceable.
5. **Modular tools/skills** — Capabilities are independent modules.
6. **Safety by default** — Dangerous actions require confirmation.
7. **Extensible core** — New capabilities without modifying the core.
8. **Cross-platform** — PC and Android support.
9. **Offline-capable** — Works without cloud where possible.
10. **Honest implementation** — Never fake a capability.

## System Architecture

```
                         ORBIT
                           │
                    ┌──────▼──────┐
                    │  ORBIT CORE │
                    │              │
                    │ AI Router    │
                    │ Planner      │
                    │ Memory       │
                    │ Tool Router  │
                    │ Permissions  │
                    │ Scheduler    │
                    │ Event System │
                    └──────┬───────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
     MEMORY              TOOLS              MODELS
        │                  │                  │
    Obsidian         Android / PC       OpenAI
    Markdown         Web / Apps         Gemini
    Knowledge        Git / Office       Claude
    Tasks            Development        Local LLM
    Projects         Home              Other models
```

## Components

### 1. Orbit Core (`src/core/`)

The central orchestrator that ties everything together.

- **Orbit** (`orbit.ts`) — Main class, manages initialization and chat flow
- **EventSystem** (`event-system.ts`) — Decoupled event bus for component communication
- **PermissionSystem** (`permissions.ts`) — LOW/MEDIUM/HIGH permission levels with audit logging
- **ToolRouter** (`tool-router.ts`) — Manages tool registration, discovery, and execution
- **Types** (`types.ts`) — Central type definitions

### 2. Model Layer (`src/models/`)

Provider-agnostic AI model interface.

- **ModelRouter** (`router.ts`) — Routes requests to appropriate providers
- **Providers** (`providers/`) — Individual provider implementations
  - `base.ts` — Abstract base and model registry
  - `openai.ts` — OpenAI API integration
  - `gemini.ts` — Google Gemini API integration

### 3. Memory System (`src/memory/`)

Obsidian-first human-readable memory.

- **ObsidianMemory** (`obsidian.ts`) — Read, search, create, update notes
  - YAML frontmatter support
  - Wiki-style link extraction
  - Tag-based search
  - Recursive directory walking

### 4. Tool System (`src/tools/`)

Modular tool implementations with standard interface.

- **Obsidian Tools** (`obsidian/`) — 9 tools for vault interaction
- **Filesystem Tools** (`filesystem/`) — 4 tools for file operations
- **Terminal Tools** (`terminal/`) — 2 tools for command execution
- **Task Tools** (`tasks/`) — 5 tools for task management

### 5. Configuration (`src/config/`)

Local configuration management.

- **Config** (`config.ts`) — Loads/saves config, manages API keys via .env

### 6. CLI Interface (`src/cli/`)

Command-line interface for user interaction.

- **Orbit CLI** (`orbit-cli.ts`) — Interactive chat, status, tools, memory, tasks

## Data Flow

```
User Input
    ↓
Orbit Core
    ↓
Model Router → Select Provider → Generate
    ↓
Tool Calls (if any)
    ↓
Tool Router → Permission Check → Execute Tool
    ↓
Response Generation
    ↓
User Output
```

## Permission System

| Level | Description | Examples |
|-------|-------------|----------|
| LOW | Auto-approve | Read notes, search, read files |
| MEDIUM | Confirm | Send messages, write files, commit |
| HIGH | Explicit confirm | Push code, delete, purchase |

## File Structure

```
orbit/
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── docs/
│   └── architecture.md
├── src/
│   ├── index.ts                 # Entry point
│   ├── core/
│   │   ├── types.ts             # Core types
│   │   ├── event-system.ts      # Event bus
│   │   ├── permissions.ts       # Permission system
│   │   ├── tool-router.ts       # Tool management
│   │   └── orbit.ts             # Main orchestrator
│   ├── models/
│   │   ├── router.ts            # Model router
│   │   └── providers/
│   │       ├── base.ts          # Base + registry
│   │       ├── openai.ts        # OpenAI
│   │       └── gemini.ts        # Gemini
│   ├── memory/
│   │   └── obsidian.ts          # Obsidian integration
│   ├── tools/
│   │   ├── obsidian/            # 9 Obsidian tools
│   │   ├── filesystem/          # 4 FS tools
│   │   ├── terminal/            # 2 terminal tools
│   │   └── tasks/               # 5 task tools
│   ├── config/
│   │   └── config.ts            # Configuration
│   └── cli/
│       └── orbit-cli.ts         # CLI interface
└── orbit-memory/                # Default vault location
```

## Roadmap

### Phase 1 (Current)
- ✅ Orbit Core
- ✅ Model abstraction (OpenAI, Gemini)
- ✅ Obsidian memory
- ✅ Tool system
- ✅ Permission system
- ✅ Task system
- ✅ Basic PC tools
- ✅ CLI interface

### Phase 2 (Planned)
- Browser integration
- Web search
- Git tools
- VS Code integration
- Office tools
- Voice interface

### Phase 3 (Future)
- Android client
- Android tools
- Cross-device sync

### Phase 4 (Future)
- Google services
- Maps, YouTube
- Home automation

### Phase 5 (Future)
- Local LLM support
- Offline mode
- Plugin creation
- Self-extension
