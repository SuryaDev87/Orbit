# ORBIT — Your Personal AI Assistant

> Like Jarvis, but for your real life.

Orbit is a personal AI that lives on your computer. It remembers things, manages your tasks, searches the web, controls your apps, and helps you get things done — all through conversation.

**Works on your PC and phone. No API keys required.**

---

## Quick Start (30 seconds)

**1. Open Terminal/Command Prompt**

**2. Run these two commands:**

```bash
cd orbit
npm install
```

**3. Start Orbit:**

```bash
npm start
```

**That's it.** Orbit is now running with built-in AI.

---

## Use From Your Phone

Orbit has a web interface that works on any device:

```bash
npm run web
```

Then open your phone browser and go to:
```
http://<your-computer-ip>:3000
```

(Orbit will show you the exact URL when it starts)

---

## What Can You Say?

Once Orbit is running, just talk to it:

```
You: Hey Orbit, what should I work on today?
Orbit: You have 3 pending tasks. Your highest priority is "Fix login bug".

You: Remember that I prefer dark mode
Orbit: Got it. I'll remember that.

You: Create a task to call the dentist tomorrow
Orbit: Done. Task created: "Call dentist" - due tomorrow.

You: Search the web for weather
Orbit: Here's the current weather...

You: Open VS Code
Orbit: Opening VS Code...

You: What files are in my project folder?
Orbit: I see 12 files including index.ts, package.json...
```

---

## Everything It Can Do

| Category | Say This |
|----------|----------|
| **Memory** | "Remember that..." / "What do you know about..." |
| **Tasks** | "Create a task..." / "What are my tasks?" |
| **Web** | "Search for..." / "What's the news today?" |
| **Files** | "Read this file..." / "What's in this folder?" |
| **Git** | "What's the status?" / "Commit these changes" |
| **Apps** | "Open VS Code" / "Open Chrome" |
| **Office** | "Create a Word doc..." / "Make a spreadsheet" |
| **Maps** | "Find restaurants nearby" / "Get directions" |
| **YouTube** | "Search YouTube for..." |
| **Voice** | Press Ctrl+M to talk instead of type |

---

## No API Keys Needed

Orbit works out of the box with built-in AI. 

**Optional:** If you want to use OpenAI or Gemini instead:
```bash
# Only if you want cloud AI (not required)
set OPENAI_API_KEY=sk-your-key-here    # Windows
export OPENAI_API_KEY=sk-your-key-here # Mac/Linux
```

---

## Memory (No Obsidian Required)

Orbit saves everything in `./orbit-memory/` as simple text files you can read and edit:

```
orbit-memory/
├── Memory/        # What you've told Orbit
├── Tasks/         # Your to-do list
├── Conversations/ # Chat history
└── Knowledge/     # Things you've saved
```

You don't need Obsidian installed. It just uses folders and files.

---

## Commands

| Command | What It Does |
|---------|--------------|
| `npm start` | Start Orbit in terminal |
| `npm run web` | Start web interface (phone-friendly) |
| `orbit status` | Check system health |
| `orbit tools` | See all available tools |
| `orbit tasks --list` | See your tasks |
| `orbit memory --list` | See your memories |

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Enter` | Send message |
| `Ctrl+M` | Toggle voice input |
| `Ctrl+C` | Exit Orbit |

---

## Troubleshooting

**"Command not found"**
- Make sure you're in the `orbit` folder

**"Module not found"**
- Run `npm install` again

**Can't access from phone?**
- Make sure both devices are on the same WiFi
- Check your computer's IP address

---

**Built with ❤️ as your personal Jarvis**
