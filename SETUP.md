# How to Set Up Orbit (3 Simple Steps)

## Step 1: Install Dependencies

Open Terminal (Mac) or Command Prompt (Windows), then run:

```bash
cd orbit
npm install
```

Wait for it to finish (about 1-2 minutes).

---

## Step 2: Get an AI API Key

You need ONE of these (pick one):

### Option A: OpenAI (Recommended)
1. Go to https://platform.openai.com/api-keys
2. Sign up or log in
3. Click "Create new secret key"
4. Copy the key (starts with `sk-`)

### Option B: Google Gemini (Free)
1. Go to https://makersuite.google.com/app/apikey
2. Sign in with Google
3. Click "Create API key"
4. Copy the key

---

## Step 3: Set Your API Key

**Windows (Command Prompt):**
```cmd
set OPENAI_API_KEY=sk-your-key-here
```

**Windows (PowerShell):**
```powershell
$env:OPENAI_API_KEY="sk-your-key-here"
```

**Mac/Linux:**
```bash
export OPENAI_API_KEY="sk-your-key-here"
```

---

## That's It! Start Orbit

```bash
npm start
```

Or double-click `start.bat` (Windows) or run `./start.sh` (Mac/Linux).

---

## First Conversation

Try saying:
- "Hey Orbit, remember that I'm working on a project called X"
- "What are my tasks?"
- "Search the web for weather in New York"
- "Create a task to buy groceries"

---

## Having Problems?

1. **"Command not found"** - Make sure you're in the `orbit` folder
2. **"API key not set"** - Make sure you set the key in the SAME terminal you run Orbit in
3. **"Module not found"** - Run `npm install` again

---

## Want Voice Control?

Orbit supports voice input. Once running:
- Press `Ctrl+M` to toggle voice mode
- Speak your command
- Orbit responds with voice and text

---

**That's it! Orbit is now your personal AI assistant.**
